import assert from 'node:assert/strict'
import test from 'node:test'
import { BatchError, layout, parseList, series } from '../src/batch.ts'

function fails(fn: () => unknown, code: BatchError['code'], row = 0) {
  assert.throws(fn, (err: unknown) => {
    assert.ok(err instanceof BatchError)
    assert.equal(err.name, 'BatchError')
    assert.equal(err.code, code)
    assert.equal(err.message, code)
    assert.equal(err.row, row)
    return true
  })
}

test('plain lists retain duplicates and order, ignore blank lines and a BOM', () => {
  assert.deepEqual(parseList('\uFEFF\n\t  \r\n  A100   \rA100\n\u3000\u00a0\n 中文 文字  🛠 \n\n'), [
    { payload: 'A100', label: '' },
    { payload: 'A100', label: '' },
    { payload: '中文 文字  🛠', label: '' },
  ])
  assert.deepEqual(parseList('URL\nhttps://example.test/p?q=a%20b#ok'), [
    { payload: 'https://example.test/p?q=a%20b#ok', label: '' },
  ])
})

test('CSV preserves escaped quotes, delimiters, line endings and quoted whitespace', () => {
  const input = '\uFEFF"lAbEL", "URL"\r\n' +
    '"Room, ""East""", "  Alice\r\nBob\n"\r\n' +
    '\r\n, "https://example.test/a,b?q=🪴"\r\n'
  assert.deepEqual(parseList(input), [
    { payload: '  Alice\r\nBob\n', label: 'Room, "East"' },
    { payload: 'https://example.test/a,b?q=🪴', label: '' },
  ])
  assert.deepEqual(parseList('"a\tb",room\n12345,'), [
    { payload: 'a\tb', label: 'room' }, { payload: '12345', label: '' },
  ])
  assert.deepEqual(parseList('"a,b"\n"x""y"'), [
    { payload: 'a,b', label: '' }, { payload: 'x"y', label: '' },
  ])
})

test('spreadsheets support Chinese headings, a blank first label, and literal commas in TSV', () => {
  assert.deepEqual(parseList('\n编号\t二维码内容\r\n\thttps://a/b,c\r\n01\t"item\t2"'), [
    { payload: 'https://a/b,c', label: '' }, { payload: 'item\t2', label: '01' },
  ])
  assert.deepEqual(parseList('https://a/x,y\tRoom, West\nhttps://b/y\t'), [
    { payload: 'https://a/x,y', label: 'Room, West' }, { payload: 'https://b/y', label: '' },
  ])
  for (const header of ['payload,label', '链接,名称', 'QR Data,Display_Name', 'Data,Title']) {
    assert.deepEqual(parseList(header + '\na, b'), [{ payload: 'a', label: 'b' }])
  }
  assert.deepEqual(parseList('https://test,Name'), [{ payload: 'https://test', label: 'Name' }])
})

test('CSV and TSV round-trip every escaped data cell, including trailing separators', () => {
  const examples = ['a,"b"', '\r\n\n', '“房间”', 'A\tB', ' , ', ' "" ', '=SUM(1,2)', '🟩', '']
  const rows = examples.flatMap((a, i) =>
    examples.map(b => ({ payload: i + a + b, label: b })))
  const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"'
  for (const sep of [',', '\t']) {
    const raw = ['標籤' + sep + '二維碼內容', ...rows.map(({ payload, label }) =>
      quote(label) + sep + quote(payload))].join('\r\n')
    assert.deepEqual(parseList(raw), rows)
  }
})

test('errors point to the physical start row and never echo sensitive data', () => {
  fails(() => parseList(''), 'empty')
  fails(() => parseList('\uFEFF\r   \t\n\r'), 'empty')
  fails(() => parseList('url,label\r\n'), 'empty')
  fails(() => parseList('\nName,Label\na,b'), 'header', 2)
  fails(() => parseList('URL,content\na,b'), 'header', 1)
  fails(() => parseList('Label,unknown\na,b'), 'header', 1)
  fails(() => parseList('unknown,链接\na,b'), 'header', 1)
  fails(() => parseList('\n,room'), 'missingPayload', 2)
  fails(() => parseList('名称\t链接\n1\t"   "'), 'missingPayload', 2)
  fails(() => parseList('\tA\nB\tC'), 'missingPayload', 1)
  fails(() => parseList('https://test,A,B'), 'columns', 1)
  fails(() => parseList('x\nB,y'), 'columns', 2)
  fails(() => parseList('label,url\r\n"One\nTwo",ok\r\nbroken'), 'columns', 4)
  fails(() => parseList('url,label\nabc\twrong'), 'columns', 2)
  fails(() => parseList('x,"secret" tail'), 'csv', 1)
  fails(() => parseList('"secret"x,label'), 'csv', 1)
  fails(() => parseList('secret"value,label'), 'csv', 1)
  fails(() => parseList('\r\n\r\n"secret\r\nnext'), 'csv', 3)
})

