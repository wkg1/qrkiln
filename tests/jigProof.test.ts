import test from 'node:test'
import assert from 'node:assert/strict'
import { unzlibSync } from 'fflate'
import { BatchError } from '../src/batch'
import { defaultJig, layoutJig, type Jig } from '../src/jig'
import { jigProof } from '../src/jigProof'
import { defaults, makePlan } from '../src/plan'
import type { Plan } from '../src/types'

const model = makePlan({ payload: 'https://example.org/secret-key', label: '' }, { ...defaults, shape: 'tile' })
const small: Plan = { ...model, width: 19, height: 19, marks: [[[0, 0], [19, 0], [0, 19]]] }
const giant: Jig = {
  width: 2000, height: 2000, firstX: 10, firstY: 10,
  pitchX: 20, pitchY: 20, rows: 100, columns: 100, skip: 9900,
}

// Follow the page tree and the xref offsets, including binary streams that
// could themselves contain newline or "endstream" bytes.
function read(bytes: Uint8Array) {
  const pdf = Buffer.from(bytes).toString('latin1')
  assert.ok(pdf.startsWith('%PDF-1.7'))
  const xref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(pdf)![1])
  const table = pdf.slice(xref).split('\n')
  assert.equal(table[0], 'xref')
  const count = Number(table[1].split(' ')[1])
  const headers = ['']
  const streams = new Map<number, string>()
  for (let id = 1; id < count; id++) {
    const start = Number(table[id + 2].slice(0, 10))
    const end = id + 1 === count ? xref : Number(table[id + 3].slice(0, 10))
    const obj = pdf.slice(start, end)
    assert.ok(obj.startsWith(id + ' 0 obj\n'))
    const header = obj.split('\n')[1]
    headers.push(header)
    if (!header.includes('/FlateDecode')) continue
    const offset = start + obj.indexOf('\nstream\n') + 8
    const length = Number(/\/Length (\d+)/.exec(header)![1])
    assert.equal(pdf.slice(offset + length, end), '\nendstream\nendobj\n')
    streams.set(id, new TextDecoder().decode(unzlibSync(bytes.subarray(offset, offset + length))))
  }
  const tree = headers[2]
  assert.ok(tree.includes('/MediaBox [0 0 595.2756 841.8898]'))
  const kids = /\/Kids \[([^\]]+)\]/.exec(tree)![1]
  const pages = [...kids.matchAll(/(\d+) 0 R/g)].map(kid => {
    const header = headers[Number(kid[1])]
    assert.ok(header.includes('/Type /Page '))
    const page = streams.get(Number(/\/Contents (\d+) 0 R/.exec(header)![1]))!
    assert.ok(page.startsWith('q ') && page.endsWith('\nQ'))
    for (const [, id] of page.matchAll(/\/T(\d+) Do/g)) {
      assert.ok(tree.includes('/T' + id + ' ' + id + ' 0 R'))
      assert.ok(headers[Number(id)].includes('/Subtype /Form'))
    }
    const text = [...page.matchAll(/\/B ([\d.]+) Tf 1 0 0 -1 ([\d.]+) ([\d.]+) Tm \(([^()]*)\) Tj/g)]
      .map(([, size, x, y, value]) => ({ size: Number(size), x: Number(x), y: Number(y), value }))
    for (const t of text) {
      assert.ok(t.x > 11 && t.x < 196 && t.y >= 11 && t.y <= 283, 'print margins: ' + t.value)
      assert.ok(t.size >= 2.9, 'legibility: ' + t.value)
    }
    const cells = text.filter(t => t.y > 87 && t.y < 215)
    const items = cells.filter(t => /^#\d+$/.test(t.value))
    assert.equal(page.match(/ re S/g)?.length, items.length + 3)
    return { text, cells, items, labels: text.map(t => t.value), page }
  })
  assert.equal(Number(/\/Count (\d+)/.exec(tree)![1]), pages.length)
  const all = [...headers, ...streams.values()].join('\n')
  assert.doesNotMatch(all, /secret-key|example\.org|injected|NaN|Infinity|\/(Metadata|Image|JS|JavaScript|Info|Annots|URI|EmbeddedFile)\b/)
  return { pages, all }
}

test('20 items on a 3 by 3 fixture preserve the first two slots on the final A4 sheet', () => {
  const loads = layoutJig(Array(20).fill(model))
  const bytes = jigProof(defaultJig, loads, 'en')
  assert.deepEqual(jigProof(defaultJig, loads, 'en'), bytes)
  const { pages } = read(bytes)
  assert.deepEqual(pages.map(p => p.items.length), [9, 9, 2])
  assert.deepEqual(pages.flatMap(p => p.items.map(t => t.value)), Array.from({ length: 20 }, (_, i) => '#' + (i + 1)))
  const coordinates = (i: number) => pages[i].items.slice(0, 2).map(t => [Math.round(t.x + t.size * 0.278 * t.value.length), t.y])
  assert.deepEqual(coordinates(0), coordinates(2))
  pages.forEach(({ labels, cells }, i) => {
    assert.ok(labels.includes('load-00' + (i + 1) + '.svg'))
    assert.ok(labels.includes(i + 1 + ' / 3'))
    assert.equal(labels[labels.indexOf('TOTAL') + 1], '20')
    assert.equal(labels[labels.indexOf('THIS LOAD') + 1], i === 2 ? '2' : '9')
    assert.equal(cells.filter(t => t.value === 'EMPTY').length, i === 2 ? 7 : 0)
    assert.ok(labels.includes('NOT TO SCALE'))
    assert.ok(labels.some(s => s.includes('Origin at top left')))
    assert.ok(labels.some(s => s.includes('after import')))
    for (const v of ['180 x 180', '3 x 3', '30 / 30', '60 / 60']) assert.ok(labels.includes(v))
    const { x, y, width, height } = loads[i].ink
    const p = labels.indexOf('Left X')
    assert.deepEqual(labels.slice(p, p + 8), ['Left X', String(x), 'Top Y', String(y), 'Width', String(width), 'Height', String(height)])
  })
})

