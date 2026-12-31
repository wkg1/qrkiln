import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { inflateSync } from 'node:zlib'
import { parseTallyList, tally } from '../src/tallyCore'
import { tallyCsv, tallySheet } from '../src/tallyReport'
import { scanTallyPdf } from '../tools/tallyNode'

const load = (file: string) => readFileSync(new URL('../examples/stock/' + file, import.meta.url))
const sku = ['000126', '000214', '000305', '000418', '000523', '000648']
const parts = ['Flat washer', 'Hex nut', 'Socket cap', 'Wing nut', 'Split ring', 'Star lock']
const qty = [24, 18, 16, 20, 12, 10]
const order = parseTallyList(load('order.csv').toString())
const pdfs = ['sheet-a.pdf', 'sheet-b.pdf', 'fixed-b.pdf'].map(load)
const ranges = [
  [12, 21, 29, 39, 45, 50],
  [6, 11, 19, 30, 42, 50],
  [6, 11, 20, 30, 42, 50],
]
const design = ranges.map((stops, i) => Array.from({ length: 50 }, (_, j) => {
  const group = stops.findIndex(last => last > j)
  return i === 0 ? group : [4, 5, 1, 3, 0, 2][group]
}))

test('Rivetmere artwork includes the literal order, part, SKU and sheet position', () => {
  assert.equal(load('order.csv').toString('hex', 0, 3), 'efbbbf')
  assert.deepEqual(order, sku.map((code, i) => ({ code, qty: qty[i], row: i + 1 })))
  for (const [i, pdf] of pdfs.entries()) {
    // All text is in the one Flate stream. Match the visible text separately
    // from the machine-read values to catch substitutions in just one layer.
    const stream = inflateSync(pdf.subarray(pdf.indexOf('stream\n') + 7, pdf.indexOf('\nendstream'))).toString()
    const words = [...stream.matchAll(/\(([^()]+)\) Tj/g)].map(m => m[1])
    const labels = design[i].flatMap((id, j) => [
      parts[id], 'M6', 'SKU', sku[id], (i ? 'B-' : 'A-') + String(j + 1).padStart(2, '0'),
    ])
    assert.deepEqual(words.slice(-labels.length), labels)
  }
  const preview = load('stock.png')
  assert.deepEqual([preview.readUInt32BE(16), preview.readUInt32BE(20)], [1200, 630])
})

test('100 reads still reveal a one-unit shortage and excess at both Tally resolutions', async () => {
  for (const quality of ['normal', 'fine'] as const) {
    const scans = []
    for (const [i, pdf] of pdfs.entries()) {
      const scan = await scanTallyPdf(pdf, 'Code128', quality)
      assert.equal(scan.pages, 1)
      assert.deepEqual(scan.limited, [])
      assert.ok(Math.abs(scan.sizes[0].width - 210) < 0.01 && Math.abs(scan.sizes[0].height - 297) < 0.01)
      assert.deepEqual(scan.hits.map(h => h.text), design[i].map(id => sku[id]))
      scans.push({ scan })
    }
    for (const name of ['first', 'fixed']) {
      const fixed = name === 'fixed'
      const result = tally([scans[0], scans[fixed ? 2 : 1]], order)
      const issues = result.groups.filter(g => g.status !== 'match').map(g => [g.row, g.status, g.actual])
      assert.deepEqual(issues, fixed ? [] : [[2, 'short', 17], [4, 'over', 21]])
      assert.deepEqual([result.complete, result.ok, result.reads, result.expected, result.missing, result.excess],
        [true, fixed, 100, 100, fixed ? 0 : 1, fixed ? 0 : 1])
      assert.ok(result.groups[fixed ? 1 : 3].locations.some(p => p.file === 2 && p.page === 1 && p.hit === 20))
      if (quality !== 'normal') continue
      const csv = load(name + '.csv').toString()
      assert.equal(tallyCsv(result, 'Code128', quality), csv)
      assert.equal(csv.match(/^LOCATION,/gm)?.length, 100)
      for (const lang of ['en', 'zh'] as const) {
        const html = load(name + (lang === 'en' ? '.en.html' : '.zh-CN.html')).toString().replaceAll('\r\n', '\n')
        assert.equal(tallySheet(result, 'Code128', quality, lang), html)
        assert.doesNotMatch(csv + html, /https?:|Rivetmere|\.pdf\b|order\.csv|<script/i)
        for (const value of [...parts, ...sku]) assert.ok(!(csv + html).includes(value))
      }
    }
  }
})
