import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { parseTallyList, tally } from '../src/tallyCore'
import { tallyCsv, tallySheet } from '../src/tallyReport'
import { TALLY_FORMATS, TallyFailure } from '../src/tallyTypes'
import type { TallyFile, TallyFormat, TallyQuality, TallyResult } from '../src/tallyTypes'

const failed: TallyFile = { scan: null, error: 'PRIVATE invoice.pdf failed' }

function pdf(values: string[], pages = 1, limited: number[] = []): TallyFile {
  return {
    scan: {
      pages, sizes: Array.from({ length: pages }, () => ({ width: 200, height: 100 })), limited,
      hits: values.map((text, i) => ({
        page: i % pages + 1, text, box: { left: .1, top: .4, width: .5, height: .3 },
      })),
    },
  }
}

function partial() {
  return tally([
    pdf(['B', 'UNLISTED', 'A', 'D'], 2), failed, pdf(['B', '', 'UNLISTED', 'D']), pdf([], 1, [1]),
  ], parseTallyList('code,qty\nA,3\nB,1\nC,2\nD,2'))
}

function records(csv: string) {
  assert.equal(csv.charCodeAt(0), 0xfeff)
  assert.equal(csv.slice(-2), '\r\n')
  const [names, ...lines] = csv.slice(1, -2).split('\r\n').map(line => line.split(','))
  assert.equal(names.length, new Set(names).size)
  assert.ok(names.every(k => /^[a-z0-9_]+$/.test(k)))
  return lines.map(cells => {
    assert.equal(cells.length, names.length)
    assert.ok(cells.every(c => /^(?:[A-Z][A-Z0-9_]*|\d+)?$/.test(c)))
    return Object.fromEntries(names.map((k, i) => [k, cells[i]]))
  })
}

test('partial CSV keeps source file ordinals, both page warnings, all groups and each individual read', () => {
  const rows = records(tallyCsv(partial(), 'DataMatrix', 'normal'))
  const job = rows[0]
  assert.deepEqual([job.record, job.status, job.format, job.quality, job.files, job.failed_files,
    job.pages, job.empty_pages, job.reduced_pages, job.groups, job.issue_groups],
    ['JOB', 'INCOMPLETE', 'DATAMATRIX', 'NORMAL', '4', '1', '4', '1', '1', '6', '5'])
  assert.deepEqual([job.expected, job.reads, job.missing, job.excess, job.unsupported], ['8', '8', '4', '3', '1'])
  assert.ok(rows.every(r => r.scope === 'PARTIAL' && r.mode === 'MANIFEST'))
  const pick = (kind: string) => rows.filter(r => r.record === kind)
  assert.deepEqual(pick('FILE').map(f => [f.file, f.status, f.pages, f.reads]), [
    ['1', 'SCANNED', '2', '4'], ['2', 'FAILED', '', ''], ['3', 'SCANNED', '1', '4'], ['4', 'NO_READS', '1', '0'],
  ])
  assert.deepEqual(pick('PAGE').map(p => [p.file, p.page, p.status]), [['4', '1', 'NO_READS'], ['4', '1', 'REDUCED']])
  assert.deepEqual(pick('GROUP').map(g => [g.status, g.manifest_row, g.expected, g.reads, g.missing, g.excess]), [
    ['SHORT', '1', '3', '1', '2', '0'], ['OVER', '2', '1', '2', '0', '1'], ['MISSING', '3', '2', '0', '2', '0'],
    ['MATCH', '4', '2', '2', '0', '0'], ['UNEXPECTED', '', '0', '2', '0', '2'], ['UNSUPPORTED', '', '', '1', '', ''],
  ])
  assert.deepEqual(pick('LOCATION').map(r => [r.group_id, r.file, r.page, r.hit]), [
    ['1', '1', '1', '3'], ['2', '1', '1', '1'], ['2', '3', '1', '1'], ['4', '1', '2', '4'],
    ['4', '3', '1', '4'], ['5', '1', '2', '2'], ['5', '3', '1', '3'], ['6', '3', '1', '2'],
  ])
})

