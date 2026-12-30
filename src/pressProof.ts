import { zlibSync } from 'fflate'
import { lettering } from './lettering'
import type { PressCode, PressLang, PressPaper, PressPlan } from './pressTypes'

const PT = 72 / 25.4
const EDGE = 12, TOP = 38, FOOT = 28
const INK = '0.10 g', GREY = '0.33 g', YELLOW = '1 0.812 0.212 rg'
const encoder = new TextEncoder()
const num = (value: number) => String(+value.toFixed(6))
const id = (value: number) => String(value).padStart(2, '0')
const safeStem = /^[a-zA-Z][a-zA-Z0-9_-]{0,15}-[0-9]{3,4}$/

function layout({ codes, grid }: PressPlan, paper: PressPaper) {
  if (paper !== 'a4' && paper !== 'letter') throw new RangeError('paper')
  const { mm, modules, total } = grid
  if (!Number.isFinite(mm) || mm < 12 || mm > 60 || Math.abs(mm * 10 - Math.round(mm * 10)) > 1e-8) {
    throw new RangeError('mm')
  }
  if (!Number.isInteger(modules) || modules < 21 || modules > 177 || (modules - 21) % 4 ||
      total !== modules + 8) throw new RangeError('modules')
  if (!codes.length || codes.length > 100) throw new RangeError('count')
  let longest = 0
  const names = new Set<string>()
  for (const { item, bits } of codes) {
    const { stem } = item
    if (typeof stem !== 'string' || !safeStem.test(stem) || names.has(stem.toLowerCase())) {
      throw new RangeError('stem')
    }
    names.add(stem.toLowerCase())
    longest = Math.max(longest, stem.length)
    if (!(bits instanceof Uint8Array) || bits.length !== modules * modules) throw new RangeError('bits')
    for (let i = 0; i < bits.length; i++) if (bits[i] > 1) throw new RangeError('bits')
  }

  const w = paper === 'a4' ? 210 : 215.9, h = paper === 'a4' ? 297 : 279.4
  // Courier has a fixed 0.6 em advance. Allow 8 mm for the check box and
  // gutters, and at least 3 mm of type even for a 21-character filename.
  const cols = Math.min(codes.length, Math.floor((w - 2 * EDGE) / Math.max(mm + 2, 30, longest * 1.8 + 8)))
  const rows = Math.min(Math.ceil(codes.length / cols), Math.floor((h - TOP - FOOT) / (mm + 11)))
  const cw = (w - 2 * EDGE) / cols
  const ch = Math.min((h - TOP - FOOT) / rows, Math.max(mm + 21, 45))
  const em = Math.min(3.5, (cw - 8) / (0.6 * longest))
  return { w, h, cols, cw, ch, em, capacity: cols * rows }
}

// Work in integer module units. The whole white square (including all four
// quiet zones) gets one transform. Paint touching runs in a single fill so
// antialiasing cannot introduce white seams between adjacent dark cells.
function drawCode(out: string[], bits: Uint8Array, side: number, mm: number, left: number, top: number) {
  const total = side + 8
  const pitch = String(+(mm / total).toFixed(11))
  out.push('q ' + pitch + ' 0 0 ' + pitch + ' ' + num(left) + ' ' + num(top) + ' cm',
    '1 g 0 0 ' + total + ' ' + total + ' re f', '0 g')
  for (let r = 0; r < side; r++) {
    let c = 0
    while (c < side) {
      if (!bits[r * side + c]) { c++; continue }
      const start = c++
      while (c < side && bits[r * side + c]) c++
      out.push((start + 4) + ' ' + (r + 4) + ' ' + (c - start) + ' 1 re')
    }
  }
  out.push('f', 'Q')
}

interface ObjectDef { header: string, body?: Uint8Array }

function writePDF(objects: ObjectDef[]): Uint8Array<ArrayBuffer> {
  let length = 0
  const offsets = ['0000000000 65535 f ']
  const chunks: Uint8Array[] = []
  function put(s: string | Uint8Array) {
    const chunk = typeof s === 'string' ? encoder.encode(s) : s
    chunks.push(chunk)
    length += chunk.length
  }
  put('%PDF-1.7\n%')
  put(Uint8Array.of(226, 227, 207, 211, 10))
  objects.forEach(({ header, body }, i) => {
    offsets.push(String(length).padStart(10, '0') + ' 00000 n ')
    put((i + 1) + ' 0 obj\n<< ' + header)
    if (body) {
      put(' /Filter /FlateDecode /Length ' + body.length + ' >>\nstream\n')
      put(body)
      put('\nendstream\n')
    } else put(' >>\n')
    put('endobj\n')
  })
  const start = length
  put('xref\n0 ' + offsets.length + '\n' + offsets.join('\n') +
    '\ntrailer\n<< /Root 1 0 R /Size ' + offsets.length + ' >>\nstartxref\n' + start + '\n%%EOF\n')
  const result = new Uint8Array(length)
  let at = 0
  for (const chunk of chunks) {
    result.set(chunk, at)
    at += chunk.length
  }
  return result
}

