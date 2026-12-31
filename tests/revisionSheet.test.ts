import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { compareRevision } from '../src/revisionCompare'
import { revisionCsv, revisionSheet } from '../src/revisionSheet'
import type { Revision, RevisionInput } from '../src/revisionTypes'

type Read = [page: number, left: number, text: string, top?: number]

function scan(pages: number, points: Read[], limited: number[] = [], width = 210, height = 297): RevisionInput {
  return {
    pages, limited, sizes: Array.from({ length: pages }, () => ({ width, height })),
    hits: points.map(([page, left, text, top = .2]) => ({ page, text, box: { left, top, width: .04, height: .06 } })),
  }
}

function mixed() {
  const approved = scan(4, [
    [1, .1, 'a'], [1, .4, 'b'], [2, .1, 'c'], [2, .5, 'd'], [3, .3, 'e'], [3, .5, ''], [3, .7, 'f'],
  ], [3])
  const revision = scan(5, [
    [1, .1, 'b'], [1, .4, 'a'], [2, .114, 'c'], [4, .2, 'd'], [3, .5, ''], [3, .7, 'f'], [4, .8, 'g'],
  ], [3])
  revision.sizes[1].width = 211
  return compareRevision(approved, revision)
}

// The CSV schema has no free text. A plain split must parse every record
// without quoting, escapes, control characters, formulas or missing fields.
function records(csv: string) {
  assert.equal(csv[0], '\uFEFF')
  assert.equal(csv.slice(-2), '\r\n')
  const [keys, ...rows] = csv.slice(1, -2).split('\r\n').map(line => line.split(','))
  assert.equal(keys.length, new Set(keys).size)
  assert.ok(keys.every(k => /^[a-z0-9_]+$/.test(k)))
  return rows.map(fields => {
    assert.equal(fields.length, keys.length)
    for (const cell of fields) assert.match(cell, /^(?:[A-Z][A-Z_]*|\d+(?:\.\d+)?)?$/)
    return Object.fromEntries(keys.map((k, i) => [k, fields[i]]))
  })
}

const invalid = { name: 'RangeError', message: 'revision' }

function rejectBoth(value: Revision) {
  assert.throws(() => revisionCsv(value, 'fine'), invalid)
  assert.throws(() => revisionSheet(value, 'zh', 'normal'), invalid)
}

test('two swapped codes, a local move and a cross-page move retain their scan numbers', () => {
  const r = mixed()
  const [job, ...lines] = records(revisionCsv(r, 'fine'))
  assert.deepEqual([job.record, job.status, job.quality, job.target_ppi, job.center_tolerance_mm,
    job.page_size_tolerance_mm, job.approved_reads, job.revision_reads, job.approved_pages,
    job.revision_pages, job.review_items, job.scope, job.link_check],
  ['JOB', 'REVIEW', 'FINE', '216', '1', '0.5', '7', '7', '4', '5', '10', 'DECODED_QR_CENTERS', 'NOT_VISITED'])
  assert.deepEqual(lines.map(line => line.status), [
    'CHANGED', 'CHANGED', 'MOVED', 'MOVED', 'MISSING', 'UNSUPPORTED', 'ADDED', 'RESIZED', 'PAGE_ADDED', 'BOTH', 'SAME',
  ])
  const reads = lines.filter(line => line.record === 'QR')
  assert.deepEqual(reads.map(x => x.approved_scan), ['1', '2', '3', '4', '5', '6', '', '7'])
  assert.deepEqual(reads.map(x => x.revision_scan), ['1', '2', '3', '4', '', '5', '7', '6'])
  assert.deepEqual(reads.map(x => x.same_page_distance_mm), ['0', '0', '3.074', '', '', '0', '', '0'])
  assert.deepEqual([reads[2].approved_x_mm, reads[2].revision_x_mm, reads[2].revision_y_mm], ['25.2', '28.274', '68.31'])
  assert.deepEqual([reads[3].approved_page, reads[3].revision_page], ['2', '4'])
  assert.deepEqual([lines[7].approved_width_mm, lines[7].revision_width_mm, lines[7].revision_height_mm], ['210', '211', '297'])
  assert.deepEqual([lines[8].record, lines[8].approved_page, lines[8].revision_page], ['PAGE', '', '5'])
  assert.deepEqual([lines[9].record, lines[9].approved_page, lines[9].revision_page], ['REDUCED', '3', '3'])
})