test('unique reports never imply a manifest check, even when there are no repeats', () => {
  const r = tally([pdf(['text', 'text']), pdf(['text', 'other'])], null)
  const rows = records(tallyCsv(r, 'QRCode', 'fine'))
  assert.deepEqual([rows[0].status, rows[0].quality, rows[0].excess], ['REVIEW', 'FINE', '2'])
  assert.ok(rows.every(a => a.scope === 'ALL_FILES' && a.mode === 'UNIQUE' && !a.expected && !a.missing && !a.manifest_row))
  const groups = rows.filter(a => a.record === 'GROUP')
  assert.deepEqual(groups.map(a => [a.status, a.excess]), [['REPEAT', '2'], ['UNIQUE', '0']])
  const sheet = tallySheet(r, 'QRCode', 'fine', 'zh')
  assert.match(sheet, /仅查重复/)
  assert.match(sheet, /不检查漏码/)
  assert.match(sheet, /1\/1\/1<br>2\/1\/1/)
  assert.doesNotMatch(sheet, /1\/1\/2/)
  const clean = tally([pdf(['A', 'B'])], null)
  const listed = tally([pdf(['A', 'B'])], parseTallyList('code\nA\nB'))
  for (const format of TALLY_FORMATS) {
    assert.equal(records(tallyCsv(clean, format, 'normal'))[0].status, 'NO_REPEATS')
    assert.equal(records(tallyCsv(listed, format, 'normal'))[0].status, 'COUNTS_MATCH')
    assert.match(tallySheet(clean, format, 'fine', 'en'), /Missing codes were not checked/)
    assert.match(tallySheet(listed, format, 'normal', 'en'), /Read counts match the manifest/)
  }
})

test('paper shows why the job needs review, even without a single abnormal group', () => {
  const r = partial()
  const original = structuredClone(r)
  const zh = tallySheet(r, 'Code128', 'normal', 'zh')
  const en = tallySheet(r, 'Code128', 'fine', 'en')
  for (const word of ['QRKiln Tally', '数量对账单', '整单未完成', '读取失败 1 份', '暂计', '清单核对', '标准扫描',
    'Code 128', '任务', '日期', '复核人', '清单行号不含标题', '文件内读码序号', '未读到码', '降采样', '少读', '多读',
    '清单外', '无法比对', '裁切线外', '实物样张', '异常页见 CSV']) assert.ok(zh.includes(word), word)
  for (const word of ['QRKiln Tally', 'Incomplete', 'provisional', 'rerun the batch', 'Code 128', 'Fine scan',
    'Row excludes header', 'First and last', 'File', 'Date', 'Reviewer', 'Failed', 'Reduced', 'No links were opened',
    'Unlisted', 'Unsupported', 'trim waste', 'See CSV', '1/2/2<br>3/1/3']) assert.ok(en.includes(word), word)
  assert.equal(en.match(/class="box"/g)?.length, r.files.length + 5)
  assert.deepEqual(r, original)
  const a = parseTallyList('code\nA')
  const incomplete = tally([pdf(['A']), failed], a)
  const reduced = tally([pdf(['A'], 1, [1])], a)
  const empty = tally([pdf([])], null)
  for (const item of [incomplete, reduced, empty]) {
    const sheet = tallySheet(item, 'QRCode', 'fine', 'en')
    assert.doesNotMatch(sheet, /Read counts match|No repeated reads|<h2>Review groups/)
    assert.match(sheet, /Incomplete|Review needed|No reads\./)
  }
  assert.match(tallySheet(tally([failed], null), 'EAN13', 'normal', 'zh'), /整单未完成/)
})