// Canvas is optional. Distinguish real CJK glyphs from identical missing
// character boxes before using locally shaped Chinese headings.
function canOutline() {
  if (typeof document === 'undefined') return false
  try {
    return lettering('口').rings.length === 2 && lettering('一').rings.length === 1
  } catch {
    return false
  }
}

interface Outline { ref: number, width: number, height: number }

function pageTools(out: string[], glyph: (text: string) => Outline | undefined) {
  function rect(x: number, y: number, w: number, h: number, ink: string) {
    out.push(ink + ' ' + [x, y, w, h].map(num).join(' ') + ' re f')
  }
  function line(x: number, y: number, endX: number, endY: number, tone = 0.78, width = 0.17) {
    out.push(tone + ' G ' + width + ' w ' + num(x) + ' ' + num(y) + ' m ' + num(endX) + ' ' + num(endY) + ' l S')
  }
  function type(text: string, x: number, y: number, em: number, font: 'R' | 'B' | 'M' = 'B', ink = INK) {
    // Only fixed ASCII, numbers and validated basenames enter PDF literals.
    if (!/^[A-Za-z0-9 .,/%_+-]+$/.test(text)) throw new RangeError('text')
    out.push(ink + ' BT /' + font + ' ' + num(em) + ' Tf 1 0 0 -1 ' +
      num(x) + ' ' + num(y + em * 0.35) + ' Tm (' + text + ') Tj ET')
  }
  function title(en: string, zh: string, x: number, y: number, em: number, max: number, ink = INK) {
    const shape = glyph(zh)
    if (!shape) return type(en, x, y, em, 'B', ink)
    const scale = Math.min(em * 0.84 / shape.height, max / shape.width)
    out.push('q ' + ink + ' ' + [scale, 0, 0, scale, x, y - scale * shape.height / 2].map(num).join(' ') +
      ' cm /T' + shape.ref + ' Do Q')
  }
  return { out, rect, line, type, title }
}

type Page = ReturnType<typeof pageTools>
type Layout = ReturnType<typeof layout>

function heading(d: Page, right: number, paper: PressPaper, mm: number, page: number, pages: number,
  first: number, last: number, total: number) {
  const { rect, line, type, title } = d
  rect(EDGE, 10.5, 6, 6, YELLOW)
  rect(13, 11.5, 1, 4, INK)
  rect(13, 11.5, 4, 1, INK)
  rect(15, 13.5, 2, 2, INK)
  type('QRKiln', 20.5, 13.6, 5)
  line(40, 11.5, 40, 15.7, 0.55)
  type('PRESS', 44, 13.7, 3.8)
  type(paper === 'a4' ? 'A4  /  210 x 297 mm' : 'US LETTER  /  215.9 x 279.4 mm', 69, 13.6, 3.4, 'R', GREY)
  title('PAGE', '页码', right - 38, 13.6, 3.35, 12, GREY)
  const counter = id(page) + ' / ' + id(pages)
  type(counter, right - counter.length * 2.4, 13.6, 4, 'M')

  title('Scan proof', '扫码校样', EDGE, 26.7, 9.6, 54)
  title('SIDE WITH MARGIN', '含白边边长', 69, 23.3, 3.1, 38, GREY)
  type(mm.toFixed(1) + ' mm', 69, 30, 5.2)
  title('ROWS / TOTAL', '数据行号与总数', 109, 23.3, 3.1, 40, GREY)
  type((first === last ? String(first) : first + '-' + last) + ' / ' + total, 109, 30, 4.7)
  rect(right - 44, 20.4, 44, 13.3, YELLOW)
  type('100%', right - 41.3, 27, 6.8)
  title('PRINT SIZE', '原大打印', right - 22, 27.1, 3.25, 20)
  line(EDGE, TOP, right, TOP, 0.1, 0.45)
}

function footer(d: Page, right: number, y: number) {
  const { title, type, line } = d
  line(EDGE, y, right, y, 0.1, 0.45)
  title('Print at 100% with page fitting off. Check the 20 mm scale.',
    '按原大打印，关闭适应页面。请用直尺核对右侧的二十毫米标尺。', EDGE, y + 6, 3.8, 133)
  title('Scan each code on a device. Tick only after checking its destination.',
    '请逐个用设备扫码，确认打开的内容正确后再勾选。', EDGE, y + 12.6, 3.5, 133, GREY)
  const x = right - 20
  type('20 mm', x + 4.2, y + 5.2, 3.55)
  line(x, y + 14, right, y + 14, 0, 0.24)
  for (let i = 0; i <= 20; i++) {
    const height = i % 10 === 0 ? 4.8 : i % 5 === 0 ? 3.3 : 1.7
    line(x + i, y + 14 - height, x + i, y + 14, 0, i % 5 ? 0.14 : 0.23)
  }
}

