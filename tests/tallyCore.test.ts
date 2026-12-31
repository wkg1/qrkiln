import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { decodeTallyList, parseTallyList, tally, validTallyCode } from '../src/tallyCore'
import { TALLY_LIMITS as limits, TallyFailure } from '../src/tallyTypes'
import type { TallyError, TallyExpected, TallyFile, TallyScan } from '../src/tallyTypes'

const encode = (text: string) => new TextEncoder().encode(text)
const fails = (code: TallyError, row = 0, previous = 0) => (err: unknown) => {
  assert.ok(err instanceof TallyFailure)
  assert.deepEqual([err.message, err.code, err.row, err.previous], [code, code, row, previous])
  return true
}
const failed: TallyFile = { scan: null, error: 'PRIVATE-BATCH.pdf' }

function file(texts: string[], pages = 1, limited: number[] = []): { scan: TallyScan } {
  return {
    scan: {
      pages, limited, sizes: Array.from({ length: pages }, () => ({ width: 200, height: 170 })),
      hits: texts.map((text, i) => ({
        text, page: i % pages + 1, box: { left: .2, top: .2, width: .5, height: .3 },
      })),
    },
  }
}

test('strict UTF-8 and CSV preserve literal spelling, quotes, zeros, formula prefixes and data row order', () => {
  const source = '"Quantity","BarCode"\r\n"3","000071"\r\n2,"A,""B"""\r\n1,=1+1\r\n1,甲 乙\r\n'
  assert.equal(decodeTallyList(encode('\ufeff' + source)), source)
  const list = parseTallyList('\ufeff' + source)
  assert.deepEqual(list, [
    { code: '000071', qty: 3, row: 1 }, { code: 'A,"B"', qty: 2, row: 2 },
    { code: '=1+1', qty: 1, row: 3 }, { code: '甲 乙', qty: 1, row: 4 },
  ])
  assert.deepEqual(parseTallyList('条码\t数量\n"X,7"\t8\n'), [{ code: 'X,7', qty: 8, row: 1 }])
  assert.deepEqual(parseTallyList('编码\r019\r+1\r-1\r@a\r').map(row => row.qty), [1, 1, 1, 1])
  const literals = ['e\u0301', 'é', '42', '042', 'https://site.invalid/a', 'HTTPS://site.invalid/a', '__proto__']
  assert.deepEqual(parseTallyList('Code\n' + literals.join('\n')).map(r => r.code), literals)
  assert.ok(tally([file([...literals].reverse())], parseTallyList('code\n' + literals.join('\n'))).ok)
})

test('the full two MiB limit allows real 512-byte codes, including escaped quotes', () => {
  const quoted = 'code\n"' + '""'.repeat(512) + '"'
  assert.equal(parseTallyList(quoted)[0].code, '"'.repeat(512))
  assert.throws(() => parseTallyList(quoted + '""'), fails('code', 1))
  assert.throws(() => parseTallyList('code\n' + '"'.repeat(limits.manifestBytes - 6)), fails('code', 1))
  const lines = Array.from({ length: 4088 }, (_, i) => String(i).padStart(512, '0'))
  const bytes = encode('code\n' + lines.join('\n') + '\nok\n')
  assert.equal(bytes.byteLength, limits.manifestBytes)
  assert.equal(parseTallyList(decodeTallyList(bytes)).length, 4089)
})

test('invalid encodings, invisible characters and overlong codes never become equivalent reads', () => {
  for (const bytes of [
    new Uint8Array([0xc3, 0x28]), new Uint8Array([0xc0, 0x80]), new Uint8Array([0xff, 0xfe, 0x00]),
    encode('\ufeff\ufeffcode'), encode('code\nA\0B'), encode('code\n\ufffd'),
  ]) assert.throws(() => decodeTallyList(bytes), fails('encoding'))
  assert.throws(() => parseTallyList('code\n\ud800'), fails('encoding'))
  assert.throws(() => decodeTallyList(new Uint8Array(limits.manifestBytes + 1)), fails('size'))
  assert.throws(() => parseTallyList('界'.repeat(Math.ceil(limits.manifestBytes / 3))), fails('size'))
  assert.equal(validTallyCode('🙂'.repeat(128)), true)
  assert.equal(validTallyCode('X'.repeat(512)), true)
  for (const bad of [' A', 'A ', 'A\u00a0', '\ufeffA', 'A\tB', 'A\u200bB', 'A\u2066B', 'A\u202eB',
    'A\u00adB', 'A\u2028B', 'A\u0085B', 'X'.repeat(513), '🙂'.repeat(129)]) {
    assert.equal(validTallyCode(bad), false)
    assert.throws(() => parseTallyList('code\n"' + bad + '"'), fails('code', 1))
  }
  for (const bad of ['\r', '\n', '\0', '', '\ufffd', '\ud800']) assert.equal(validTallyCode(bad), false)
  const result = tally([file(['', '', ' A', 'A\u200b', '\ud800', '🙂'.repeat(129)])], parseTallyList('code\nA'))
  assert.equal(result.unsupported, 6)
  assert.deepEqual(result.groups.slice(1).map(g => g.actual), [1, 1, 1, 1, 1, 1])
  assert.deepEqual([result.missing, result.excess, result.ok], [1, 0, false])
})

