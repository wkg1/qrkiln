import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { csvTable, PRESS_LIMIT } from '../src/pressInput'
import { compareCodes, parseExpected, ProofCompareError, reportCsv, readExpectedFile } from '../src/proofCompare'
import type { CompareErrorCode, Expected, Found } from '../src/proofCompare'

const a = 'https://example.org/listen/01'
const b = 'http://example.org/listen/02'
const other = 'https://example.org/listen/03'
const marker = 'private-customer-493'
const chapter = (row: number, url: string, page: number | null): Expected => ({ row, url, label: marker, page })
const scan = (page: number, text: string): Found => ({ page, text })
const sample = (file: string) => readFileSync(new URL('../examples/press/' + file, import.meta.url), 'utf8')

function fails(code: CompareErrorCode, run: () => unknown, row?: number) {
  assert.throws(run, (error: unknown) => error instanceof ProofCompareError && error.code === code &&
    error.message === code && (row === undefined || error.row === row) && !JSON.stringify(error).includes(marker))
}

test('replacement files must be complete, valid UTF-8 lists before committing to the editor', async () => {
  assert.equal(await readExpectedFile(new Blob(['\ufeffurl\r\n' + a])), 'url\r\n' + a)
  const invalid: Array<[CompareErrorCode, Blob]> = [
    ['size', new Blob(['x'.repeat(PRESS_LIMIT + 1)])],
    ['encoding', new Blob([Uint8Array.of(255, 254)])],
    ['columns', new Blob(['page,url\n1,' + a + '\n2'])],
    ['empty', new Blob(['url\n'])],
    ['url', new Blob(['url\n' + a + '\nnope'])],
  ]
  for (const [code, file] of invalid) {
    await assert.rejects(readExpectedFile(file), (e: unknown) => e instanceof ProofCompareError && e.code === code)
  }
})

test('eight pages expose two exchanged links, a blank page and a repeated sixth link on page seven', () => {
  const chapters = parseExpected(sample('chapters.csv')).slice(0, 8)
  const expected = parseExpected(csvTable([['page', 'url', 'label'], ...chapters.map(e => [e.row, e.url, e.label])]))
  const originals = expected.map(e => scan(e.row, e.url))
  assert.equal(compareCodes(expected, originals, 8).ok, true)
  const found = [1, 3, 2, 4, 0, 6, 6, 8].flatMap((n, i) => n ? [scan(i + 1, expected[n - 1].url)] : [])
  const result = compareCodes(expected, found, 8)
  assert.deepEqual(result.counts, { match: 4, wrong_page: 2, missing: 2, out_of_range: 0, duplicate: 1, extra: 0, non_url: 0 })
  assert.deepEqual([result.hasPages, result.pageCount, result.expectedCount, result.foundCount, result.ok], [true, 8, 8, 7, false])
  assert.deepEqual(result.entries.map(e => [e.status, e.row, e.expectedPage, e.actualPage, e.foundIndex]), [
    ['match', 1, 1, 1, 0], ['wrong_page', 2, 2, 3, 2], ['wrong_page', 3, 3, 2, 1],
    ['match', 4, 4, 4, 3], ['missing', 5, 5, null, null], ['match', 6, 6, 6, 4],
    ['missing', 7, 7, null, null], ['match', 8, 8, 8, 6], ['duplicate', null, null, 7, 5],
  ])
  const csv = reportCsv(result, false)
  assert.match(csv, /WRONG_PAGE,2,2,3,3,URL_PAGE_COUNT,NOT_VISITED,REVIEW\r\n/)
  assert.match(csv, /DUPLICATE,,,7,6,URL_PAGE_COUNT,NOT_VISITED,REVIEW\r\n$/)
  assert.doesNotMatch(csv, /example\.org|The tide line|The wind shifts/)
})

test('Press chapters and six-column index import identically and compare only literal contents and counts', () => {
  const chapters = parseExpected(sample('chapters.csv'))
  const indexed = parseExpected(sample('index.csv'))
  assert.deepEqual(chapters, indexed)
  assert.equal(indexed.length, 60)
  const found = indexed.map(e => scan(1, e.url)).reverse()
  const result = compareCodes(indexed, found, 1)
  assert.ok(result.ok && !result.hasPages)
  assert.equal(result.entries[0].foundIndex, 59)
  assert.equal(result.entries[0].expectedPage, null)
  assert.equal(result.counts.match, 60)
  assert.match(reportCsv(result), /MATCH,1,,1,60,URL_COUNT,NOT_VISITED,CHECK_PRINT/)
  assert.deepEqual(parseExpected(a + '\r' + b), parseExpected('url\n' + a + '\n' + b))
  const duplicated = parseExpected(a + '\n' + a)
  assert.equal(compareCodes(duplicated, [scan(1, a)], 1).counts.missing, 1)
  assert.equal(compareCodes(duplicated, [scan(1, a), scan(2, a)], 2).ok, true)
})

