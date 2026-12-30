import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32, inflateSync } from 'node:zlib'
import jsQR from 'jsqr'
import QRCode from 'qrcode'
import { planPress, pressPng, pressSvg } from '../src/pressArt'
import type { PressCode, PressGrid, PressItem, PressOptions } from '../src/pressTypes'

const opts: PressOptions = { mm: 26, dpi: 600, level: 'Q', paper: 'a4', prefix: 'chapter', start: 1 }
const root = 'https://x.test/'
const unicode = root + './封面/🌞/e\u0301?u=%2F%2f&t=a+b#尾'
const full = root + 'x'.repeat(512 - root.length)
const item = (url: string, i = 0): PressItem => ({
  url, row: i + 1, number: i + 1, stem: 'chapter-' + i, label: '<script>alert("private")</script>',
})
const plan = (url: string, config: Partial<PressOptions> = {}) => planPress([item(url)], { ...opts, ...config })

test('common version comes from actual segmented symbols, independent of row order and URL length', () => {
  const urls = [root + '2'.repeat(170), root + 'x'.repeat(100), unicode, unicode]
  for (const level of ['M', 'Q', 'H'] as const) {
    const versions = urls.map(url => QRCode.create(url, { errorCorrectionLevel: level }).version)
    assert.ok(versions[0] < versions[1])
    const items = urls.map(item)
    const { grid, codes } = planPress(items, { ...opts, level })
    assert.equal(grid.version, Math.max(...versions))
    assert.equal(grid.modules, 17 + 4 * grid.version)
    assert.equal(grid.total, grid.modules + 8)
    assert.equal(grid.level, level)
    assert.deepEqual(codes.map(c => c.item), items)
    assert.deepEqual(planPress(items.slice().reverse(), { ...opts, level }).grid, grid)
    for (const { item, bits } of codes) {
      const expected = QRCode.create(item.url, { errorCorrectionLevel: level, version: grid.version })
      assert.deepEqual(bits, expected.modules.data)
    }
    codes[2].bits[0] ^= 1
    assert.notEqual(codes[2].bits[0], codes[3].bits[0])
  }
})

test('12–60 mm, 100 rows and 512 UTF-8 bytes are inclusive, even for a small module pitch', () => {
  const last = root + 'x'.repeat(512 - root.length - 7) + '界🌞'
  assert.equal(Buffer.byteLength(last), 512)
  const items = Array.from({ length: 100 }, (_, i) => item(i === 99 ? last : root + i, i))
  const { grid, codes } = planPress(items, { ...opts, mm: 12, level: 'H', dpi: 300 })
  assert.equal(codes.length, 100)
  assert.equal(codes[99].item.url, last)
  assert.deepEqual(grid, { version: 25, modules: 117, total: 125, mm: 12, pitch: 12 / 125,
    pixels: 250, pxPerModule: 2, effectiveDpi: 250 * 25.4 / 12, level: 'H' })
  for (const dpi of [300, 600] as const) {
    for (const mm of [12, 12.1, 26, 38, 38.1, 38.2, 59.9, 60]) {
      const g = plan(root + 'x'.repeat(48), { mm, dpi, level: 'M' }).grid
      assert.equal(g.total, 45)
      assert.equal(g.pitch, mm / g.total)
      assert.equal(g.effectiveDpi, 25.4 * g.pixels / mm)
      assert.ok(g.effectiveDpi >= dpi - 1e-9)
      assert.ok((g.pixels - g.total) * 25.4 / mm < dpi)
      if (mm === 38.1) assert.equal(g.pxPerModule, dpi / 30)
    }
  }
})

// Read raw PNG with Node's own CRC and inflater, independent of fflate and canvas.
function inspectPng(code: PressCode, grid: PressGrid) {
  const file = pressPng(code, grid)
  assert.deepEqual(file, pressPng(code, grid))
  assert.ok(file.byteLength < 32 * 1024)
  const bytes = Buffer.from(file)
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  let offset = 8
  function chunk(expected: string) {
    const start = offset + 4, end = start + 4 + bytes.readUInt32BE(offset)
    assert.equal(bytes.toString('ascii', start, start + 4), expected)
    assert.equal(bytes.readUInt32BE(end), crc32(bytes.subarray(start, end)))
    offset = end + 4
    return bytes.subarray(start + 4, end)
  }
  const { pixels, modules, pxPerModule: scale, mm } = grid
  const header = chunk('IHDR'), phys = chunk('pHYs')
  assert.equal(header.readUInt32BE(0), pixels)
  assert.equal(header.readUInt32BE(4), pixels)
  assert.deepEqual([...header.subarray(8)], [1, 0, 0, 0, 0])
  assert.equal(phys.length, 9)
  assert.equal(phys[8], 1)
  const ppm = phys.readUInt32BE(0)
  assert.equal(phys.readUInt32BE(4), ppm)
  assert.ok(Math.abs(pixels * 1000 / mm - ppm) <= 0.50000001)
  const stride = 1 + Math.ceil(pixels / 8)
  const data = inflateSync(chunk('IDAT'), { maxOutputLength: stride * pixels })
  assert.equal(data.length, stride * pixels)
  assert.equal(chunk('IEND').length, 0)
  assert.equal(offset, file.length)
  for (let py = 0; py < pixels; py++) {
    const row = py * stride, y = Math.floor(py / scale) - 4
    assert.equal(data[row], 0)
    for (let px = 0; px < pixels; px++) {
      const x = Math.floor(px / scale) - 4
      const bit = x < 0 || y < 0 || x >= modules || y >= modules ? 0 : code.bits[y * modules + x]
      const actual = (data[row + 1 + (px >> 3)] >> (7 - px % 8)) & 1
      if (actual !== 1 - bit) assert.fail('incorrect grayscale value at ' + px + ',' + py)
    }
    if (pixels % 8) assert.equal(data[row + stride - 1] & (255 >> (pixels % 8)), 0)
  }
  return { ppm, data, stride }
}

