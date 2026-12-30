import test from 'node:test'
import assert from 'node:assert/strict'
import { unzlibSync } from 'fflate'
import QRCode from 'qrcode'
import { pressProof } from '../src/pressProof'
import type { PressPaper, PressPlan } from '../src/pressTypes'

const PT = 72 / 25.4
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.00001, a + ' != ' + b)

function sample(count: number, mm: number, long = false, version = 3): PressPlan {
  const modules = 17 + version * 4, total = modules + 8
  const pitch = mm / total
  const codes = Array.from({ length: count }, (_, i) => {
    const row = i + 1, number = long ? i + 7000 : row
    const stem = (long ? 'Z123456789_TEST_' : 'book') + '-' + String(number).padStart(3, '0')
    const url = 'https://example.org/p/' + row
    const qr = QRCode.create(url, { version, errorCorrectionLevel: 'M' })
    return { item: { row, number, stem, url, label: 'Hidden title ) Tj ET /URI' }, bits: qr.modules.data }
  })
  return {
    grid: { version, modules, total, pitch, mm, pixels: total * 8, pxPerModule: 8, effectiveDpi: 25.4 * 8 / pitch, level: 'M' },
    codes,
  }
}

// Read all objects, including compressed captions. Checking the visible
// text or the raw PDF alone can miss a URL hidden inside a content stream.
function inspect(bytes: Uint8Array, paper: PressPaper) {
  const pdf = Buffer.from(bytes).toString('latin1')
  const xref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(pdf)![1])
  const lines = pdf.slice(xref).split('\n')
  assert.equal(lines[0], 'xref')
  const count = Number(lines[1].split(' ')[1])
  const headers = ['']
  const streams = new Map<number, string>()
  for (let id = 1; id < count; id++) {
    const start = Number(lines[id + 2].slice(0, 10))
    const end = id + 1 < count ? Number(lines[id + 3].slice(0, 10)) : xref
    const obj = pdf.slice(start, end)
    assert.ok(obj.startsWith(id + ' 0 obj\n'))
    headers.push(obj.split('\n')[1])
    if (!headers[id].includes('/FlateDecode')) continue
    const offset = start + obj.indexOf('\nstream\n') + 8
    const length = Number(/\/Length (\d+)/.exec(headers[id])![1])
    assert.equal(pdf.slice(offset + length, end), '\nendstream\nendobj\n')
    streams.set(id, new TextDecoder().decode(unzlibSync(bytes.subarray(offset, offset + length))))
  }
  const all = [...headers, ...streams.values()].join('\n')
  assert.doesNotMatch(all, /example\.org|Hidden title|https?:|NaN|Infinity|\/(URI|Image|JS|JavaScript|Annot|Metadata|Info|EmbeddedFile)\b/)
  assert.match(headers[1], /\/PrintScaling \/None/)
  const tree = headers[2]
  const [, width, height] = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(tree)!
  near(Number(width) / PT, paper === 'a4' ? 210 : 215.9)
  near(Number(height) / PT, paper === 'a4' ? 297 : 279.4)
  const kids = /\/Kids \[([^\]]+)\]/.exec(tree)![1]
  const pages = [...kids.matchAll(/(\d+) 0 R/g)].map(k => {
    const header = headers[Number(k[1])]
    const content = streams.get(Number(/\/Contents (\d+) 0 R/.exec(header)![1]))!
    assert.ok(content.endsWith('\nQ'))
    const [, sx, sy, y] = /^q ([\d.]+) 0 0 -([\d.]+) 0 ([\d.]+) cm/.exec(content)!
    near(Number(sx), PT)
    near(Number(sy), PT)
    near(Number(y), Number(height))
    for (const ref of content.matchAll(/\/T(\d+) Do/g)) {
      assert.ok(tree.includes('/T' + ref[1] + ' ' + ref[1] + ' 0 R'))
      assert.match(headers[Number(ref[1])], /\/Subtype \/Form/)
    }
    return content
  })
  assert.equal(Number(/\/Count (\d+)/.exec(tree)![1]), pages.length)
  return { pages, all }
}