test('quoted CSV, reordered columns, Unicode and tabs preserve literal URL spelling', () => {
  const literal = 'HTTPS://例子.测试:443/./书/🌞/e\u0301?i=1,2&x=%2f+#章节'
  const label = '编号, "one"'
  for (const headings of ['page,url,label', 'page,label,url', 'url,label,page', 'url,page,label', 'label,page,url', 'label,url,page']) {
    const names = headings.split(',') as Array<'page' | 'label' | 'url'>
    const record = { page: 500, url: literal, label }
    const text = csvTable([names, names.map(key => record[key])])
    assert.deepEqual(parseExpected(text), [{ ...record, row: 1 }])
  }
  const entries = parseExpected('\uFEFFURL\tPage\n' + literal + '\t1\n')
  assert.deepEqual(entries, [{ row: 1, url: literal, label: '', page: 1 }])
  assert.equal(parseExpected('"' + literal + '"')[0].url, literal)
  for (const text of [literal.normalize('NFC'), literal.replace('%2f', '%2F'), new URL(literal).href]) {
    const r = compareCodes(entries, [scan(1, text)], 1)
    assert.equal(r.ok, false)
    assert.deepEqual([r.counts.missing, r.counts.extra], [1, 1])
  }
  const exact = compareCodes(entries, [scan(1, literal)], 1)
  assert.ok(exact.ok)
  assert.ok(reportCsv(exact, true).includes('"' + literal + '"'))
})

test('same-page hits come first, then wrong-page links and out-of-range entries without double-use', () => {
  const expected = [chapter(1, a, 3), chapter(2, a, 1), chapter(3, a, 2), chapter(4, b, 2), chapter(5, other, 4)]
  const found = [scan(2, b), scan(2, a), scan(2, a), scan(1, other)]
  const result = compareCodes(expected, found, 2)
  assert.deepEqual(result.entries.map(e => [e.status, e.foundIndex]), [
    ['out_of_range', null], ['wrong_page', 2], ['match', 1], ['match', 0], ['out_of_range', 3],
  ])
  const missing = compareCodes(expected, [], 2)
  assert.equal(missing.counts.out_of_range, 2)
  assert.equal(missing.counts.missing, 3)
  assert.equal(missing.ok, false)
  const samePage = [chapter(1, a, 1), chapter(2, b, 1), chapter(3, a, 1)]
  assert.ok(compareCodes(samePage, [scan(1, b), scan(1, a), scan(1, a)], 1).ok)
})

test('unsafe scans never enter a report, even with URL inclusion enabled', () => {
  const secrets = ['WIFI:T:WPA;P:' + marker + ';;', '=cmd|' + marker, ' @' + marker, 'javascript:' + marker,
    'file:///' + marker, 'https://' + marker + '@host.com', a + '\n' + marker, a + '\u202e' + marker,
    a + '%0D' + marker, a + ' ' + marker, a + '%zz' + marker, a + marker.repeat(40), a + '\ud800', '']
  const found = [scan(1, a), scan(1, b), scan(1, b), ...secrets.map(s => scan(1, s))]
  const result = compareCodes([chapter(1, a, null)], found, 1)
  assert.equal(result.ok, false)
  assert.equal(result.counts.non_url, secrets.length)
  assert.equal(result.counts.extra, 1)
  assert.equal(result.counts.duplicate, 1)
  assert.ok(result.entries.slice(3).every(e => e.url === null && e.status === 'non_url'))
  assert.ok(!JSON.stringify(result).includes(marker))
  const redacted = reportCsv(result)
  assert.equal(redacted, reportCsv(result, false))
  assert.doesNotMatch(redacted, /https?:|example\.org|private-customer|WIFI:/)
  const optIn = reportCsv(result, true)
  assert.ok(optIn.includes(a) && optIn.includes(b))
  assert.doesNotMatch(optIn, /private-customer|javascript:|WIFI:|cmd|[\u202e\ud800]/u)
  assert.equal(optIn.match(/NON_URL,.*NOT_VISITED,REVIEW,\r\n/g)?.length, secrets.length)
  // Defend against accidental mutation by a caller before download.
  for (const bad of [...secrets, a + ';=HYPERLINK(' + marker + ')']) {
    result.entries[0].url = bad
    assert.ok(!reportCsv(result, true).includes(marker))
  }
  result.entries[0].row = ('=' + marker) as unknown as number
  fails('expected', () => reportCsv(result, true))
})