test('print sheets localize the findings, position convention and limits of a digital comparison', () => {
  const r = mixed()
  const original = structuredClone(r)
  const en = revisionSheet(r, 'en', 'fine')
  const zh = revisionSheet(r, 'zh', 'normal')
  assert.match(en, /<html lang="en">/)
  assert.match(zh, /<html lang="zh-Hans">/)
  for (const label of ['Approved', 'Revision', 'Review needed', 'Job', 'Reviewer', 'Date', 'Corrections',
    '216 ppi', 'straight-line center distance', 'top left', 'Links were never opened', 'physical proof']) {
    assert.ok(en.includes(label), label)
  }
  for (const label of ['签样', '修订稿', '复核人', '日期', '任务', '需人工复核', '144 ppi', '扫描编号',
    '左上角', '直线距离', '漏读', '细微偏移', '字体', '图像', '其他条码', '未访问目标页面', '实物样张']) {
    assert.ok(zh.includes(label), label)
  }
  const labels = (html: string) => Array.from(html.matchAll(/<td class="status">([^<]+)<\/td>/g), m => m[1])
  assert.deepEqual(labels(en), ['Changed', 'Changed', 'Moved', 'Moved', 'Missing', 'Unsupported', 'Added',
    'Resized', 'Page added', 'Reduced scan', 'Match'])
  assert.deepEqual(labels(zh), ['内容变更', '内容变更', '移位', '移位', '未读到', '无法比对', '新增',
    '尺寸变化', '增加一页', '缩小扫描', '相符'])
  assert.match(zh, /第 2 页 &nbsp; #3<br><span class="mono">X28\.27 Y68\.31/)
  assert.match(en, /211×297 mm/)
  assert.match(en, /<td class="delta">3\.07<\/td>/)
  assert.deepEqual(r, original)
})

test('decisions use the unrounded Euclidean distance and the separate page-size threshold', () => {
  const point = (left: number, top: number) => scan(1, [[1, left, 'secret', top]], [], 100, 100)
  const a = point(.1, .1)
  const at = compareRevision(a, point(.13, .14), 5)
  const [job, row] = records(revisionCsv(at, 'normal'))
  assert.equal(job.status, 'DIGITAL_MATCH')
  assert.equal(job.target_ppi, '144')
  assert.equal(job.center_tolerance_mm, '5')
  assert.equal(row.same_page_distance_mm, '5')
  assert.match(revisionSheet(at, 'en', 'normal'), /All reads match\. Check a printed proof\./)
  const outside = compareRevision(a, point(.130001, .14), 5)
  const [, move] = records(revisionCsv(outside, 'fine'))
  assert.equal(move.status, 'MOVED')
  assert.ok(Number(move.same_page_distance_mm) > 5)
  assert.ok(revisionSheet(outside, 'en', 'fine').includes('<td class="delta">&gt;5</td>'))
  const near = compareRevision(a, point(.100001, .1), .5)
  assert.ok(revisionSheet(near, 'zh', 'fine').includes('<td class="delta">&lt;0.01</td>'))
  const b = point(.1, .1)
  b.sizes[0].height = 100.5
  assert.equal(records(revisionCsv(compareRevision(a, b, .5), 'normal'))[0].status, 'DIGITAL_MATCH')
  b.sizes[0].height += .00001
  const resized = records(revisionCsv(compareRevision(a, b, .5), 'fine'))
  assert.deepEqual(resized.map(row => row.status), ['REVIEW', 'RESIZED', 'SAME'])
  assert.equal(resized[1].revision_height_mm, '100.50001')
})

test('no reads, one-sided reads and reduced scans never signal a pass', () => {
  const blank = scan(1, [])
  const empty = compareRevision(blank, blank)
  const rows = records(revisionCsv(empty, 'normal'))
  assert.deepEqual(rows.map(r => [r.record, r.status]), [['JOB', 'REVIEW'], ['NO_READS', 'APPROVED'], ['NO_READS', 'REVISION']])
  const page = revisionSheet(empty, 'en', 'fine')
  assert.match(page, /No QR reads in either PDF\. Inspect the source and rescan\./)
  assert.match(page, /01 \/ 01/)
  assert.doesNotMatch(page, /All reads match|<tbody>|class="box"/)
  assert.match(revisionSheet(empty, 'zh', 'fine'), /两份文件未读到二维码。请检查原文件并重新扫描。/)
  const left = scan(3, [[1, .3, 'secret']], [2, 3])
  const right = scan(2, [[1, .3, 'secret']], [1, 2])
  const only = compareRevision(blank, right)
  assert.match(revisionSheet(only, 'en', 'normal'), /No QR reads in Approved/)
  assert.match(revisionSheet(compareRevision(left, blank), 'zh', 'fine'), /修订稿未读到二维码/)
  const [summary, ...issues] = records(revisionCsv(compareRevision(left, right), 'normal'))
  assert.equal(summary.status, 'REVIEW')
  assert.equal(summary.review_items, '4')
  assert.deepEqual(issues.map(x => [x.status, x.approved_page, x.revision_page]), [
    ['PAGE_MISSING', '3', ''], ['REVISION', '', '1'], ['BOTH', '2', '2'], ['APPROVED', '3', ''], ['SAME', '1', '1'],
  ])
  const limited = compareRevision(left, left)
  assert.deepEqual(records(revisionCsv(limited, 'fine')).map(r => r.status), ['REVIEW', 'BOTH', 'BOTH', 'SAME'])
  assert.match(revisionSheet(limited, 'zh', 'normal'), /请人工检查小码/)
})

test('unknown fields, QR text, source names, images and live elements are never exported', () => {
  const payload = '=HYPERLINK("https://private.invalid/canary")\r\n</style><img src=x><script>alert(1)</script>'
  const a = scan(1, [[1, .1, payload]])
  const r = compareRevision(a, a)
  const expected = compareRevision(scan(1, [[1, .1, 'other']]), scan(1, [[1, .1, 'other']]))
  for (const obj of [r, r.entries[0], r.entries[0].before!, r.entries[0].after!, r.counts]) {
    Object.assign(obj, { filename: 'canary.pdf', url: payload, text: payload, title: payload, image: 'data:image/png,canary' })
    Object.defineProperty(obj, 'label', { get() { throw Error('sensitive field accessed') } })
    Object.freeze(obj)
  }
  for (const html of [revisionSheet(r, 'zh', 'normal'), revisionSheet(r, 'en', 'fine')]) {
    assert.match(html, /Content-Security-Policy" content="default-src 'none'/)
    assert.doesNotMatch(html, /canary|https?:|data:|url\(|@import|<\s*(?:script|img|svg|a|link|form|iframe|object|video)\b|\s(?:src|href|on\w+)=/i)
  }
  assert.equal(revisionSheet(r, 'zh', 'normal'), revisionSheet(expected, 'zh', 'normal'))
  assert.equal(revisionCsv(r, 'fine'), revisionCsv(expected, 'fine'))
  records(revisionCsv(r, 'fine'))
})

test('both writers reject corrupted counts, indices, page geometry, pairings and unsafe tokens', () => {
  const r = mixed()
  const bad = '\r\n=canary<script>'
  assert.throws(() => revisionSheet(r, bad as 'en', 'fine'), invalid)
  assert.throws(() => revisionSheet(r, 'en', bad as 'fine'), invalid)
  assert.throws(() => revisionCsv(r, bad as 'normal'), invalid)
  rejectBoth(null as unknown as Revision)
  const corruptions: ((value: Revision) => void)[] = [
    v => { v.ok = true },
    v => { v.beforeCount = 501 },
    v => { v.afterCount-- },
    v => { v.beforePages = 0 },
    v => { v.afterPages = 501 },
    v => { v.counts.same++ },
    v => { v.tolerance = bad as unknown as 1 },
    v => { v.beforeLimited = [3, 3] },
    v => { v.afterLimited = [6] },
    v => { v.afterLimited = [.25] },
    v => { v.pageChanges.pop() },
    v => { v.pageChanges.push(v.pageChanges[0]) },
    v => { v.pageChanges[0].before!.width = 210.5 },
    v => { v.pageChanges[0].after!.width = 0 },
    v => { v.pageChanges[0].before!.height = Infinity },
    v => { v.pageChanges[1].before = { width: 4, height: 5 } },
    v => { v.entries[0].status = '__proto__' as 'same' },
    v => { v.entries[0].status = bad as 'changed' },
    v => { v.entries[0].before!.index++ },
    v => { v.entries[0].before!.page = 0 },
    v => { v.entries[0].before!.page = 2 },
    v => { v.entries[0].after!.x = bad as unknown as number },
    v => { v.entries[0].after!.x = NaN },
    v => { v.entries[0].after!.y = 5080.1 },
    v => { v.entries[2].after!.x = 212 },
    v => { v.entries[2].after!.x = v.entries[2].before!.x },
    v => { v.entries[4].before = null },
    v => { v.entries[5].after!.x += 50 },
    v => { v.entries[6].after!.x = -1 },
    v => { v.entries.length = 1001 },
    v => { delete v.entries[0] },
  ]
  for (const corrupt of corruptions) {
    const value = structuredClone(r)
    corrupt(value)
    rejectBoth(value)
  }
})

test('the 500-page limit keeps every finding, page heading and manual check on a complete sheet', () => {
  const pages = Array.from({ length: 500 }, (_, i) => i + 1)
  const a = scan(500, pages.map(p => [p, .89767, '', .89171]), pages, 5079.98, 5079.99)
  const b = scan(500, pages.map(p => [p, .78892, '', .89171]), pages, 5078.23, 5078.12)
  const result = compareRevision(a, b)
  const [job, ...all] = records(revisionCsv(result, 'fine'))
  assert.equal(job.review_items, '2000')
  assert.equal(all.length, 2000)
  assert.equal(all.filter(r => r.status === 'UNSUPPORTED').length, 1000)
  assert.equal(all.filter(r => r.record === 'PAGE').length, 500)
  assert.equal(all.filter(r => r.record === 'REDUCED').length, 500)
  assert.equal(all[499].approved_scan, '500')
  assert.equal(all[999].revision_scan, '500')
  for (const lang of ['en', 'zh'] as const) {
    const html = revisionSheet(result, lang, 'fine')
    const sheets = Array.from(html.matchAll(/<article class="sheet(?: next)?">([\s\S]*?)<\/article>/g), m => m[1])
    assert.equal(sheets.length, 126)
    assert.equal(html.match(/class="box"/g)?.length, 2000)
    assert.equal(html.match(/class="sheet next"/g)?.length, sheets.length - 1)
    assert.match(html, /@page\{size:auto;margin:12mm\}/)
    assert.match(html, /break-inside:avoid/)
    assert.match(html, /break-before:page/)
    assert.doesNotMatch(html, /overflow:hidden|break-after:always/)
    sheets.forEach((sheet, i) => {
      assert.ok(sheet.includes('QRKiln Proof') && sheet.includes(String(i + 1).padStart(2, '0') + ' / 126'))
      assert.equal(sheet.match(/<thead>/g)?.length, 1)
      assert.match(sheet, /<footer>/)
      const rows = sheet.match(/class="box"/g)?.length ?? 0
      assert.ok(rows >= 4 && rows <= (i ? 16 : 11))
    })
  }
})

test('short last sheets borrow rows without blank pages or orphaned checks', () => {
  for (const total of [1, 10, 11, 12, 13, 14, 15, 26, 27, 28, 29, 30, 31, 44]) {
    const a = scan(total, Array.from({ length: total }, (_, i) => [i + 1, .1, 'repeat']))
    const html = revisionSheet(compareRevision(a, a), 'en', 'normal')
    const sheets = html.split('<article ').slice(1)
    assert.equal(sheets.length, 1 + Math.ceil(Math.max(0, total - 11) / 16))
    assert.equal(html.match(/class="box"/g)?.length, total)
    for (const sheet of sheets) assert.ok((sheet.match(/class="box"/g)?.length ?? 0) >= Math.min(4, total))
  }
})