test('skipped slots stay empty only on the first load, and extraneous order fields cannot enter the PDF', () => {
  const jig = { ...defaultJig, skip: 7 }
  const loads = layoutJig(Array(4).fill(model), jig)
  const extended = loads.map(page => ({
    ...page, label: 'injected) Tj ET /URI', slots: page.slots.map(s => ({ ...s, payload: 'secret-key' })),
  }))
  const bytes = jigProof(jig, extended, 'en')
  assert.deepEqual(bytes, jigProof(jig, loads, 'en'))
  const { pages } = read(bytes)
  const slotValues = pages.map(p => p.cells.filter(t => /^(S\d+|#\d+|EMPTY)$/.test(t.value)).map(t => t.value))
  assert.deepEqual(slotValues[0].slice(-6), ['S7', 'EMPTY', 'S8', '#1', 'S9', '#2'])
  assert.deepEqual(slotValues[1].slice(0, 6), ['S1', '#3', 'S2', '#4', 'S3', 'EMPTY'])
  assert.ok(pages[0].items[0].y > pages[1].items[0].y)
})

test('a dense 10 by 10 grid and a 10,000-slot list are readable and never expand to extra pages', () => {
  const ten = { ...giant, rows: 10, columns: 10, skip: 0 }
  const jobs = Array(100).fill(small)
  const [grid] = read(jigProof(ten, layoutJig(jobs, ten), 'en')).pages
  assert.equal(grid.items.length, 100)
  assert.equal(grid.cells.filter(t => /^S\d+$/.test(t.value)).length, 100)
  const { pages } = read(jigProof(giant, layoutJig(jobs, giant), 'en'))
  assert.equal(pages.length, 1)
  const { cells, labels, items } = pages[0]
  assert.equal(items.length, 100)
  assert.ok(labels.includes('All unlisted slots are empty.'))
  assert.equal(labels[labels.indexOf('EMPTY') + 1], '9900')
  for (const [i, item] of items.entries()) {
    const start = cells.indexOf(item)
    assert.deepEqual(cells.slice(start, start + 4).map(t => t.value), ['#' + (i + 1), String(9901 + i), '100', String(i + 1)])
  }
  const sparse = { ...giant, skip: 9999 }
  const [last] = read(jigProof(sparse, layoutJig([small], sparse), 'en')).pages
  assert.deepEqual(last.cells.slice(0, 4).map(t => t.value), ['#1', '10000', '100', '100'])
  assert.equal(last.labels[last.labels.indexOf('EMPTY') + 1], '9999')
})

test('a hundred one-part loads keep full numeric precision and share the fixed Chinese labels', async () => {
  const jig = {
    ...defaultJig, rows: 1, columns: 1, width: 1999.999, height: 1999.998,
    firstX: 1967.987, firstY: 1967.986, pitchX: 1999.999, pitchY: 1999.998,
  }
  const loads = layoutJig(Array(100).fill(model), jig)
  if (typeof document === 'undefined') {
    assert.deepEqual(jigProof(jig, loads.slice(0, 1), 'zh'), jigProof(jig, loads.slice(0, 1), 'en'))
  }
  await import('../tools/canvas')
  const bytes = jigProof(jig, loads, 'zh')
  assert.ok(bytes.length < 550_000)
  const { pages, all } = read(bytes)
  assert.equal(pages.length, 100)
  const nForms = all.match(/\/Subtype \/Form/g)?.length ?? 0
  if (all.includes('/Lang (zh-CN)')) assert.ok(nForms > 0 && nForms < 50)
  else assert.ok(all.includes('/Lang (en)'))
  for (const [i, page] of pages.entries()) {
    assert.equal(page.items.length, 1)
    assert.equal(page.items[0].value, '#' + (i + 1))
    assert.ok(page.labels.includes('1967.987 / 1967.986'))
    assert.ok(page.labels.includes('1999.999 / 1999.998'))
    assert.ok(page.labels.includes('1999.999 x 1999.998'))
    assert.ok(page.labels.includes('load-' + String(i + 1).padStart(3, '0') + '.svg'))
  }
})

test('reject empty, oversized, duplicate or non-finite checklists instead of printing ambiguous positions', () => {
  const [page] = layoutJig([model, model])
  const [a, b] = page.slots
  assert.throws(() => jigProof(defaultJig, [], 'en'), BatchError)
  assert.throws(() => jigProof(defaultJig, Array(51).fill(page), 'en'), BatchError)
  assert.throws(() => jigProof(defaultJig, [page, page], 'en'), RangeError)
  for (const bad of [{ ...b, index: 0 }, { ...b, row: 2 }, { ...b, slot: 1 }, { ...b, index: NaN }]) {
    assert.throws(() => jigProof(defaultJig, [{ ...page, slots: [a, bad] }], 'en'), RangeError)
  }
  assert.throws(() => jigProof(defaultJig, [{ ...page, ink: { ...page.ink, width: NaN } }], 'en'), RangeError)
})
