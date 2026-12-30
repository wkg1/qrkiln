import test from 'node:test'
import assert from 'node:assert/strict'
import { unzlibSync } from 'fflate'
import { BatchError } from '../src/batch'
import { defaults, makePlan } from '../src/plan'
import { printSheet } from '../src/pdf'

// Read the cross-reference table instead of searching compressed binary
// data for delimiters. A reader should never need to repair the file.
function read(bytes: Uint8Array) {
  const raw = Buffer.from(bytes).toString('latin1')
  assert.ok(raw.startsWith('%PDF-1.7\n%'))
  const offset = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(raw)![1])
  const table = raw.slice(offset).split('\n')
  assert.equal(table[0], 'xref')
  const size = Number(table[1].split(' ')[1])
  assert.equal(table[2], '0000000000 65535 f ')
  assert.equal(table[size + 2], 'trailer')
  assert.equal(table[size + 3], '<< /Size ' + size + ' /Root 1 0 R >>')
  const headers: string[] = []
  const streams: string[] = []
  for (let i = 1; i < size; i++) {
    const row = table[i + 2]
    assert.match(row, /^\d{10} 00000 n $/)
    const start = Number(row.slice(0, 10))
    const end = i + 1 < size ? Number(table[i + 3].slice(0, 10)) : offset
    const obj = raw.slice(start, end)
    assert.ok(obj.startsWith(i + ' 0 obj\n<< '))
    assert.ok(obj.endsWith('endobj\n'))
    const header = obj.split('\n')[1]
    headers.push(header)
    if (!header.includes('/FlateDecode')) continue
    const prefix = obj.indexOf('\nstream\n') + 8
    const length = Number(/\/Length (\d+)/.exec(header)![1])
    assert.equal(obj.slice(prefix + length), '\nendstream\nendobj\n')
    streams.push(new TextDecoder().decode(unzlibSync(bytes.slice(start + prefix, start + prefix + length))))
  }
  const info = headers.join('\n')
  assert.equal((info.match(/\/Type \/Page\b/g) ?? []).length, streams.length)
  assert.ok(info.includes('/Count ' + streams.length + ' '))
  assert.ok(info.includes('/PrintScaling /None'))
  assert.ok(info.includes('/Duplex /Simplex'))
  assert.doesNotMatch(info, /\/(Info|Metadata|URI|JS|JavaScript|Image|Annots|EmbeddedFile)\b/)
  return { info, streams }
}

test('A4 vectors keep their physical size, orientation, cut lines and keyring hole', () => {
  const model = makePlan({ payload: 'A1', label: '' }, { ...defaults, paper: '#FFEEDD', ink: '#003366' })
  const { info, streams } = read(printSheet([model], 'a4'))
  assert.ok(info.includes('/MediaBox [0 0 595.2756 841.8898]'))
  assert.equal(streams.length, 1)
  const page = streams[0]
  const scale = /^q (\S+) 0 0 (\S+) 0 0 cm/.exec(page)!
  assert.equal(Number(scale[1]), 72 / 25.4)
  assert.equal(scale[1], scale[2])
  assert.match(page, /q 1 0 0 -1 [\d.]+ [\d.]+ cm\n1 0.9333 0.8667 rg/)
  assert.ok(page.includes('\nB*\n0 0.2 0.4 rg\n'))
  assert.ok(page.includes('\nf*\nQ\n'))
  const body = page.split('\nB*\n')[0]
  assert.equal(body.match(/^h$/gm)?.length, 2)
  const points = [...body.matchAll(/^([-.\d]+) ([-.\d]+) [ml]$/gm)]
  for (const [index, dimension] of [[1, model.width], [2, model.height]]) {
    const coords = points.map(p => Number(p[index]))
    assert.ok(Math.abs(Math.max(...coords) - Math.min(...coords) - dimension) < 0.0001)
  }
  const calibration = /0.18 w ([\d.]+) 12.3 m ([\d.]+) 12.3 l S/.exec(page)!
  assert.equal(Number(calibration[2]) - Number(calibration[1]), 20)
  assert.ok(page.includes('(Print at 100%)'))
  assert.ok(page.includes('(20 mm)'))
})

test('the last partial sheet retains the cut grid of the first 16 pieces', () => {
  const models = Array.from({ length: 17 }, (_, i) => makePlan({ payload: 'K' + i, label: '' }, defaults))
  const bytes = printSheet(models, 'a4')
  assert.deepEqual(printSheet(models, 'a4'), bytes)
  const { streams } = read(bytes)
  assert.equal(streams.length, 2)
  const origins = streams.map(s => s.match(/^q 1 0 0 -1 .+ cm$/gm)!)
  assert.deepEqual(origins.map(o => o.length), [16, 1])
  assert.equal(origins[0][0], origins[1][0])
  assert.equal(origins[0][0].split(' ')[5], '6')
  assert.equal(origins[0][1].split(' ')[5], '56')
  assert.ok(streams[0].includes('(Page 1 of 2)'))
  assert.ok(streams[1].includes('(Page 2 of 2)'))
})

test('US Letter fits the tallest arch without resizing or exposing original strings', () => {
  const payload = 'https://example.org/?token=confidential'
  const label = 'Private) Tj ET /URI'
  const plan = makePlan({ payload, label }, { ...defaults, width: 160, shape: 'arch' }, () => ({
    width: 5, height: 5, rings: [[[0, 0], [5, 0], [5, 5], [0, 5]]],
  }))
  const { info, streams } = read(printSheet([plan], 'letter'))
  assert.ok(info.includes('/MediaBox [0 0 612 792]'))
  assert.equal(streams.length, 1)
  assert.ok(streams[0].includes('(US Letter)'))
  assert.ok(streams[0].includes('160 80 l'))
  assert.doesNotMatch(info + streams[0], /Private|confidential|example\.org|\/URI|NaN|Infinity/)
})

test('empty and oversized sheets fail before producing a partial PDF', () => {
  assert.throws(() => printSheet([], 'a4'), (e: unknown) => e instanceof BatchError && e.code === 'empty')
  const item = makePlan({ payload: 'A', label: '' }, defaults)
  assert.throws(() => printSheet([item, { ...item, width: 200 }], 'a4'),
    (e: unknown) => e instanceof BatchError && e.code === 'tooLarge' && e.row === 2)
})
