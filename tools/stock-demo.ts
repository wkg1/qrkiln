/** Rebuild only the fictional Rivetmere examples. Run node --import tsx tools/stock-demo.ts. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { prepareZXingModule, writeBarcode, ZXING_WASM_SHA256 } from 'zxing-wasm/writer'
import { parseTallyList, tally } from '../src/tallyCore'
import { tallyCsv, tallySheet } from '../src/tallyReport'
import { scanTallyPdf } from './tallyNode'

const out = new URL('../examples/stock/', import.meta.url)
const parts = [
  { code: '000126', part: 'Flat washer', qty: 24, color: 'faca43' },
  { code: '000214', part: 'Hex nut',     qty: 18, color: '79bcf7' },
  { code: '000305', part: 'Socket cap',  qty: 16, color: '52d0b7' },
  { code: '000418', part: 'Wing nut',    qty: 20, color: 'ff8660' },
  { code: '000523', part: 'Split ring',  qty: 12, color: 'b8da64' },
  { code: '000648', part: 'Star lock',   qty: 10, color: 'c3aff2' },
]
const order = '\ufeffcode,qty\r\n' + parts.map(p => p.code + ',' + p.qty).join('\r\n') + '\r\n'
const batch = (ids: number[]) => ids.flatMap(i => Array<number>(parts[i].qty / 2).fill(i))
const a = batch([0, 1, 2, 3, 4, 5])
const corrected = batch([4, 5, 1, 3, 0, 2])
const b = [...corrected]
assert.equal(corrected[19], 1)
b[19] = 3 // Replace the entire B-20 label, leaving two valid but unequal runs.

// Use the installed writer once per SKU. One module = one PDF point = three
// pixels at 216 ppi and four at 288 ppi. The 20-point quiet zones stay white.
async function symbols() {
  const wasm = new URL(import.meta.resolve('zxing-wasm/writer/zxing_writer.wasm'))
  const binary = new Uint8Array(readFileSync(wasm))
  assert.equal(createHash('sha256').update(binary).digest('hex'), ZXING_WASM_SHA256)
  await prepareZXingModule({ fireImmediately: true, overrides: { wasmBinary: binary.buffer, locateFile: () => wasm.href } })
  const result: string[] = []
  for (const { code } of parts) {
    const { symbol, error } = await writeBarcode(code, {
      format: 'Code128', scale: 1, addHRT: false, addQuietZones: false,
    })
    assert.ok(!error)
    assert.equal(symbol.width, 68)
    const bars: string[] = []
    for (let x = 0; x < symbol.width;) {
      if (symbol.data[x]) { x++; continue }
      const start = x++
      while (x < symbol.width && !symbol.data[x]) x++
      bars.push([20 + start, 26, x - start, 24, 're'].join(' '))
    }
    result.push('0 g ' + bars.join(' ') + ' f')
  }
  return result
}

const fmt = (...n: number[]) => n.map(v => +v.toFixed(5)).join(' ')
const pageWidth = 210 * 72 / 25.4, pageHeight = 297 * 72 / 25.4
const ink = '112c31', slate = '41595b', yellow = 'ffca36'

// Draw in points, with the origin at the top left. The sheet grid is 5 x 10
// at exactly 1.5 x 1 inches. All registration strokes sit outside the cuts.
function sheet(side: 'A' | 'B', edition: 1 | 2, items: number[], bars: string[]) {
  const commands: string[] = []
  const add = (s: string) => { commands.push(s) }
  const xy = (x: number, y: number) => 'q 1 0 0 1 ' + fmt(x, y) + ' cm'
  function rgb(color: string) {
    const values = [0, 2, 4].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
    return fmt(...values) + ' rg '
  }
  const fill = (color: string, path: string) => add(rgb(color) + path + ' f*')
  const rect = (c: string, ...p: [number, number, number, number]) => fill(c, fmt(...p) + ' re')
  function type(s: string, x: number, y: number, size: number, color = ink, space = 0, regular = false) {
    assert.match(s, /^[A-Za-z0-9 .%/-]+$/)
    add(rgb(color) + 'BT /' + (regular ? 'R' : 'B') + ' ' + size + ' Tf ' + space + ' Tc 1 0 0 -1 ' +
      fmt(x, y) + ' Tm (' + s + ') Tj ET')
  }
  function radial(n: number, radius: number, inner = radius, phase = 0) {
    return Array.from({ length: n }, (_, i) => {
      const r = i % 2 ? inner : radius, a = i * 2 * Math.PI / n + phase
      return fmt(r * Math.cos(a), r * Math.sin(a)) + (i ? ' l ' : ' m ')
    }).join('') + 'h '
  }
  function icon(id: number) {
    const hole = radial(24, 2.55)
    switch (id) {
      case 0: fill(ink, radial(32, 5.85) + hole); break
      case 1: fill(ink, radial(6, 6.6) + hole); break
      case 2: fill(ink, radial(32, 5.85) + radial(6, 3.25, 3.25, Math.PI / 6)); break
      case 3: fill(ink, '-7 -5 m -4 -5 -3 -2 -1 -2 c 0 -2 1 -2 2 -2 c 4 -3 4 -5 7 -5 c ' +
        '7 -1 6 2 4 2 c 3 2 l 3 4 l -3 4 l -3 2 l -4 2 l -6 2 -7 -1 -7 -5 c h ' + radial(18, 1.42)); break
      case 4: fill(ink, radial(32, 5.85) + radial(24, 3.8))
        fill(parts[id].color, '0 0 m 1 -7 l 2.6 -7 l 0 2 l'); break
      case 5: fill(ink, radial(24, 6.7, 4.4) + hole); break
    }
  }

  add('q 1 0 0 -1 0 ' + fmt(pageHeight) + ' cm')
  rect(yellow, 28, 19, 29, 29)
  add(xy(42.5, 33.5))
  fill(ink, radial(6, 11.4) + radial(6, 5.15, 5.15, Math.PI / 6))
  add('Q')
  type('RIVETMERE', 65, 34, 19, ink, 0.45)
  type('PARTS DEPOT    /    BIN LABELS', 65.5, 47, 7, slate, 1.07)
  type('M6   /   STOCK ORDER   014', 293, 31.2, 9.75, ink, 0.66)
  type('50 LABELS      6 SKUS      CODE 128', 293, 45, 7.2, slate, 0.76)
  rect(ink, 481, 19, 87, 29)
  type(side, 491, 41, 20, 'ffffff')
  type('SHEET', 516, 31, 7, 'ffffff', 1.25)
  type('REV 0' + edition, 516, 41.5, 7, yellow, 0.85)
  for (let i = 0; i <= 5; i++) for (const y of [56, 786]) rect(ink, 28 + 108 * i - 0.18, y, 0.36, 6)
  for (let i = 0; i <= 10; i++) for (const x of [20, 570]) rect(ink, x, 64 + 72 * i - 0.18, 6, 0.36)
  type('SAMPLE ORDER', 28, 811, 7.25, ink, 0.65)
  type('A4    /    38.1 x 25.4 mm    /    100% SCALE', 128, 811, 7.25, slate, 0.63)
  type('25.4 mm', 448, 811, 7.25, slate, 0.22)
  rect(ink, 496, 808, 72, 0.64)
  for (let i = 0; i <= 4; i++) rect(ink, 496 + 18 * i - 0.25, 805, 0.5, i % 4 ? 3 : 7)

  for (const [i, id] of items.entries()) {
    const p = parts[id]
    add(xy(28 + 108 * (i % 5), 64 + 72 * Math.floor(i / 5)))
    rect(p.color, 4, 4, 100, 17)
    add(xy(14.5, 12.5))
    icon(id)
    add('Q')
    type(p.part, 25, 15.8, 9.6, ink, -0.12)
    type('M6', 88, 15.3, 7.5)
    add(bars[id])
    type('SKU', 7.4, 62.8, 6, slate, 0.48)
    type(p.code, 30.95, 64.4, 12.1, ink, 1.15)
    type(side + '-' + String(i + 1).padStart(2, '0'), 86, 62.8, 6.15, slate, 0.28, true)
    add('Q')
  }
  add('Q')
  return pdf(deflateSync(commands.join('\n') + '\n', { level: 9 }))
}

function pdf(stream: Buffer) {
  const chunks: Buffer[] = []
  const offsets = ['0000000000 65535 f ']
  let size = 0
  function put(data: string | Buffer) {
    const chunk = typeof data === 'string' ? Buffer.from(data, 'latin1') : data
    chunks.push(chunk)
    size += chunk.length
  }
  function object(spec: string, data?: Buffer) {
    const id = offsets.length
    offsets.push(String(size).padStart(10, '0') + ' 00000 n ')
    put(id + ' 0 obj\n<< ' + spec + ' >>\n')
    if (data) { put('stream\n'); put(data); put('\nendstream\n') }
    put('endobj\n')
  }
  put('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')
  object('/Type /Catalog /Pages 2 0 R /Lang (en) /ViewerPreferences << /PrintScaling /None >>')
  object('/Type /Pages /Count 1 /Kids [3 0 R]')
  object('/Type /Page /Parent 2 0 R /MediaBox [0 0 ' + fmt(pageWidth, pageHeight) +
    '] /Resources << /Font << /R 4 0 R /B 5 0 R >> >> /Contents 6 0 R')
  for (const face of ['Helvetica', 'Helvetica-Bold']) object('/Type /Font /Subtype /Type1 /BaseFont /' + face)
  object('/Length ' + stream.length + ' /Filter /FlateDecode', stream)
  const start = size
  put('xref\n0 ' + offsets.length + '\n' + offsets.join('\n') + '\ntrailer\n<< /Root 1 0 R /Size ' +
    offsets.length + ' >>\nstartxref\n' + start + '\n%%EOF\n')
  return Buffer.concat(chunks)
}

// The six labels on the cover are a crop of B, including B-20. PDF.js uses
// the two standard font substitutes in its local distribution.
async function preview(bytes: Buffer) {
  const fontDir = new URL('standard_fonts/', import.meta.resolve('pdfjs-dist/package.json'))
  class LocalFonts {
    async fetch({ filename }: { filename: string }) {
      assert.match(filename, /^LiberationSans-(Regular|Bold)\.ttf$/)
      return new Uint8Array(readFileSync(new URL(filename, fontDir)))
    }
  }
  const task = getDocument({
    data: new Uint8Array(bytes), useSystemFonts: false, disableFontFace: true,
    useWorkerFetch: false, disableWorkerRendering: true, BinaryDataFactory: LocalFonts,
  })
  try {
    const page = await (await task.promise).getPage(1)
    const viewport = page.getViewport({ scale: 3 })
    const image = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
    await page.render({ canvas: image as unknown as HTMLCanvasElement,
      canvasContext: image.getContext('2d') as unknown as CanvasRenderingContext2D,
      viewport, background: '#ffffff', intent: 'print' }).promise
    const canvas = createCanvas(1200, 630), c = canvas.getContext('2d')
    for (const [path, family] of [
      ['@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', 'StockSans'],
      ['@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', 'StockMono'],
    ]) {
      assert.ok(GlobalFonts.registerFromPath(fileURLToPath(new URL('../node_modules/' + path, import.meta.url)), family))
    }
    function box(col: string, x: number, y: number, w: number, h: number) {
      c.fillStyle = '#' + col
      c.fillRect(x, y, w, h)
    }
    function text(s: string, x: number, y: number, px: number, color: string, tracking = 0, mono = false) {
      c.font = (mono ? '500 ' : '800 ') + px + 'px ' + (mono ? 'StockMono' : 'StockSans')
      c.fillStyle = '#' + color
      c.letterSpacing = tracking + 'px'
      c.fillText(s, x, y)
    }
    const paper = 'fafaf4', gray = 'b6cbca'
    box(ink, 0, 0, 1200, 630)
    box(yellow, 63, 56, 48, 48)
    for (const x of [72, 79, 85, 95, 100]) box(ink, x, 68, x === 85 ? 6 : 3, 24)
    text('QRKiln', 126, 94, 38, paper, -1.1)
    text('/   TALLY', 268, 91, 22, gray, 1, true)
    text('100 labels.', 59, 230, 90, paper, -3.5)
    text('Wrong mix.', 59, 326, 90, yellow, -3.5)
    text('PART', 65, 406, 18, gray, 1.9, true)
    text('ORDER', 351, 406, 18, gray, 1.9, true)
    text('READ', 490, 406, 18, gray, 1.9, true)
    for (const [index, read, y] of [[1, 17, 468], [3, 21, 540]]) {
      const p = parts[index]
      box('375157', 65, y - 46, 478, 1.5)
      box(p.color, 65, y - 20, 19, 19)
      text(p.part, 102, y, 29, paper, -0.7)
      text(String(p.qty), 364, y, 30, paper, 0, true)
      text(String(read), 498, y, 30, yellow, 0, true)
    }
    c.translate(883, 315)
    c.rotate(-0.055)
    box('0a2025', -243, -248, 516, 516)
    box('9daead', -251, -252, 516, 516)
    box('ffffff', -258, -258, 516, 516)
    c.drawImage(image, (28 + 3 * 108) * 3, (64 + 2 * 72) * 3, 216 * 3, 216 * 3, -243, -243, 486, 486)
    for (const x of [-243, 0, 243]) for (const y of [-255, 245]) box(slate, x, y, 1, 10)
    for (const y of [-243, -81, 81, 243]) for (const x of [-255, 245]) box(slate, x, y, 10, 1)
    return canvas.toBuffer('image/png')
  } finally { await task.destroy() }
}

const bars = await symbols()
const sheets = [sheet('A', 1, a, bars), sheet('B', 1, b, bars), sheet('B', 2, corrected, bars)]
const assets: Record<string, Buffer | string> = {
  'order.csv': order, 'sheet-a.pdf': sheets[0], 'sheet-b.pdf': sheets[1], 'fixed-b.pdf': sheets[2],
}
for (const quality of ['normal', 'fine'] as const) {
  const scans = []
  for (const [i, bytes] of sheets.entries()) {
    const scan = await scanTallyPdf(bytes, 'Code128', quality)
    assert.deepEqual(scan.limited, [])
    assert.deepEqual(scan.hits.map(h => h.text), [a, b, corrected][i].map(index => parts[index].code))
    scans.push(scan)
  }
  for (const prefix of ['first', 'fixed']) {
    const fixed = prefix === 'fixed'
    const result = tally([{ scan: scans[0] }, { scan: scans[fixed ? 2 : 1] }], parseTallyList(order))
    assert.deepEqual([result.complete, result.ok, result.reads, result.missing, result.excess],
      [true, fixed, 100, fixed ? 0 : 1, fixed ? 0 : 1])
    if (quality === 'normal') {
      assets[prefix + '.csv'] = tallyCsv(result, 'Code128', quality)
      assets[prefix + '.en.html'] = tallySheet(result, 'Code128', quality, 'en')
      assets[prefix + '.zh-CN.html'] = tallySheet(result, 'Code128', quality, 'zh')
    }
    console.log(prefix, quality, result.groups.map(g => g.actual).join(' / '))
  }
}
assets['stock.png'] = await preview(sheets[1])
mkdirSync(out, { recursive: true })
for (const [name, body] of Object.entries(assets)) writeFileSync(new URL(name, out), body)
