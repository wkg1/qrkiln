import { MAX_PAGES } from './proofCore'
import { TALLY_LIMITS as limits, TallyFailure } from './tallyTypes'
import type {
  TallyError, TallyExpected, TallyFile, TallyFileSummary, TallyGroup, TallyLocation,
  TallyMode, TallyResult, TallyStatus,
} from './tallyTypes'

const encoder = new TextEncoder()
const maxCodeBytes = 512
const badEncoding = /[\u0000\ufffd\ud800-\udfff]/u
const hidden = /[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2028\u2029\ufffd]/u
const codes = new Set(['code', 'barcode', '条码', '编码'])
const quantities = new Set(['qty', 'quantity', '数量'])
const integer = (n: number, max: number, min = 1) => Number.isSafeInteger(n) && n >= min && n <= max

function check(value: unknown, code: TallyError = 'input', row = 0): asserts value {
  if (!value) throw new TallyFailure(code, row)
}

/** Treat scanner values as opaque text. Never trim, normalize or interpret them. */
export function validTallyCode(text: string): boolean {
  return typeof text === 'string' && text.length > 0 && text.length <= maxCodeBytes &&
    text.trim() === text && !hidden.test(text) && encoder.encode(text).byteLength <= maxCodeBytes
}

export function decodeTallyList(bytes: Uint8Array): string {
  check(bytes instanceof Uint8Array, 'encoding')
  check(bytes.byteLength <= limits.manifestBytes, 'size')
  let text: string
  try {
    // The decoder consumes exactly one leading UTF-8 BOM.
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new TallyFailure('encoding')
  }
  check(!text.startsWith('\ufeff') && !badEncoding.test(text), 'encoding')
  return text
}

// A newline is not legal inside either field. Read one physical line at a
// time and reject blank records instead of shifting the source row numbers.
function* records(text: string) {
  let start = 0
  for (const match of text.matchAll(/\r\n?|\n/g)) {
    yield text.slice(start, match.index)
    start = match.index! + match[0].length
  }
  if (start < text.length) yield text.slice(start)
}

function fields(line: string, sep: string, row: number, codeColumn = -1): string[] {
  const cells: string[] = []
  let pos = 0
  while (true) {
    check(cells.length < 2, 'columns', row)
    if (line[pos] === '"') {
      const start = ++pos
      while (pos < line.length) {
        if (line[pos] !== '"') pos++
        else if (line[pos + 1] === '"') pos += 2
        else break
      }
      check(pos < line.length, 'csv', row)
      // Even a code consisting entirely of escaped quotes cannot exceed
      // this many characters. Bound replaceAll on hostile multi-MB fields.
      check(pos - start <= 2 * maxCodeBytes, !row ? 'header' : cells.length === codeColumn ? 'code' : 'limit', row)
      cells.push(line.slice(start, pos).replaceAll('""', '"'))
      pos++
    } else {
      const start = pos
      while (pos < line.length && line[pos] !== sep) {
        check(line[pos] !== '"', 'csv', row)
        pos++
      }
      cells.push(line.slice(start, pos))
    }
    if (pos === line.length) return cells
    check(line[pos++] === sep, 'csv', row)
  }
}

// Both the parser and callers passing an in-memory manifest must meet the
// same constraints. Never use the code itself in a diagnostic.
function manifestValidator() {
  const seen = new Map<string, number>()
  let units = 0
  return (item: TallyExpected, row: number) => {
    check(item && item.row === row, 'input', row)
    const { code, qty } = item
    check(validTallyCode(code), 'code', row)
    const previous = seen.get(code)
    if (previous !== undefined) throw new TallyFailure('duplicate', row, previous)
    check(Number.isSafeInteger(qty) && qty > 0, 'quantity', row)
    check(units + qty <= limits.reads, 'limit', row)
    units += qty
    seen.set(code, row)
    return { code, qty, row }
  }
}

export function parseTallyList(text: string): TallyExpected[] {
  check(typeof text === 'string', 'encoding')
  check(text.length <= limits.manifestBytes && encoder.encode(text).byteLength <= limits.manifestBytes, 'size')
  if (text.startsWith('\ufeff')) text = text.slice(1)
  check(!text.startsWith('\ufeff') && !badEncoding.test(text), 'encoding')
  const lines = records(text)
  const header = lines.next()
  check(!header.done, 'empty')
  const sep = header.value.includes('\t') ? '\t' : ','
  const keys = fields(header.value, sep, 0).map(key => key.toLowerCase())
  const code = keys.findIndex(key => codes.has(key))
  const qty = keys.findIndex(key => quantities.has(key))
  check(code >= 0 && (keys.length === 1 || qty >= 0), 'header')
  const validate = manifestValidator()
  const result: TallyExpected[] = []
  for (const line of lines) {
    const row = result.length + 1
    check(row <= limits.reads, 'limit', row)
    const cells = fields(line, sep, row, code)
    check(cells.length === keys.length, 'columns', row)
    const amount = qty < 0 ? '1' : cells[qty]
    check(/^[1-9]\d*$/.test(amount), 'quantity', row)
    check(amount.length <= String(limits.reads).length, 'limit', row)
    result.push(validate({ code: cells[code], qty: Number(amount), row }, row))
  }
  check(result.length, 'empty')
  return result
}

