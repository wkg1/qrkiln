import { csvTable, PRESS_LIMIT, validPressUrl, validPressLabel } from './pressInput'

export interface Expected { row: number; url: string; label: string; page: number | null }
export interface Found { page: number; text: string }
const statuses = ['match', 'wrong_page', 'missing', 'out_of_range', 'extra', 'duplicate', 'non_url'] as const
export type CompareStatus = typeof statuses[number]
export interface ComparisonEntry {
  status: CompareStatus
  row: number | null
  expectedPage: number | null
  actualPage: number | null
  /** Zero-based original scan index. No private non-URL data is copied here. */
  foundIndex: number | null
  url: string | null
}
export interface Comparison {
  hasPages: boolean
  pageCount: number
  expectedCount: number
  foundCount: number
  entries: ComparisonEntry[]
  counts: Record<CompareStatus, number>
  ok: boolean
}

export type CompareErrorCode = 'size' | 'empty' | 'limit' | 'csv' | 'header' | 'columns' | 'url' | 'long' |
  'page' | 'label' | 'formula' | 'index' | 'encoding' | 'found' | 'page_count' | 'expected'

export class ProofCompareError extends RangeError {
  /** One-based data row, excluding headers. Zero for a file or header error. */
  constructor(readonly code: CompareErrorCode, readonly row = 0) {
    super(code)
    this.name = 'ProofCompareError'
  }
}

const encoder = new TextEncoder()
const invalidText = /[\p{Cc}\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufffd\ud800-\udfff]/u
const formula = /^[\p{Z}\p{Cf}]*[=+\-@＝＋－＠]/u
const integer = (n: number, max: number) => Number.isSafeInteger(n) && n >= 1 && n <= max
const longUrl = (s: string) => s.length > 512 || encoder.encode(s).length > 512

// URL is only a syntax check. Do not decode, trim, normalize, follow or
// serialize it. In particular, case and percent-escape spelling are significant.
function safeUrl(s: unknown): s is string {
  return typeof s === 'string' && !longUrl(s) && !invalidText.test(s) &&
    !/%(?:0[\da-f]|1[\da-f]|7f)/i.test(s) && validPressUrl(s)
}

function validate(e: Expected, row: number) {
  if (typeof e.url !== 'string' || typeof e.label !== 'string') throw new ProofCompareError('expected', row)
  if (longUrl(e.url)) throw new ProofCompareError('long', row)
  if (e.label.length > 192) throw new ProofCompareError('label', row)
  if (formula.test(e.url) || formula.test(e.label)) throw new ProofCompareError('formula', row)
  if (!validPressUrl(e.url)) throw new ProofCompareError('url', row)
  if (!validPressLabel(e.label)) throw new ProofCompareError('label', row)
  if (e.page !== null && !integer(e.page, 500)) throw new ProofCompareError('page', row)
}

// The tag importer's two-column parser trims raw fields. A page check needs
// exact URL text and up to six fields. No allowed field can contain a newline.
function fields(line: string, sep: string, row: number) {
  const cells: string[] = []
  let i = 0
  while (true) {
    if (cells.length === 6) throw new ProofCompareError('columns', row)
    if (line[i] === '"') {
      const start = ++i
      while (i < line.length) {
        if (line[i] !== '"') i++
        else if (line[i + 1] === '"') i += 2
        else break
      }
      if (i === line.length) throw new ProofCompareError('csv', row)
      cells.push(line.slice(start, i).replaceAll('""', '"'))
      i++
    } else {
      const start = i
      while (i < line.length && line[i] !== sep) {
        if (line[i] === '"') throw new ProofCompareError('csv', row)
        i++
      }
      cells.push(line.slice(start, i))
    }
    if (i === line.length) return cells
    if (line[i++] !== sep) throw new ProofCompareError('csv', row)
  }
}

const indexHeader = ['row', 'name', 'label', 'url', 'png', 'svg']
const simpleHeader = ['page', 'url', 'label']

/** Read the candidate completely before replacing a valid list in the editor. */
export async function readExpectedFile(file: Blob): Promise<string> {
  if (file.size > PRESS_LIMIT) throw new ProofCompareError('size')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch { throw new ProofCompareError('encoding') }
  parseExpected(text)
  return text
}

export function parseExpected(text: string): Expected[] {
  if (typeof text !== 'string') throw new ProofCompareError('encoding')
  if (text.length > PRESS_LIMIT || encoder.encode(text).length > PRESS_LIMIT) throw new ProofCompareError('size')
  if (/[\0\ufffd\ud800-\udfff]/u.test(text)) throw new ProofCompareError('encoding')
  const list: Expected[] = []
  const names = new Set<string>()
  let header: string[] | undefined
  let sep = ','
  for (const [line] of text.replace(/^\ufeff/, '').matchAll(/[^\r\n]+/g)) {
    const row = list.length + 1
    if (row > 100) throw new ProofCompareError('limit', row)
    if (!header && line.includes('\t')) sep = '\t'
    const cells = fields(line, sep, row)
    if (cells.some(cell => formula.test(cell))) throw new ProofCompareError('formula', row)
    if (!header) {
      const keys = cells.map(s => s.toLowerCase())
      if (keys.length === 1 && keys[0] !== 'url') header = ['url']
      else {
        const allowed = keys.length === 6 ? indexHeader : simpleHeader
        if (!keys.includes('url') || keys.some(k => !allowed.includes(k)) || new Set(keys).size !== keys.length) {
          throw new ProofCompareError('header')
        }
        header = keys
        continue
      }
    }
    if (cells.length !== header.length) throw new ProofCompareError('columns', row)
    const columns = header
    const cell = (name: string) => cells[columns.indexOf(name)]
    if (header.length === 6) {
      const stem = cell('name')
      if (cell('row') !== String(row) || !/^[A-Za-z][A-Za-z0-9_-]{0,15}-[0-9]{3,4}$/.test(stem) ||
          names.has(stem.toLowerCase()) || cell('png') !== 'PNG/' + stem + '.png' || cell('svg') !== 'SVG/' + stem + '.svg') {
        throw new ProofCompareError('index', row)
      }
      names.add(stem.toLowerCase())
    }
    const raw = cell('page')
    if (raw !== undefined && !/^[1-9]\d{0,2}$/.test(raw)) throw new ProofCompareError('page', row)
    const entry = { row, url: cell('url'), label: cell('label') ?? '', page: raw === undefined ? null : Number(raw) }
    validate(entry, row)
    list.push(entry)
  }
  if (!list.length) throw new ProofCompareError('empty')
  return list
}