test('opaque monochrome PNG has an integral module grid and correctly rounded pHYs', () => {
  // 429 px / 35.2 mm is exactly 12187.5 px/m, even though naive floating division rounds down.
  const tie = plan(root, { level: 'M', dpi: 300, mm: 35.2 })
  assert.equal(tie.grid.pixels, 429)
  assert.equal(inspectPng(tie.codes[0], tie.grid).ppm, 12188)
  const residues = new Set<number>()
  for (let scale = 5; scale <= 12; scale++) {
    const p = plan('http://x.test', { level: 'M', dpi: 300, mm: Math.floor(29 * scale * 25.4 / 30) / 10 })
    residues.add(p.grid.pixels % 8)
    inspectPng(p.codes[0], p.grid)
  }
  assert.equal(residues.size, 8)
  for (const mm of [12, 60]) {
    const p = plan(full, { level: 'H', dpi: 600, mm })
    inspectPng(p.codes[0], p.grid)
  }
})

test('the PNG decodes to exact input bytes including UTF-8, combining marks, dot segments and percent escapes', () => {
  const { grid, codes } = plan(unicode, { mm: 25.4, dpi: 300 })
  const { data, stride } = inspectPng(codes[0], grid)
  const n = grid.pixels
  const rgba = new Uint8ClampedArray(4 * n * n).fill(255)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!(data[y * stride + 1 + (x >> 3)] & (128 >> (x & 7)))) {
      const i = (y * n + x) * 4
      rgba.fill(0, i, i + 3)
    }
  }
  const decoded = jsQR(rgba, n, n, { inversionAttempts: 'dontInvert' })
  assert.ok(decoded)
  assert.deepEqual(decoded.binaryData, [...Buffer.from(unicode)])
})

test('SVG uses only a white page and one filled path, covering the exact cells with a four-module margin', () => {
  for (const url of ['http://x.test', unicode, full]) {
    const { grid, codes: [code] } = plan(url, { mm: 24.7, level: 'H' })
    const svg = pressSvg(code, grid), n = grid.total
    assert.equal(svg, pressSvg(code, grid))
    const begin = '<svg xmlns="http://www.w3.org/2000/svg" width="24.7mm" height="24.7mm" viewBox="0 0 ' +
      n + ' ' + n + '" shape-rendering="crispEdges"><rect width="' + n + '" height="' + n +
      '" fill="#fff"/><path fill="#000" d="'
    const end = '"/></svg>\n'
    assert.ok(svg.startsWith(begin) && svg.endsWith(end))
    const path = svg.slice(begin.length, -end.length)
    const cells = new Uint8Array(code.bits.length)
    const commands = [...path.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)]
    assert.equal(commands.map(m => m[0]).join(''), path)
    for (const [, a, b, w, back] of commands) {
      const x = +a - 4, y = +b - 4
      assert.ok(x >= 0 && y >= 0 && +w > 0 && x + +w <= grid.modules && y < grid.modules)
      assert.equal(w, back)
      for (let dx = 0; dx < +w; dx++) cells[y * grid.modules + x + dx]++
    }
    assert.deepEqual(cells, code.bits)
  }
})

test('invalid input and inconsistent or oversized grids fail without including payloads', () => {
  const fails = (message: string, call: () => unknown) => assert.throws(call, { name: 'RangeError', message })
  for (const items of [[], Array(101).fill(item(root))]) fails('count', () => planPress(items, opts))
  for (const mm of [NaN, Infinity, -1, 11.9, 12.01, 60.1, 1e200]) fails('settings', () => plan(root, { mm }))
  for (const dpi of [0, 72, 301, 1e40]) fails('settings', () => plan(root, { dpi } as PressOptions))
  fails('settings', () => plan(root, { level: 'L' } as unknown as PressOptions))
  for (const url of ['', 'javascript:secret', 'https://', 'https://user:secret@x.test', root + 'x y',
    root + '\0', root + '\ud800', root + '\udc00', 'http://[bad']) fails('link', () => plan(url))
  for (const url of [full + 'a', full.slice(0, -2) + '界', root + '🌞'.repeat(125)]) fails('long', () => plan(url))
  const { grid, codes: [code] } = plan(unicode)
  for (const render of [pressSvg, pressPng]) {
    for (const patch of [{ version: 0 }, { total: Infinity }, { mm: NaN }, { pitch: -1 },
      { pixels: 1e13 }, { pxPerModule: 0 }, { effectiveDpi: 0 }, { modules: 1e9 }]) {
      fails('grid', () => render(code, { ...grid, ...patch }))
    }
    for (const bits of [new Uint8Array(), code.bits.slice().fill(2)]) {
      fails('grid', () => render({ ...code, bits }, grid))
    }
  }
})