test('neither writer can reveal an arbitrary code, filename, scanner message or other private fields', () => {
  const payloads = [
    '=HYPERLINK("https://private.invalid/token")', '-2+PRIVATE', '@PRIVATE', '+PRIVATE',
    '</style><img src="PRIVATE"><script>alert(1)</script>', 'PRIVATE,;"payload"', 'PRIVATE\n=1',
  ]
  const run = (codes: string[]) => tally([pdf(codes), failed], codes.slice(0, 5).map((code, i) => ({ row: i + 1, code, qty: 1 })))
  const clean = run(['A', 'B', 'C', 'D', 'E', 'F', ''])
  const r = run(payloads)
  assert.doesNotMatch(JSON.stringify(r), /private|hyperlink|<script/i)
  for (const source of [r, r.counts, r.files[0], r.groups[0], r.groups[0].locations[0]]) {
    Object.assign(source, { code: payloads[0], error: 'PRIVATE', text: payloads[4], filename: 'PRIVATE.pdf' })
    Object.defineProperty(source, 'title', { get() { throw Error('metadata access') } })
    Object.freeze(source)
  }
  const csv = tallyCsv(r, 'EAN13', 'fine')
  records(csv)
  assert.equal(csv, tallyCsv(clean, 'EAN13', 'fine'))
  for (const lang of ['en', 'zh'] as const) {
    const html = tallySheet(r, 'DataMatrix', 'normal', lang)
    assert.equal(html, tallySheet(clean, 'DataMatrix', 'normal', lang))
    assert.match(html, /Content-Security-Policy" content="default-src 'none'/)
    assert.doesNotMatch(html, /private|https?:|data:|url\(|@import|<\s*(?:script|img|svg|a|link|form|iframe|object|video)\b|\s(?:src|href|on\w+)=/i)
  }
})

test('stale summaries, forged positions and unsafe tokens fail closed in both writers', () => {
  const r = partial()
  const bad = '=PRIVATE<script>\n'
  for (const format of [bad, '__proto__', 'constructor'] as unknown as TallyFormat[]) {
    assert.throws(() => tallySheet(r, format, 'fine', 'en'), TallyFailure)
    assert.throws(() => tallyCsv(r, format, 'fine'), TallyFailure)
  }
  assert.throws(() => tallyCsv(r, 'QRCode', bad as TallyQuality), TallyFailure)
  assert.throws(() => tallySheet(r, 'QRCode', 'fine', bad as 'en'), TallyFailure)
  const edits: ((r: TallyResult) => void)[] = [
    a => { a.mode = bad as 'unique' },
    a => { a.complete = true },
    a => { a.ok = true },
    a => { a.expected = Infinity },
    a => { a.counts.short++ },
    a => { a.excess = 0 },
    a => { a.missing = 0 },
    a => { a.unsupported = 0 },
    a => { a.pages = 5000 },
    a => { a.reads = 0 },
    a => { a.files[1].failed = false },
    a => { a.files[1].file = 1 },
    a => { a.files[3].empty = [] },
    a => { a.files[3].limited = [NaN] },
    a => { a.groups[0].row = 3 },
    a => { a.groups[0].actual = 0 },
    a => { a.groups[0].status = bad as 'unique' },
    a => { a.groups[0].expected = bad as unknown as number },
    a => { a.groups[0].locations[0].file = 2 },
    a => { a.groups[0].locations[0].page = 25 },
    a => { a.groups[0].locations[0].hit = 0 },
    a => { a.groups[0].locations[0].hit = a.groups[1].locations[0].hit },
    a => { a.groups[1].locations.reverse() },
    a => { a.groups[2].id = NaN },
    a => { a.groups[2].locations.length = 10001 },
    a => { a.groups.reverse() },
    a => { a.groups.pop() },
  ]
  for (const edit of edits) {
    const copy = structuredClone(r)
    edit(copy)
    assert.throws(() => tallyCsv(copy, 'QRCode', 'fine'), TallyFailure)
    assert.throws(() => tallySheet(copy, 'QRCode', 'fine', 'zh'), TallyFailure)
  }
})

test('a 10,000-unit manifest plus 10,000 unrelated reads keeps full CSV trace and bounded paper output', () => {
  const expected = Array.from({ length: 10000 }, (_, i) => ({ code: 'wanted-' + i, row: i + 1, qty: 1 }))
  const files = Array.from({ length: 50 }, (_, file) =>
    pdf(Array.from({ length: 200 }, (_, i) => 'extra-' + file + '-' + i), 40, [39, 40]))
  const r = tally(files, expected)
  const csv = tallyCsv(r, 'EAN13', 'normal')
  assert.equal(csv.match(/^GROUP,/gm)?.length, 20000)
  assert.equal(csv.match(/^LOCATION,/gm)?.length, 10000)
  assert.equal(csv.match(/^PAGE,REDUCED/gm)?.length, 100)
  assert.equal(csv.match(/^FILE,/gm)?.length, 50)
  assert.match(csv, /LOCATION,UNEXPECTED,ALL_FILES,MANIFEST,,,50,40,200,20000,/)
  assert.doesNotMatch(csv, /wanted-|extra-/)
  const html = tallySheet(r, 'EAN13', 'normal', 'en')
  assert.match(html, /Review groups 20000/)
  assert.match(html, /first 24 only/)
  assert.match(html, /@page\{size:auto;margin:12mm\}/)
  assert.match(html, /break-inside:avoid/)
  assert.match(html, /break-before:page/)
  assert.doesNotMatch(html, /overflow:hidden|break-after:always/)
  assert.equal(html.match(/class="box"/g)?.length, 50 + 24)
  const sheets = html.split('<article ').slice(1)
  assert.equal(sheets.length, 6)
  assert.equal(html.match(/class="sheet next"/g)?.length, sheets.length - 1)
  for (const [i, sheet] of sheets.entries()) {
    assert.ok(sheet.includes('QRKiln Tally') && sheet.includes('0' + (i + 1) + ' / 06'))
    assert.match(sheet, /<thead>.*<\/thead>/)
    assert.match(sheet, /<footer>/)
    const checks = sheet.match(/class="box"/g)?.length ?? 0
    assert.ok(checks >= 3 && checks <= (i ? 15 : 10))
  }
})
