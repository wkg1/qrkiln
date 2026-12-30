import assert from 'node:assert/strict'
import test from 'node:test'
import { compareCodes } from '../src/proofCompare'
import type { Comparison, Expected } from '../src/proofCompare'
import { proofSheet } from '../src/proofSheet'

const options = { quality: 'normal', limited: [] } as const
const secret = 'private-73462'
const attack = '</td><img src="https://' + secret + '.example/" onerror="alert(1)"><script>alert(2)</script>'
function list(n: number): Expected[] {
  return Array.from({ length: n }, (_, i) => ({
    row: i + 1, page: i + 1, label: attack, url: 'https://example.org/' + secret + '/' + (i + 1),
  }))
}

function fixture() {
  const records = list(9)
  const found = [1, 3, 2, 4, 0, 6, 6, 8].flatMap((n, i) => n ? [{ page: i + 1, text: records[n - 1].url }] : [])
  found.push({ page: 8, text: 'https://example.com/extra' }, { page: 8, text: attack })
  return compareCodes(records, found, 8)
}

function rows(html: string) {
  return [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(table =>
    [...table[1].matchAll(/<tr(?: class="issue")?>(.*?)<\/tr>/g)].map(tr =>
      [...tr[1].matchAll(/<td class="(?:num|status)">([^<]+)<\/td>/g)].map(td => td[1])))
}

test('handoff starts with exceptions, preserves one-based references and leaves every review box blank', () => {
  const data = fixture()
  const snapshot = structuredClone(data)
  const html = proofSheet(data, 'en', options)
  assert.deepEqual(data, snapshot)
  assert.equal(proofSheet(data, 'en', options), html)
  assert.match(html, /<title>QRKiln Proof \| Print handoff<\/title>/)
  for (const field of ['Job', 'Date', 'Reviewer', 'Normal scan', 'Print approval requires', 'Digital scans can miss codes',
    'Links were never opened', 'Positions within a page remain unchecked', 'Tick each box after manual review']) {
    assert.ok(html.includes(field))
  }
  assert.match(html, /PDF pages<b>8<\/b>.*List rows<b>9<\/b>.*Codes read<b>9<\/b>.*Matches<b>4<\/b>.*Flags<b>8<\/b>/)
  assert.equal(html.match(/class="box"/g)?.length, 12)
  assert.equal(html.match(/class="issue"/g)?.length, 8)
  assert.deepEqual(rows(html), [[
    ['2', '2', '3', '3', 'Wrong page'], ['3', '3', '2', '2', 'Wrong page'],
    ['5', '5', '-', '-', 'Missing'], ['7', '7', '-', '-', 'Missing'], ['9', '9', '-', '-', 'Out of range'],
    ['-', '-', '7', '6', 'Duplicate'], ['-', '-', '8', '8', 'Extra'], ['-', '-', '8', '9', 'Non-URL / risk'],
    ['1', '1', '1', '1', 'Match'], ['4', '4', '4', '4', 'Match'], ['6', '6', '6', '5', 'Match'], ['8', '8', '8', '7', 'Match'],
  ]])
})

test('Chinese labels, fine mode and page reductions are printed separately without changing the source array', () => {
  const limited = Object.freeze([8, 3, 1, 4, 2, 6])
  const html = proofSheet(fixture(), 'zh', { quality: 'fine', limited })
  for (const field of ['印前交接单', '复核人', '清单行号', '应在页', '读到页', '扫描编号', '人工复核', '精细扫描',
    '页码错位', '未读到', '多余重复码', '非网址或异常', '未访问目标页面', '同一页内的位置', '实物样张', '缩小扫描']) {
    assert.ok(html.includes(field))
  }
  assert.match(html, /<aside>.*<div class="ranges">1-4, 6, 8<\/div><\/aside>/)
  assert.doesNotMatch(html, /已验收|已通过|已批准|<aside>[^<]*私密/)
  assert.deepEqual(limited, [8, 3, 1, 4, 2, 6])
})

test('a match without a page column cannot imply page placement or print approval', () => {
  const records = list(2).map(r => ({ ...r, page: null }))
  const data = compareCodes(records, records.map(r => ({ page: 3 - r.row, text: r.url })), 2)
  assert.equal(data.ok, true)
  const html = proofSheet(data, 'en', options)
  assert.deepEqual(rows(html), [[['1', '-', '2', '1', 'Match'], ['2', '-', '1', '2', 'Match']]])
  assert.match(html, /No page numbers supplied\. Compared URL text and counts only\./)
  assert.match(html, /Flags<b>0<\/b>/)
  assert.doesNotMatch(html, /<aside>|class="issue"|approved|accepted|passed|verified/i)
  assert.match(proofSheet(data, 'zh', options), /清单未指定页码，仅核对网址和次数/)
  const empty = compareCodes(records, [], 1)
  assert.match(proofSheet({ ...empty, pageCount: 0 }, 'en', options), /PDF pages<b>0<\/b>/)
})

test('the sheet ignores even hostile metadata and emits no active or external content', () => {
  const data = fixture()
  const before = proofSheet(data, 'en', options)
  const hidden = { get() { throw new Error('sensitive property read') } }
  for (const e of data.entries) {
    Object.defineProperties(e, { url: hidden, text: hidden, label: hidden, name: hidden })
  }
  Object.assign(data, { fileName: attack, title: attack, href: attack })
  const opts = { ...options, hits: [attack] }
  const html = proofSheet(data, 'en', opts)
  assert.equal(html, before)
  assert.match(html, /Content-Security-Policy.*default-src 'none'/)
  assert.doesNotMatch(html, /private-73462|https?:\/\/|example\.(?:org|com)|data:|javascript:|url\s*\(|@import/i)
  assert.doesNotMatch(html, /<(?:script|a|link|iframe|embed|img|svg|base|form|input|button|object|canvas)\b|\s(?:src|on\w+|href)=/i)
})

test('600 outcomes with 250 noncontiguous reductions fit bounded, nonempty sheets with repeated headers', () => {
  const scans = Array.from({ length: 500 }, (_, i) => ({ page: i + 1, text: attack }))
  const data = compareCodes(list(100), scans, 500)
  const limited = scans.filter(s => s.page % 2).map(s => s.page)
  for (const lang of ['zh', 'en'] as const) {
    const html = proofSheet(data, lang, { quality: 'fine', limited })
    const pages = rows(html)
    const ranges = /<div class="ranges">(.*?)<\/div>/.exec(html)
    assert.ok(ranges)
    const lines = ranges[1].split('<br>')
    assert.ok(lines.every(s => s.length <= 76))
    assert.deepEqual(lines.flatMap(s => s.split(', ').map(Number)), limited)
    assert.ok(pages[0].length <= 7)
    assert.equal(pages.length, 27)
    assert.equal(pages.flat().length, 600)
    assert.equal(pages.flat().at(-1)?.[3], '500')
    assert.equal(html.match(/class="box"/g)?.length, 600)
    assert.equal(html.match(/<thead>/g)?.length, pages.length)
    assert.equal(html.match(/<h1>QRKiln Proof<\/h1>/g)?.length, pages.length)
    assert.equal(html.match(/<article class="sheet next">/g)?.length, pages.length - 1)
    assert.equal(html.match(/<footer>/g)?.length, pages.length)
    assert.equal(html.match(/<aside>/g)?.length, 1)
    assert.match(html, /class="folio">27 \/ 27/)
    assert.match(html, /@page\{size:auto;margin:12mm\}/)
    assert.match(html, /thead\{display:table-header-group/)
    assert.match(html, /page-break-inside:avoid;break-inside:avoid/)
    assert.doesNotMatch(html, /page-break-after:always|overflow:hidden|private-73462/)
    assert.ok(pages.every(page => page.length > 0 && page.length <= 23))
  }
  const all = proofSheet(data, 'en', { ...options, limited: scans.map(s => s.page) })
  assert.match(all, /<div class="ranges">1-500<\/div>/)
})

test('page boundaries do not leave an empty final sheet or a stranded last row', () => {
  for (const count of [1, 2, 16, 17, 18, 19, 21, 22, 39, 40, 41, 42, 63, 64, 83, 100]) {
    const data = compareCodes(list(count), [], 100)
    const pages = rows(proofSheet(data, 'en', options))
    assert.equal(pages.length, 1 + Math.ceil(Math.max(0, count - 17) / 23))
    assert.ok(pages[0].length <= 17)
    assert.ok(pages.slice(1).every(p => p.length >= 5 && p.length <= 23))
    assert.deepEqual(pages.flat().map(r => Number(r[0])), Array.from({ length: count }, (_, i) => i + 1))
  }
})

test('reject inconsistent limits, statuses, references, totals or settings without echoing supplied strings', () => {
  const invalid = (fn: () => unknown) => assert.throws(fn, { name: 'RangeError', message: 'sheet' })
  const valid = fixture()
  invalid(() => proofSheet(valid, attack as 'zh', options))
  for (const settings of [null, { quality: attack, limited: [] }, { quality: 'normal', limited: attack },
    ...[[null], [0], [9], [1.2], [NaN], [1, 1], [attack], [Infinity]].map(limited => ({ quality: 'fine', limited }))]) {
    invalid(() => proofSheet(valid, 'en', settings as unknown as typeof options))
  }
  for (const patch of [
    { foundCount: 501 }, { expectedCount: 101 }, { expectedCount: 0 }, { foundCount: -1 }, { pageCount: 501 },
    { pageCount: NaN }, { pageCount: 1.2 }, { hasPages: attack }, { ok: true }, { counts: {} },
    { counts: { ...valid.counts, match: attack } }, { entries: [] }, { entries: new Array(601) },
  ]) invalid(() => proofSheet({ ...valid, ...patch } as Comparison, 'en', options))
  for (const patch of [
    { row: 2 }, { row: 101 }, { row: attack }, { actualPage: 9 }, { actualPage: null }, { expectedPage: 0 },
    { expectedPage: null }, { foundIndex: -1 }, { foundIndex: 2 }, { foundIndex: attack }, { foundIndex: null },
    { status: 'wrong_page' }, { status: '__proto__' }, { status: attack },
  ]) {
    const changed = fixture()
    Object.assign(changed.entries[0], patch)
    invalid(() => proofSheet(changed, 'en', options))
  }
})