test('manifests require an unambiguous header and positive integer quantities, with safe diagnostics', () => {
  for (const [text, code, row] of [
    ['', 'empty', 0], ['code,qty\r\n', 'empty', 0], ['foo\nABC', 'header', 0],
    ['code,code\nA,A', 'header', 0], ['qty\n2', 'header', 0], ['code,price\nA,3', 'header', 0],
    ['code\n\nA', 'code', 1], ['code\nA\n\n', 'code', 2], ['code\n""', 'code', 1],
    ['code\nA\nB,C', 'columns', 2], ['code,qty\nA', 'columns', 1], ['code,qty\nA,2,3', 'columns', 1],
    ['code\n"x"tail', 'csv', 1], ['code\n"line\nbreak"', 'csv', 1], ['code\na"b', 'csv', 1],
    ['code\n"unterminated', 'csv', 1], ['code\n"A" ', 'csv', 1], ['code\n"abc""', 'csv', 1],
    ['code,qty\nA,99999', 'limit', 1], ['code,qty\nA,10000\nB,1', 'limit', 2],
  ] as const) assert.throws(() => parseTallyList(text), fails(code, row))
  for (const qty of ['', '-1', '0', '01', '3.0', ' 1', '1 ', '2e3', '+3', '２', 'NaN', '=1']) {
    assert.throws(() => parseTallyList('qty,code\n1,first\n' + qty + ',PRIVATE'), fails('quantity', 2))
  }
  assert.throws(() => parseTallyList('code\nx\nPRIVATE\ny\n"PRIVATE"'), fails('duplicate', 4, 2))
})

test('equal totals can hide substitutions, split deliveries, extras and invalid reads', () => {
  const expected = parseTallyList('code,qty\nA,3\nB,1\nC,2\nD,2')
  const files = [file(['B', 'UNLISTED', 'A', 'D'], 2), file(['B', '', 'UNLISTED', 'D'])]
  const original = structuredClone(files)
  const r = tally(files, expected)
  assert.deepEqual([r.complete, r.ok, r.reads, r.expected, r.missing, r.excess, r.unsupported],
    [true, false, 8, 8, 4, 3, 1])
  assert.deepEqual(r.groups.map(g => [g.id, g.row, g.status, g.expected, g.actual]), [
    [1, 1, 'short', 3, 1], [2, 2, 'over', 1, 2], [3, 3, 'missing', 2, 0],
    [4, 4, 'match', 2, 2], [5, null, 'unexpected', 0, 2], [6, null, 'unsupported', null, 1],
  ])
  assert.deepEqual(r.groups[3].locations, [{ file: 1, page: 2, hit: 4 }, { file: 2, page: 1, hit: 4 }])
  assert.deepEqual(r.groups[4].locations, [{ file: 1, page: 2, hit: 2 }, { file: 2, page: 1, hit: 3 }])
  assert.deepEqual(r.counts, { match: 1, short: 1, over: 1, missing: 1, unexpected: 1, unsupported: 1, unique: 0, repeat: 0 })
  assert.deepEqual(files, original)
  assert.equal(tally([file(['A', 'A', 'B']), file(['A', 'C', 'C', 'D', 'D'])], expected).ok, true)
})

test('a failed PDF keeps its file number and prevents approval even if all listed units were found', () => {
  const pieces = [file(['PRIVATE-1']), failed, file(['PRIVATE-2'])]
  const list = parseTallyList('code\nPRIVATE-2\nPRIVATE-1')
  const r = tally(pieces, list)
  assert.deepEqual([r.complete, r.ok, r.reads, r.pages, r.missing, r.counts.match], [false, false, 2, 2, 0, 2])
  assert.deepEqual(r.files[1], { file: 2, failed: true, pages: 0, reads: 0, limited: [], empty: [] })
  assert.deepEqual(r.groups[0].locations, [{ file: 3, page: 1, hit: 1 }])
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE|error|text|filename/i)
  const none = tally([failed], list)
  assert.deepEqual([none.complete, none.ok, none.missing, none.reads], [false, false, 2, 0])
  const empty = tally([file([], 2, [2, 1])], null)
  assert.deepEqual([empty.complete, empty.ok, empty.groups.length], [true, false, 0])
  assert.deepEqual(empty.files[0], { file: 1, failed: false, pages: 2, reads: 0, limited: [1, 2], empty: [1, 2] })
  assert.equal(tally([file(['1'], 2)], null).ok, false)
  assert.equal(tally([file(['1'], 1, [1])], parseTallyList('code\n1')).ok, false)
})