test('batch limit counts data rows only, with no silent truncation', () => {
  const full = '链接,名称\n\n' + Array.from({ length: 100 }, (_, i) => i + ',test').join('\n')
  assert.equal(parseList(full).length, 100)
  fails(() => parseList(full + '\n\n101,excess'), 'tooMany', 104)
})

test('numbering pads to a minimum width and substitutes all literal tokens', () => {
  assert.deepEqual(series('/{n}?id={n}', 'ID-{n}', 99, 2, 2), [
    { payload: '/99?id=99', label: 'ID-99' },
    { payload: '/100?id=100', label: 'ID-100' },
  ])
  assert.deepEqual(series('ID:{n}', '', 0, 1, 4), [{ payload: 'ID:0000', label: '' }])
  assert.deepEqual(series('{n}', 'same', 0, 1, 0), [{ payload: '0', label: 'same' }])
  assert.equal(series('{n}', '', Number.MAX_SAFE_INTEGER, 1, 16)[0].payload, '9007199254740991')
  assert.equal(series('{n}', '', 1, 100, 2).length, 100)
  fails(() => series('constant', '{n}', 1, 2, 2), 'placeholder')
  fails(() => series('{n}', '', 1, 101, 1), 'tooMany')
  for (const [start, count, pad] of [
    [NaN, 1, 0], [-1, 1, 0], [1.1, 1, 0], [Number.MAX_SAFE_INTEGER, 2, 0],
    [1, 0, 1], [1, 1.2, 2], [1, 1, Infinity], [1, 1, -1], [1, 1, 17],
  ]) fails(() => series('{n}', '', start, count, pad), 'numbers')
})

function size(width: number, height: number) { return { width, height } }

test('lower-left origins, row-major equal-sized sheets, exact margins and page breaks', () => {
  assert.deepEqual(layout([], 100, 100, 0, 0), [])
  const items = Array.from({ length: 5 }, () => size(40, 30))
  assert.deepEqual(layout(items, 95, 75, 5, 5), [
    [
      { index: 0, x: 5, y: 5 }, { index: 1, x: 50, y: 5 },
      { index: 2, x: 5, y: 40 }, { index: 3, x: 50, y: 40 },
    ],
    [{ index: 4, x: 5, y: 5 }],
  ])
  assert.deepEqual(layout([size(30, 30)], 40, 40, 9, 5), [[{ index: 0, x: 5, y: 5 }]])
  assert.equal(layout(Array(9).fill(size(0.1, 0.1)), 0.3, 0.3, 0, 0).length, 1)
  assert.equal(layout(Array(2).fill(size(1, 1)), 100, 100, 1e100, 0).length, 2)
  fails(() => layout([size(200, 50)], 100, 100, 1e100, 0), 'tooLarge', 1)
})

test('mixed-size cutouts fill cavities, without rotating parts or altering input', () => {
  const items = [size(20, 30), size(50, 70), size(30, 30), size(50, 100)]
  const copy = structuredClone(items)
  const sheets = layout(items, 100, 100, 0, 0)
  assert.equal(sheets.length, 1)
  assert.deepEqual(items, copy)
  assert.deepEqual(layout(items, 100, 100, 0, 0), sheets)
  fails(() => layout([size(5, 5), size(60, 20)], 50, 100, 0, 0), 'tooLarge', 2)
  fails(() => layout([size(51, 30)], 60, 100, 0, 5), 'tooLarge', 1)
  fails(() => layout([size(NaN, 2)], 60, 100, 0, 5), 'tooLarge', 1)
  fails(() => layout([size(2, 0)], 60, 100, 0, 5), 'tooLarge', 1)
  for (const [w, h, gap, margin] of [
    [0, 3, 0, 0], [10, 100, -1, 0], [5, 8, 2, -1], [10, 8, 0, 4], [NaN, 90, 0, 0],
  ]) fails(() => layout([], w, h, gap, margin), 'bed')
})

test('seeded mixed batches place each item exactly once, on the bed with full gaps', () => {
  let seed = 42
  const next = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
  const eps = 1e-8
  for (let trial = 0; trial < 25; trial++) {
    const margin = next() * 10
    const gap = trial % 3 ? next() * 6 : 0
    const items = Array.from({ length: 100 }, () => size(5 + next() * 50, 7 + next() * 30))
    const sheets = layout(items, 180, 200, gap, margin)
    assert.deepEqual(sheets.flat().map(p => p.index).sort((a, b) => a - b), items.map((_, i) => i))
    for (const sheet of sheets) {
      assert.ok(sheet.length > 0)
      for (const [i, p] of sheet.entries()) {
        const a = items[p.index]
        assert.ok(p.x >= margin - eps && p.y >= margin - eps)
        assert.ok(p.x + a.width <= 180 - margin + eps && p.y + a.height <= 200 - margin + eps)
        for (const q of sheet.slice(0, i)) {
          const b = items[q.index]
          assert.ok(p.x + a.width + gap <= q.x + eps || q.x + b.width + gap <= p.x + eps ||
            p.y + a.height + gap <= q.y + eps || q.y + b.height + gap <= p.y + eps)
        }
      }
    }
  }
})