/** Reconcile occurrences, not unique values. Exhaust all same-page matches
 * before using any scan for a wrong-page occurrence of the same link. */
export function compareCodes(expected: readonly Expected[], found: readonly Found[], pageCount: number): Comparison {
  if (!integer(pageCount, 500)) throw new ProofCompareError('page_count')
  if (!Array.isArray(expected)) throw new ProofCompareError('expected')
  if (!Array.isArray(found)) throw new ProofCompareError('found')
  if (!expected.length) throw new ProofCompareError('empty')
  if (expected.length > 100 || found.length > 500) throw new ProofCompareError('limit')
  const hasPages = expected[0]?.page !== null
  const rows = new Set<number>()
  const seen = new Set<string>()
  const entries: ComparisonEntry[] = []
  for (const e of expected) {
    const row = entries.length + 1
    if (!e || !integer(e.row, 100) || rows.has(e.row)) throw new ProofCompareError('expected', row)
    validate(e, row)
    if ((e.page !== null) !== hasPages) throw new ProofCompareError('page', row)
    rows.add(e.row)
    seen.add(e.url)
    entries.push({ row: e.row, url: e.url, expectedPage: e.page, actualPage: null, foundIndex: null,
      status: e.page !== null && e.page > pageCount ? 'out_of_range' : 'missing' })
  }
  const scans = Array.from(found, (f, i) => {
    if (!f || !integer(f.page, pageCount) || typeof f.text !== 'string') throw new ProofCompareError('found', i + 1)
    // Accept literal matches to a validated list. Keep the stricter filter
    // for unsolicited scanner data and for all links in optional CSV exports.
    return { i, used: false, page: f.page, url: seen.has(f.text) || safeUrl(f.text) ? f.text : null }
  })
  for (const pass of ['exact', 'other', 'outside'] as const) {
    if (!hasPages && pass !== 'exact') break
    for (const e of entries) {
      if (e.foundIndex !== null || (e.status === 'out_of_range') !== (pass === 'outside')) continue
      const hit = scans.find(f => !f.used && f.url === e.url &&
        (pass !== 'exact' || !hasPages || e.expectedPage === f.page))
      if (!hit) continue
      hit.used = true
      e.foundIndex = hit.i
      e.actualPage = hit.page
      if (pass !== 'outside') e.status = pass === 'exact' ? 'match' : 'wrong_page'
    }
  }
  for (const f of scans) {
    if (f.used) continue
    const status = !f.url ? 'non_url' : seen.has(f.url) ? 'duplicate' : 'extra'
    entries.push({ status, row: null, url: f.url, expectedPage: null, actualPage: f.page, foundIndex: f.i })
    if (f.url) seen.add(f.url)
  }
  const counts = { match: 0, wrong_page: 0, missing: 0, out_of_range: 0, extra: 0, duplicate: 0, non_url: 0 }
  for (const e of entries) counts[e.status]++
  return { hasPages, pageCount, expectedCount: expected.length, foundCount: found.length,
    entries, counts, ok: counts.match === entries.length }
}

/** Only fixed tokens, one-based integers and explicitly requested validated
 * links may enter a spreadsheet. Never write labels or raw scanner text. */
export function reportCsv(result: Comparison, includeUrls = false): string {
  const header = ['status', 'source_row', 'expected_page', 'actual_page', 'scan', 'scope', 'link_check', 'next_step']
  if (includeUrls === true) header.push('url')
  const rows: (string | number)[][] = [header]
  const field = (n: number | null) => {
    if (n === null) return ''
    if (!integer(n, 500)) throw new ProofCompareError('expected')
    return n
  }
  for (const e of result.entries) {
    if (!statuses.includes(e.status)) throw new ProofCompareError('expected')
    // A semicolon-delimited spreadsheet can interpret a URL suffix as a
    // separate formula, even in an otherwise valid comma-separated report.
    const url = includeUrls === true && e.status !== 'non_url' && safeUrl(e.url) &&
      !/;[\p{Z}\p{Cf}]*[=+\-@＝＋－＠]/u.test(e.url) ? e.url : ''
    const review = e.status !== 'match' || (includeUrls === true && !url)
    const row = [e.status.toUpperCase(), field(e.row), field(e.expectedPage), field(e.actualPage),
      field(e.foundIndex === null ? null : e.foundIndex + 1), result.hasPages ? 'URL_PAGE_COUNT' : 'URL_COUNT',
      'NOT_VISITED', review ? 'REVIEW' : 'CHECK_PRINT']
    if (includeUrls === true) row.push(url)
    rows.push(row)
  }
  return csvTable(rows)
}