type FileData = Pick<TallyFileSummary, 'failed' | 'pages' | 'reads' | 'limited'>
type GroupData = Pick<TallyGroup, 'row' | 'expected' | 'locations'> & { status?: TallyStatus }

function summarizeFile(data: FileData, file: number): TallyFileSummary {
  check(data)
  const { failed, pages, reads, limited } = data
  check(typeof failed === 'boolean')
  check(failed ? pages === 0 : integer(pages, MAX_PAGES), 'pages')
  check(failed ? reads === 0 : integer(reads, limits.perFile, 0), 'reads')
  check(Array.isArray(limited) && limited.length <= pages)
  const reduced = new Set<number>()
  for (const page of limited) {
    check(integer(page, pages) && !reduced.has(page))
    reduced.add(page)
  }
  return { file, failed, pages, reads, limited: [...reduced].sort((a, b) => a - b), empty: [] }
}

function classify(mode: TallyMode, row: number | null, qty: number | null, n: number, invalid: boolean): TallyStatus {
  if (invalid) {
    check(row === null && qty === null && n === 1)
    return 'unsupported'
  }
  if (mode === 'unique') {
    check(row === null && qty === null && n > 0)
    return n === 1 ? 'unique' : 'repeat'
  }
  if (row === null) {
    check(qty === 0 && n > 0)
    return 'unexpected'
  }
  check(qty !== null && integer(qty, limits.reads))
  if (n === qty) return 'match'
  if (!n) return 'missing'
  return n < qty ? 'short' : 'over'
}

// One source of truth for unit totals, files, page coverage and group status.
// Rebuild from numeric source data when exporting. Check summary fields
// against the individual reads instead of trusting a stale approval flag.
function derive(mode: TallyMode, data: readonly FileData[], source: readonly GroupData[]): TallyResult {
  check(mode === 'unique' || mode === 'manifest')
  check(Array.isArray(data) && integer(data.length, limits.files), 'files')
  const files: TallyFileSummary[] = [], offsets: number[] = []
  let reads = 0, pages = 0
  for (const item of data) {
    const file = summarizeFile(item, files.length + 1)
    files.push(file)
    offsets.push(reads)
    pages += file.pages
    reads += file.reads
    check(pages <= limits.pages, 'pages')
    check(reads <= limits.reads, 'reads')
  }
  const pageReads = files.map(f => new Uint16Array(f.pages))
  const seen = new Uint8Array(reads)
  const counts = { match: 0, short: 0, over: 0, missing: 0, unexpected: 0, unsupported: 0, unique: 0, repeat: 0 }
  const groups: TallyGroup[] = []
  let units = 0, shortfall = 0, excess = 0, used = 0, lastUnlisted = -1
  check(Array.isArray(source) && source.length <= limits.reads + reads)
  for (const entry of source) {
    check(entry)
    const { row, expected, locations: spots } = entry
    check(Array.isArray(spots) && spots.length <= reads - used)
    const id = groups.length + 1
    const actual = spots.length
    const status = classify(mode, row, expected, actual, entry.status === 'unsupported')
    const locations: TallyLocation[] = []
    let last = -1
    for (const spot of spots) {
      check(spot)
      const { file, page, hit } = spot
      check(integer(file, files.length))
      const pdf = files[file - 1]
      check(integer(page, pdf.pages) && integer(hit, pdf.reads))
      const ordinal = offsets[file - 1] + hit - 1
      check(!seen[ordinal] && ordinal > last)
      if (row === null && last === -1) {
        check(ordinal > lastUnlisted)
        lastUnlisted = ordinal
      }
      seen[ordinal] = 1
      last = ordinal
      check(++pageReads[file - 1][page - 1] <= limits.perPage, 'reads')
      locations.push({ file, page, hit })
    }
    if (row !== null) check(row === id && lastUnlisted === -1)
    if (expected !== null) {
      units += expected
      check(units <= limits.reads, 'limit')
      shortfall += Math.max(expected - actual, 0)
      excess += Math.max(actual - expected, 0)
    } else if (status === 'repeat') excess += actual - 1
    counts[status]++
    used += actual
    groups.push({ id, row, status, expected, actual, locations })
  }
  check(used === reads && (mode === 'unique' || units > 0))
  for (const pdf of files) {
    const totals = pageReads[pdf.file - 1]
    for (let i = 0; i < totals.length; i++) if (totals[i] === 0) pdf.empty.push(i + 1)
  }
  const complete = files.every(pdf => !pdf.failed)
  const ok = complete && reads > 0 && !shortfall && !excess && !counts.unsupported &&
    files.every(pdf => !pdf.empty.length && !pdf.limited.length)
  return {
    mode, files, pages, reads, groups, counts, complete, ok, excess, unsupported: counts.unsupported,
    expected: mode === 'manifest' ? units : null, missing: mode === 'manifest' ? shortfall : null,
  }
}

