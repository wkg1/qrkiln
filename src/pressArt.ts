import { zlibSync } from 'fflate'
import QRCode from 'qrcode'
import type { PressCode, PressGrid, PressItem, PressLevel, PressOptions, PressPlan } from './pressTypes'

const encoder = new TextEncoder()
const quiet = 4
const validLevel = (level: PressLevel) => level === 'M' || level === 'Q' || level === 'H'

// Work in tenths of a millimetre so a whole-pixel boundary never rounds up twice.
function tenths(mm: number) {
  if (!Number.isFinite(mm)) return 0
  const n = Math.round(mm * 10)
  return n >= 120 && n <= 600 && Math.abs(mm - n / 10) <= 8 * Number.EPSILON * mm ? n : 0
}

function checkLink(url: string) {
  if (typeof url !== 'string') throw new RangeError('link')
  if (url.length > 512 || encoder.encode(url).length > 512) throw new RangeError('long')
  // Never replace a lone surrogate with U+FFFD or round-trip through URL.href.
  if (/[\s\\\x00-\x1f\x7f\ud800-\udfff]/u.test(url) || !/^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(url)) {
    throw new RangeError('link')
  }
  try { new URL(url) } catch { throw new RangeError('link') }
}

function matrix(url: string, level: PressLevel, version?: number) {
  try {
    const qr = QRCode.create(url, { errorCorrectionLevel: level, version })
    return { version: qr.version, bits: qr.modules.data }
  } catch { throw new RangeError('encode') }
}

export function planPress(items: PressItem[], opts: PressOptions): PressPlan {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw new RangeError('count')
  const side = tenths(opts?.mm)
  if (!side || !validLevel(opts.level) || (opts.dpi !== 300 && opts.dpi !== 600)) throw new RangeError('settings')
  for (const item of items) checkLink(item?.url)

  // A longer URL made mostly of digits can fit a smaller version than a shorter
  // byte-mode URL. Measure each distinct string with the encoder's segmentation.
  const { level, dpi } = opts
  const cache = new Map<string, ReturnType<typeof matrix>>()
  let version = 1
  for (const { url } of items) {
    if (cache.has(url)) continue
    const qr = matrix(url, level)
    version = Math.max(version, qr.version)
    cache.set(url, qr)
  }
  const codes = items.map(item => {
    let qr = cache.get(item.url)!
    if (qr.version !== version) {
      qr = matrix(item.url, level, version)
      cache.set(item.url, qr)
    }
    return { item, bits: qr.bits.slice() }
  })
  const mm = side / 10, modules = 17 + 4 * version, total = modules + 2 * quiet
  const pxPerModule = Math.ceil(side * dpi / (254 * total))
  const pixels = total * pxPerModule
  return { codes, grid: { version, modules, total, mm, pitch: mm / total,
    pixels, pxPerModule, effectiveDpi: pixels * 25.4 / mm, level } }
}

// Check dimensions before allocating raster memory or interpolating any SVG.
function checkGrid(code: PressCode, grid: PressGrid) {
  const side = tenths(grid?.mm)
  if (!side || !validLevel(grid.level)) throw new RangeError('grid')
  const { version, modules, total, mm, pixels, pxPerModule } = grid
  if (!Number.isInteger(version) || version < 1 || version > 40 ||
      modules !== 17 + 4 * version || total !== modules + 2 * quiet || mm !== side / 10 ||
      (pxPerModule !== Math.ceil(side * 300 / (254 * total)) &&
       pxPerModule !== Math.ceil(side * 600 / (254 * total))) ||
      pixels !== total * pxPerModule || grid.pitch !== mm / total || grid.effectiveDpi !== pixels * 25.4 / mm ||
      !(code?.bits instanceof Uint8Array) || code.bits.length !== modules * modules ||
      code.bits.some(bit => bit > 1)) throw new RangeError('grid')
  return side
}

export function pressSvg(code: PressCode, grid: PressGrid): string {
  checkGrid(code, grid)
  const { modules, total, mm } = grid
  let path = ''
  for (let y = 0; y < modules; y++) {
    const row = y * modules
    for (let x = 0; x < modules;) {
      if (!code.bits[row + x]) { x++; continue }
      const start = x++
      while (x < modules && code.bits[row + x]) x++
      const width = x - start
      path += 'M' + (start + quiet) + ' ' + (y + quiet) + 'h' + width + 'v1h-' + width + 'z'
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + mm + 'mm" height="' + mm +
    'mm" viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">' +
    '<rect width="' + total + '" height="' + total + '" fill="#fff"/><path fill="#000" d="' + path + '"/></svg>\n'
}

// PNG grayscale, one bit per pixel, MSB first. Filter byte 0 on every row.
// Build each module row just once and repeat it with no resampling.
function raster(bits: Uint8Array, { modules, total, pixels, pxPerModule: scale }: PressGrid) {
  const stride = 1 + Math.ceil(pixels / 8)
  const rows = new Uint8Array(stride * pixels)
  const line = new Uint8Array(stride)
  for (let y = 0; y < total; y++) {
    line.fill(255, 1)
    if (pixels % 8) line[stride - 1] &= 255 << (8 - pixels % 8)
    if (y >= quiet && y < modules + quiet) {
      const row = (y - quiet) * modules
      for (let x = 0; x < modules; x++) {
        if (!bits[row + x]) continue
        const start = (x + quiet) * scale
        for (let p = start; p < start + scale; p++) line[1 + (p >> 3)] &= ~(128 >> (p & 7))
      }
    }
    for (let dy = 0; dy < scale; dy++) rows.set(line, (y * scale + dy) * stride)
  }
  return rows
}

// Each checksum covers the four-byte chunk type and its data, not the length.
function crc32(bytes: Uint8Array) {
  let crc = -1
  for (const b of bytes) {
    crc ^= b
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}

export function pressPng(code: PressCode, grid: PressGrid): Uint8Array<ArrayBuffer> {
  const side = checkGrid(code, grid)
  const ihdr = new Uint8Array(13), phys = new Uint8Array(9)
  const ppm = Math.round(grid.pixels * 10000 / side)
  for (const offset of [0, 4]) {
    new DataView(ihdr.buffer).setUint32(offset, grid.pixels)
    new DataView(phys.buffer).setUint32(offset, ppm)
  }
  ihdr[8] = 1 // bit depth 1, color type 0, no interlacing
  phys[8] = 1 // pixels per metre
  const compressed = zlibSync(raster(code.bits, grid), { level: 4 })
  const chunks = [['IHDR', ihdr], ['pHYs', phys], ['IDAT', compressed], ['IEND', new Uint8Array()]] as const
  const png = new Uint8Array(8 + chunks.reduce((n, [, data]) => n + 12 + data.length, 0))
  const view = new DataView(png.buffer)
  png.set([137, 80, 78, 71, 13, 10, 26, 10])
  let pos = 8
  for (const [type, data] of chunks) {
    view.setUint32(pos, data.length)
    png.set(encoder.encode(type), pos + 4)
    png.set(data, pos + 8)
    const end = pos + 8 + data.length
    view.setUint32(end, crc32(png.subarray(pos + 4, end)))
    pos = end + 4
  }
  return png
}