test('unique mode counts occurrences after the first across files and never claims missing units', () => {
  const r = tally([file(['A', 'A', '', 'X']), file(['X', 'A', 'Y', '', 'X'], 2)], null)
  assert.deepEqual([r.mode, r.complete, r.ok, r.expected, r.missing, r.reads, r.excess, r.unsupported],
    ['unique', true, false, null, null, 9, 4, 2])
  assert.deepEqual(r.groups.map(g => [g.status, g.actual, g.row, g.expected]), [
    ['repeat', 3, null, null], ['unsupported', 1, null, null], ['repeat', 3, null, null],
    ['unique', 1, null, null], ['unsupported', 1, null, null],
  ])
  assert.deepEqual(r.groups[0].locations, [
    { file: 1, page: 1, hit: 1 }, { file: 1, page: 1, hit: 2 }, { file: 2, page: 2, hit: 2 },
  ])
  assert.equal(tally([file(['A', 'B']), file(['A1'])], null).ok, true)
  assert.equal(tally([file(['', ''])], null).counts.repeat, 0)
})

test('file, page, read and manifest limits include the exact boundary', () => {
  assert.equal(tally(Array.from({ length: 50 }, (_, i) => file([String(i)])), null).ok, true)
  assert.throws(() => tally([], null), fails('files'))
  assert.throws(() => tally(Array(51).fill(failed), null), fails('files'))
  assert.throws(() => tally([file([], 501)], null), fails('pages'))
  const pages = Array.from({ length: 4 }, () => file([], 500))
  assert.equal(tally(pages, null).pages, 2000)
  assert.throws(() => tally([...pages, file([])], null), fails('pages'))
  const units = Array.from({ length: 10000 }, (_, i) => String(i).padStart(5, '0'))
  const list = parseTallyList('code\n' + units.join('\n'))
  const files = Array.from({ length: 5 }, (_, i) => file(units.slice(i * 2000, (i + 1) * 2000), 4))
  const r = tally(files, list)
  assert.deepEqual([r.ok, r.groups.length, r.counts.match], [true, 10000, 10000])
  assert.deepEqual(r.groups[9999].locations, [{ file: 5, page: 4, hit: 2000 }])
  assert.throws(() => tally([...files, file(['EXTRA'])], null), fails('reads'))
  assert.throws(() => tally([file(units.slice(0, 2001), 5)], null), fails('reads'))
  assert.throws(() => tally([file(units.slice(0, 501))], null), fails('reads'))
  assert.throws(() => parseTallyList('code\n' + units.join('\n') + '\nEXTRA'), fails('limit', 10001))
  assert.equal(parseTallyList('code,qty\nA,10000')[0].qty, 10000)
})

test('in-memory callers cannot bypass strict types, box geometry or manifest validation', () => {
  const files = [file(['A'])]
  const entry = { row: 1, code: 'A', qty: 1 }
  assert.throws(() => tally(files, []), fails('empty'))
  assert.throws(() => tally(files, [null as unknown as TallyExpected]), fails('input', 1))
  assert.throws(() => tally(files, [{ ...entry, row: 2 }]), fails('input', 1))
  assert.throws(() => tally(files, [{ ...entry, code: ' A' }]), fails('code', 1))
  assert.throws(() => tally(files, [{ ...entry, qty: .5 }]), fails('quantity', 1))
  assert.throws(() => tally(files, [entry, { ...entry, row: 2 }]), fails('duplicate', 2, 1))
  assert.throws(() => tally([{ scan: null } as unknown as TallyFile], null), fails('input'))
  const corruptions: ((s: TallyScan) => void)[] = [
    s => { s.limited = [0] }, s => { s.limited = [1, 1] }, s => { s.limited = [1.5] },
    s => { s.sizes.pop() }, s => { s.sizes[0].width = 0 }, s => { s.sizes[0].height = Infinity },
    s => { s.hits[0].page = 2 }, s => { s.hits[0].text = 1 as unknown as string },
    s => { s.hits[0].box.left = -.1 }, s => { s.hits[0].box.top = NaN },
    s => { s.hits[0].box.width = 0 }, s => { s.hits[0].box.height = .81 },
    s => { delete s.hits[0] },
  ]
  for (const change of corruptions) {
    const pdf = file(['A'])
    change(pdf.scan)
    assert.throws(() => tally([pdf], null), fails('input'))
  }
})

test('small batches exhaustively conserve units and map each read to exactly one group', () => {
  const alphabet = ['A', 'B', 'other', '']
  const manifest = parseTallyList('code,qty\nB,1\nA,2')
  for (let i = 0; i < 4 ** 4; i++) {
    const values = Array.from({ length: 4 }, (_, pos) => alphabet[(i >> (2 * pos)) & 3])
    const files = [file(values.slice(0, 2)), file(values.slice(2))]
    const n = (code: string) => values.filter(value => value === code).length
    for (const expected of [manifest, null]) {
      const r = tally(files, expected)
      assert.equal(r.unsupported, n(''))
      assert.equal(r.missing, expected ? Math.max(0, 1 - n('B')) + Math.max(0, 2 - n('A')) : null)
      const excess = expected
        ? Math.max(0, n('B') - 1) + Math.max(0, n('A') - 2) + n('other')
        : 4 - n('') - new Set(values.filter(Boolean)).size
      assert.equal(r.excess, excess)
      const hits = r.groups.flatMap(g => g.locations.map(p => 2 * (p.file - 1) + p.hit))
      assert.deepEqual(hits.sort(), [1, 2, 3, 4])
    }
  }
})