function samePages(a: readonly number[], b: readonly number[]) {
  return Array.isArray(b) && a.length === b.length && a.every((page, i) => page === b[i])
}

/** @internal Only the sanitized copy is safe for an exported report. */
export function checkedTally(raw: TallyResult): TallyResult {
  check(raw && raw.counts)
  const safe = derive(raw.mode, raw.files, raw.groups)
  for (const key of ['ok', 'complete', 'pages', 'reads', 'expected', 'missing', 'excess', 'unsupported'] as const) {
    check(safe[key] === raw[key])
  }
  for (const status of Object.keys(safe.counts) as TallyStatus[]) check(safe.counts[status] === raw.counts[status])
  for (const file of safe.files) {
    const input = raw.files[file.file - 1]
    check(file.file === input.file && samePages(file.empty, input.empty) && samePages(file.limited, input.limited))
  }
  for (const group of safe.groups) {
    const input = raw.groups[group.id - 1]
    check(group.id === input.id && group.status === input.status && group.actual === input.actual)
  }
  return safe
}

const maxSide = 14400 * 25.4 / 72 + 1e-9
const dimension = (n: number) => Number.isFinite(n) && n > 0 && n <= maxSide
const onPage = (start: number, length: number) =>
  Number.isFinite(start) && start >= 0 && start < 1 && Number.isFinite(length) && length > 0 &&
  length <= 1 && start + length <= 1 + Number.EPSILON

/** An omitted manifest checks recurrence only. File and hit order are stable
 * even when some PDFs failed or multiple files contain the same value. */
export function tally(files: readonly TallyFile[], expected: readonly TallyExpected[] | null): TallyResult {
  check(Array.isArray(files) && integer(files.length, limits.files), 'files')
  const mode: TallyMode = expected === null ? 'unique' : 'manifest'
  const summaries: FileData[] = []
  const groups: GroupData[] = []
  const byCode = new Map<string, GroupData>()
  if (expected !== null) {
    check(Array.isArray(expected))
    check(expected.length, 'empty')
    check(expected.length <= limits.reads, 'limit')
    const validate = manifestValidator()
    for (const entry of expected) {
      const { code, qty, row } = validate(entry, groups.length + 1)
      const group: GroupData = { row, expected: qty, locations: [] }
      byCode.set(code, group)
      groups.push(group)
    }
  }
  let pageCount = 0, readCount = 0
  for (const input of files) {
    check(input)
    const file = summaries.length + 1
    const { scan } = input
    if (scan === null) {
      check(typeof input.error === 'string')
      summaries.push({ failed: true, pages: 0, reads: 0, limited: [] })
      continue
    }
    check(scan && input.error === undefined)
    const { pages, sizes, hits, limited } = scan
    check(integer(pages, MAX_PAGES) && pageCount + pages <= limits.pages, 'pages')
    pageCount += pages
    check(Array.isArray(sizes) && sizes.length === pages)
    for (const size of sizes) check(size && dimension(size.width) && dimension(size.height))
    check(Array.isArray(hits))
    check(hits.length <= limits.perFile && readCount + hits.length <= limits.reads, 'reads')
    readCount += hits.length
    summaries.push({ failed: false, pages, reads: hits.length, limited })
    for (let i = 0; i < hits.length; i++) {
      const read = hits[i]
      check(read)
      const { page, box, text } = read
      check(integer(page, pages) && typeof text === 'string' && box)
      check(onPage(box.left, box.width) && onPage(box.top, box.height))
      const loc = { file, page, hit: i + 1 }
      if (!validTallyCode(text)) {
        groups.push({ row: null, expected: null, status: 'unsupported', locations: [loc] })
        continue
      }
      let group = byCode.get(text)
      if (!group) {
        group = { row: null, expected: mode === 'manifest' ? 0 : null, locations: [] }
        byCode.set(text, group)
        groups.push(group)
      }
      group.locations.push(loc)
    }
  }
  return derive(mode, summaries, groups)
}