function verify(plan: PressPlan, paper: PressPaper, lang: 'en' | 'zh' = 'en') {
  const { pages, all } = inspect(pressProof(plan, paper, lang), paper)
  const { mm, modules, total } = plan.grid
  const w = paper === 'a4' ? 210 : 215.9, h = paper === 'a4' ? 297 : 279.4
  let seen = 0
  const counts: number[] = []
  pages.forEach((p, i) => {
    assert.ok(p.includes('(' + String(i + 1).padStart(2, '0') + ' / ' + String(pages.length).padStart(2, '0') + ')'))
    assert.ok(p.includes('(100%)'))
    assert.ok(p.includes('(' + mm.toFixed(1) + ' mm)'))
    assert.ok(p.includes('(20 mm)'))
    const [, x0, y0, x1, y1] = /0 G 0\.24 w ([\d.]+) ([\d.]+) m ([\d.]+) ([\d.]+) l S/.exec(p)!
    near(Number(x1) - Number(x0), 20)
    near(Number(y1), Number(y0))
    const codes = [...p.matchAll(/q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm\n1 g 0 0 (\d+) (\d+) re f\n0 g\n([\d re\n]+?)f\nQ/g)]
    const captions = [...p.matchAll(/\/M ([\d.]+) Tf 1 0 0 -1 ([\d.]+) ([\d.]+) Tm \(([A-Za-z][\w-]*-\d+)\) Tj/g)]
    const checks = [...p.matchAll(/0\.24 w ([\d.]+) ([\d.]+) 3\.6 3\.6 re S/g)]
    assert.ok(codes.length > 0)
    assert.equal(captions.length, codes.length)
    assert.equal(checks.length, codes.length)
    counts.push(codes.length)
    let prevX = -Infinity, prevY = -Infinity, prevRight = -Infinity
    codes.forEach((m, j) => {
      const code = plan.codes[seen++]
      const left = Number(m[3]), top = Number(m[4])
      assert.equal(Number(m[5]), total)
      assert.equal(Number(m[6]), total)
      near(Number(m[1]) * total, mm)
      near(Number(m[2]) * total, mm)
      assert.ok(left >= 12 && top > 38 && left + mm <= w - 12 && top + mm <= h - 28)
      const [, font, cx, cy, stem] = captions[j]
      assert.equal(stem, code.item.stem)
      assert.ok(Number(font) >= 3)
      const textRight = Number(cx) + Number(font) * 0.6 * stem.length
      const checkX = Number(checks[j][1]), checkY = Number(checks[j][2])
      assert.ok(checkX >= 12 && textRight <= w - 12)
      assert.ok(checkX + 3.6 < Number(cx) && checkY > top + mm && checkY + 3.6 < h - 28)
      assert.ok(Number(cy) > top + mm && Number(cy) < h - 28)
      near((checkX + textRight) / 2, left + mm / 2)
      if (top === prevY) assert.ok(left > prevX + mm && checkX > prevRight)
      else assert.ok(top > prevY + mm + 6.5)
      prevX = left
      prevY = top
      prevRight = textRight

      // Reconstruct the entire QR matrix from the actual PDF rectangles.
      const decoded = new Uint8Array(modules * modules)
      for (const run of m[7].trim().split('\n')) {
        const [, x, y, width] = /^(\d+) (\d+) (\d+) 1 re$/.exec(run)!
        const col = Number(x) - 4, row = Number(y) - 4, end = col + Number(width)
        assert.ok(col >= 0 && col < end && end <= modules && row >= 0 && row < modules)
        decoded.fill(1, row * modules + col, row * modules + end)
      }
      assert.deepEqual(decoded, code.bits)
    })
  })
  assert.equal(seen, plan.codes.length)
  return { counts, all }
}

test('press sheets preserve the inner matrix, four-module border, scale and reading order', () => {
  const plan = sample(100, 24)
  const { counts, all } = verify(plan, 'a4')
  assert.deepEqual(counts, [36, 36, 28])
  assert.ok(all.includes('(1-36 / 100)') && all.includes('(73-100 / 100)'))
  assert.ok(all.includes('Print at 100%') && all.includes('checking its destination'))
  assert.deepEqual(verify(sample(100, 60), 'letter').counts, [...Array(11).fill(9), 1])
  assert.deepEqual(verify(sample(100, 12, true), 'letter').counts, [36, 36, 28])
  assert.deepEqual(verify(sample(100, 12), 'a4').counts, [60, 40])
})

test('fractional sides, column transitions, a maximum QR version and one-item jobs fit both papers', () => {
  for (const paper of ['a4', 'letter'] as const) {
    for (const mm of [12, 12.1, 18.9, 28.9, 29, 29.1, 36.8, 44.5, 44.6, 59.9, 60]) {
      verify(sample(13, mm), paper)
    }
    verify(sample(1, 12, true), paper)
    verify(sample(1, 60, true, 40), paper)
  }
})

test('the art and file stem are sufficient and changing the private source fields has no effect', () => {
  const plan = sample(2, 20)
  const first = pressProof(plan, 'a4', 'en')
  for (const code of plan.codes) {
    code.item.url = 'https://other.invalid/confidential'
    code.item.label = 'hidden (adversarial) /JavaScript'
    code.item.firstRow = 1
  }
  assert.deepEqual(pressProof(plan, 'a4', 'en'), first)
  if (typeof document === 'undefined') assert.deepEqual(pressProof(plan, 'a4', 'zh'), first)
})

test('Chinese outline labels, when available, share one resource per phrase across pages', async () => {
  await import('../tools/canvas')
  const { counts, all } = verify(sample(20, 60, true), 'letter', 'zh')
  assert.deepEqual(counts, [9, 9, 2])
  if (all.includes('/Lang (zh-CN)')) {
    const forms = all.match(/\/Subtype \/Form/g)?.length ?? 0
    assert.ok(forms > 0 && forms < 15)
  } else assert.ok(all.includes('Scan proof'))
})

test('invalid quantities, dimensions, matrices and unsafe or duplicate basenames fail before export', () => {
  const plan = sample(2, 20)
  const bad = (p: PressPlan) => assert.throws(() => pressProof(p, 'a4', 'en'), RangeError)
  bad({ ...plan, codes: [] })
  bad({ ...plan, codes: Array(101).fill(plan.codes[0]) })
  bad({ ...plan, codes: [plan.codes[0], plan.codes[0]] })
  for (const mm of [NaN, Infinity, 11.9, 60.1, 24.05]) bad({ ...plan, grid: { ...plan.grid, mm } })
  for (const grid of [{ modules: 22 }, { total: 200 }, { modules: 189, total: 197 }]) {
    bad({ ...plan, grid: { ...plan.grid, ...grid } })
  }
  const source = plan.codes[0]
  for (const bits of [source.bits.subarray(1), source.bits.map(() => 2)]) bad({ ...plan, codes: [{ ...source, bits }] })
  for (const stem of ['x-12', 'x-12345', 'x-001)', '/link-001', 'x-001\n', 'abcdefghijklmnopq-001', '2-001', 'x 1-001']) {
    bad({ ...plan, codes: [{ ...source, item: { ...source.item, stem } }] })
  }
})