test('reject ambiguous tables, unsafe links, formulas and altered Press manifests', () => {
  const cases: Array<[CompareErrorCode, string]> = [
    ['empty', ''], ['empty', '\ufeffpage,url,label\n'], ['encoding', a + '\0'], ['encoding', a + '\ud800'],
    ['header', 'page,url,url\n1,' + a + ',' + b], ['header', 'url,label,extra\n' + a + ',Hello,x'],
    ['header', a + ',unknown'], ['columns', 'url\n' + a + ',tail'], ['columns', 'url,label\n' + a],
    ['csv', 'url\n"' + a], ['csv', 'url\n"' + a + '" tail'], ['csv', 'url,label\n' + a + ',"x\ny"'],
    ['url', 'url\n ' + a], ['url', 'url\n"' + a + ' "'], ['url', 'url\nhttps:///bad'],
    ['url', 'url\nhttps://user:' + marker + '@example.org'], ['url', 'url\nhttps://@example.org'],
    ['url', 'url\nftp://example.org'], ['url', 'url\nhttps://example.org/%2'], ['url', a + '\\tail'],
    ['label', 'url,label\n' + a + ',ctrl\u2066'], ['label', 'url,label\n' + a + ',' + '字'.repeat(97)],
    ['index', 'row,name,label,url,png,svg\n1,chapter-001,Name,' + a + ',../fake.png,SVG/chapter-001.svg'],
    ['index', 'row,name,label,url,png,svg\n2,chapter-001,Name,' + a + ',PNG/chapter-001.png,SVG/chapter-001.svg'],
  ]
  for (const [code, text] of cases) fails(code, () => parseExpected(text))
  for (const value of ['0', '01', '', '501', '1.0', '1e2', ' 5']) {
    fails('page', () => parseExpected('url,page\n' + a + ',1\n' + b + ',' + value), 2)
  }
  for (const prefix of ['=', '+', '-', '@', ' ＝', '\u2060－', '＋', '＠']) {
    fails('formula', () => parseExpected('label,url\n' + prefix + marker + ',' + a), 1)
  }
})

test('size, count and page boundaries hold for parsed and direct API input', () => {
  const max = a + 'a'.repeat(512 - a.length - 4) + '🌞'
  assert.equal(parseExpected(max)[0].url, max)
  fails('long', () => parseExpected(max + 'x'))
  assert.equal(parseExpected(max + '\n'.repeat(PRESS_LIMIT - 512)).length, 1)
  fails('size', () => parseExpected(max + '\n'.repeat(PRESS_LIMIT - 511)))
  const many = (a + '\n').repeat(100)
  const expected = parseExpected(many)
  assert.equal(expected.length, 100)
  fails('limit', () => parseExpected(many + a), 101)
  const found = Array.from({ length: 500 }, (_, i) => scan(i + 1, a))
  const result = compareCodes(expected, found, 500)
  assert.deepEqual([result.counts.match, result.counts.duplicate], [100, 400])
  fails('limit', () => compareCodes(expected, [...found, found[0]], 500))
  fails('empty', () => compareCodes([], [], 1))
  fails('expected', () => compareCodes([expected[0], expected[0]], [], 1))
  fails('page', () => compareCodes([expected[0], chapter(2, b, 1)], [], 1))
  fails('url', () => compareCodes([chapter(1, 'file:///private', null)], [], 1))
  fails('found', () => compareCodes(expected, [scan(2, a)], 1))
  for (const n of [0, -1, NaN, 1.5, 501, Infinity]) {
    fails('page_count', () => compareCodes(expected, [], n))
    fails('found', () => compareCodes(expected, [scan(n, a)], 500))
    fails('page', () => compareCodes([chapter(1, a, n)], [], 500))
  }
})

test('all 7,140 short two-page jobs reach the multiset optimum and account for each scan exactly once', () => {
  const kinds = [scan(1, a), scan(2, a), scan(1, b), scan(2, b)]
  const sequences: Found[][] = [[]]
  for (let size = 1; size <= 3; size++) {
    for (const previous of sequences.filter(s => s.length === size - 1)) {
      for (const k of kinds) sequences.push([...previous, k])
    }
  }
  let checks = 0
  for (const source of sequences.slice(1)) {
    const expected = source.map(({ text, page }, i) => chapter(i + 1, text, page))
    for (const found of sequences) {
      const result = compareCodes(expected, found, 2)
      const intersection = (url: string, page?: number) => {
        const is = (s: Found) => s.text === url && (!page || s.page === page)
        return Math.min(source.filter(is).length, found.filter(is).length)
      }
      const exact = kinds.reduce((n, k) => n + intersection(k.text, k.page), 0)
      const any = intersection(a) + intersection(b)
      const { counts, entries } = result
      assert.equal(counts.match, exact)
      assert.equal(counts.wrong_page, any - exact)
      assert.equal(counts.missing, expected.length - any)
      assert.equal(counts.duplicate + counts.extra, found.length - any)
      assert.equal(result.ok, exact === expected.length && exact === found.length)
      const indices = entries.flatMap(e => e.foundIndex === null ? [] : [e.foundIndex])
      assert.deepEqual(indices.sort(), found.map((_, i) => i))
      for (const e of entries) {
        if (e.foundIndex !== null) assert.equal(e.url, found[e.foundIndex].text)
        if (e.row !== null) assert.equal(e.url, expected[e.row - 1].url)
      }
      checks++
    }
  }
  assert.equal(checks, 7140)
})