function contacts(d: Page, spec: Layout, codes: readonly PressCode[], mm: number, modules: number) {
  const { cw, ch, cols, w, h, em } = spec
  const { line, type, title, out } = d
  const bottom = TOP + Math.ceil(codes.length / cols) * ch
  codes.forEach(({ item, bits }, i) => {
    const col = i % cols, row = Math.floor(i / cols)
    const x = EDGE + col * cw, y = TOP + row * ch
    if (row && !col) line(EDGE, y, w - EDGE, y)
    if (col) line(x, y + 2, x, y + ch - 2)
    const top = y + (ch - mm - 6.5) / 2
    drawCode(out, bits, modules, mm, x + (cw - mm) / 2, top)

    const baseline = top + mm + 4.5
    const checkX = x + (cw - 5.2 - em * 0.6 * item.stem.length) / 2
    out.push('0.28 G 0.24 w ' + num(checkX) + ' ' + num(baseline - 1.8) + ' 3.6 3.6 re S')
    type(item.stem, checkX + 5.2, baseline, em, 'M')
  })
  if (bottom < h - FOOT - 24) {
    line(EDGE, bottom, w - EDGE, bottom, 0.48, 0.2)
    title('Review notes', '核对记录', EDGE, bottom + 7.5, 3.7, 45, GREY)
    for (let y = bottom + 18; y <= h - FOOT - 5; y += 11) line(EDGE, y, w - EDGE, y, 0.84)
  }
}

/** Actual-size contact sheet. Only the inner matrix and safe filename are
 * read from each code. URLs remain scannable but are never stored as text,
 * annotations, file metadata, or destination links. */
export function pressProof(plan: PressPlan, paper: PressPaper, lang: PressLang): Uint8Array<ArrayBuffer> {
  const { codes, grid } = plan
  const spec = layout(plan, paper)
  const { w, h, capacity } = spec
  const zh = lang === 'zh' && canOutline()
  const pages = Math.ceil(codes.length / capacity)
  const objects: ObjectDef[] = [
    { header: '/Type /Catalog /Pages 2 0 R /Lang ' + (zh ? '(zh-CN)' : '(en)') +
      ' /ViewerPreferences << /PrintScaling /None /Duplex /Simplex >>' },
    { header: '' },
    { header: '/Type /Font /Subtype /Type1 /BaseFont /Helvetica' },
    { header: '/Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold' },
    { header: '/Type /Font /Subtype /Type1 /BaseFont /Courier-Bold' },
  ]
  function stream(header: string, drawing: string) {
    return objects.push({ header, body: zlibSync(encoder.encode(drawing), { level: 4 }) })
  }
  const labels = new Map<string, Outline>()
  function glyph(text: string) {
    if (!zh) return
    const cached = labels.get(text)
    if (cached) return cached
    const { width, height, rings } = lettering(text)
    const path = rings.map(points => points.map(([x, y], i) =>
      num(x) + ' ' + num(y) + (i ? ' l' : ' m')).join('\n') + '\nh').join('\n') + '\nf*'
    const ref = stream('/Type /XObject /Subtype /Form /BBox [0 0 ' + num(width) + ' ' + num(height) +
      '] /Resources << >>', path)
    const entry = { ref, width, height }
    labels.set(text, entry)
    return entry
  }
  const kids: string[] = []
  for (let i = 0; i < pages; i++) {
    const first = i * capacity
    const group = codes.slice(first, first + capacity)
    const out = ['q ' + PT + ' 0 0 -' + PT + ' 0 ' + num(h * PT) + ' cm']
    const d = pageTools(out, glyph)
    heading(d, w - EDGE, paper, grid.mm, i + 1, pages, first + 1, first + group.length, codes.length)
    contacts(d, spec, group, grid.mm, grid.modules)
    footer(d, w - EDGE, h - FOOT)
    out.push('Q')
    const contents = stream('', out.join('\n'))
    const page = objects.push({ header: '/Type /Page /Parent 2 0 R /Contents ' + contents + ' 0 R' })
    kids.push(page + ' 0 R')
  }
  const refs = Array.from(labels.values(), ({ ref }) => '/T' + ref + ' ' + ref + ' 0 R').join(' ')
  objects[1].header = '/Type /Pages /Count ' + pages + ' /Kids [' + kids.join(' ') + ']' +
    ' /MediaBox [0 0 ' + num(w * PT) + ' ' + num(h * PT) + ']' +
    ' /Resources << /Font << /R 3 0 R /B 4 0 R /M 5 0 R >> /XObject << ' + refs + ' >> >>'
  return writePDF(objects)
}
