import { zlibSync } from 'fflate'
import { BatchError } from './batch'
import { lettering } from './lettering'
import type { Jig, JigPage } from './jig'

const PT = 72 / 25.4
const BLACK = '0.12', GRAY = '0.34', RULE = '0.72'
const YELLOW = '1 0.812 0.212 rg'
const encoder = new TextEncoder()
const n = (v: number) => String(+v.toFixed(4))
const serial = (v: number) => String(v).padStart(3, '0')

// Helvetica-Bold advance widths for the printable ASCII range, in thousandths
// of an em. This keeps even the longest measurements within their columns.
const widths = [
  278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,
  556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,
  975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,
  667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,
  333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,
  611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,
]

type Obj = { dictionary: string, data?: Uint8Array }
type Align = 'left' | 'center' | 'right'
type Form = { id: number, width: number, height: number }

function serialize(objects: Obj[]): Uint8Array<ArrayBuffer> {
  const chunks: Uint8Array[] = []
  let bytes = 0
  function add(value: string | Uint8Array) {
    const data = typeof value === 'string' ? encoder.encode(value) : value
    chunks.push(data)
    bytes += data.length
  }
  add('%PDF-1.7\n%')
  add(Uint8Array.of(0xe2, 0xe3, 0xcf, 0xd3, 10))
  const offsets = ['0000000000 65535 f ']
  objects.forEach(({dictionary, data}, i) => {
    offsets.push(String(bytes).padStart(10, '0') + ' 00000 n ')
    add((i + 1) + ' 0 obj\n<< ' + dictionary)
    if (data) {
      add(' /Length ' + data.length + ' /Filter /FlateDecode >>\nstream\n')
      add(data)
      add('\nendstream\n')
    } else add(' >>\n')
    add('endobj\n')
  })
  const start = bytes
  add('xref\n0 ' + offsets.length + '\n' + offsets.join('\n') + '\ntrailer\n<< /Size ' + offsets.length +
    ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n')
  const output = new Uint8Array(bytes)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.length
  }
  return output
}

// A missing-glyph box must not stand in for the Chinese instructions. These
// two simple characters have different and predictable contour counts.
function hasChinese() {
  if (typeof document === 'undefined') return false
  try {
    return lettering('口').rings.length === 2 && lettering('一').rings.length === 1
  } catch {
    return false
  }
}

function drawing(form: (label: string) => Form | undefined) {
  const out = ['q ' + PT + ' 0 0 -' + PT + ' 0 ' + n(297 * PT) + ' cm']
  const rgb = (color: string) => color === YELLOW ? color : color + ' g'
  const rect = (x: number, y: number, w: number, h: number) => [x, y, w, h].map(n).join(' ') + ' re'
  function fill(x: number, y: number, w: number, h: number, color = BLACK) {
    out.push(rgb(color) + ' ' + rect(x, y, w, h) + ' f')
  }
  function box(x: number, y: number, size: number) {
    out.push(GRAY + ' G 0.28 w ' + rect(x, y, size, size) + ' S')
  }
  function line(x: number, y: number, x2: number, y2: number, color = RULE, weight = 0.22) {
    out.push(color + ' G ' + n(weight) + ' w ' + n(x) + ' ' + n(y) + ' m ' + n(x2) + ' ' + n(y2) + ' l S')
  }
  function label(en: string, zh: string, x: number, y: number, size: number, max: number,
    align: Align = 'left', color = BLACK) {
    const shift = align === 'left' ? 0 : align === 'center' ? 0.5 : 1
    const glyph = zh ? form(zh) : undefined
    if (glyph) {
      const k = Math.min(size * 0.86 / glyph.height, max / glyph.width)
      out.push('q ' + rgb(color) + ' ' + [k, 0, 0, k, x - shift * k * glyph.width, y - k * glyph.height / 2]
        .map(n).join(' ') + ' cm /T' + glyph.id + ' Do Q')
      return
    }
    // Only fixed UI strings and validated numeric identifiers reach a literal.
    if (!/^[A-Za-z0-9 #.,:+/=-]+$/.test(en)) throw new RangeError('checklist text')
    let width = 0
    for (const char of en) width += widths[char.charCodeAt(0) - 32] / 1000
    const em = Math.min(size, max / width)
    out.push(rgb(color) + ' BT /B ' + n(em) + ' Tf 1 0 0 -1 ' + n(x - shift * em * width) + ' ' +
      n(y + em * 0.35) + ' Tm (' + en + ') Tj ET')
  }
  return { out, fill, box, line, label }
}

type Drawing = ReturnType<typeof drawing>

function notes(d: Drawing, bottom: number) {
  if (bottom >= 191) return
  d.label('Notes', '备注', 14, bottom + 10, 3.7, 28, 'left', GRAY)
  for (let y = bottom + 20; y <= 214; y += 11) d.line(14, y, 196, y)
}

// The diagram is indexed by the physical slot, never by the position in a
// filtered array. This preserves leading skips and the sparse last load.
function grid(d: Drawing, jig: Jig, page: JigPage) {
  const entries = new Map(page.slots.map(s => [s.slot, s]))
  const { columns, rows } = jig
  const x = 24, y = 86, width = 172
  const height = Math.min(128, rows * Math.max(32, 2 * width / columns))
  const w = width / columns, h = height / rows
  const check = Math.min(5, h * 0.25)
  for (let c = 0; c <= columns; c++) {
    d.line(x + c * w, y, x + c * w, y + height, c && c < columns ? RULE : GRAY)
    if (c < columns) d.label('C' + (c + 1), '', x + (c + 0.5) * w, y - 3.7, 3.5, w - 1, 'center', GRAY)
  }
  for (let r = 0; r <= rows; r++) {
    d.line(x, y + r * h, x + width, y + r * h, r && r < rows ? RULE : GRAY)
    if (r < rows) d.label('R' + (r + 1), '', x - 5.4, y + (r + 0.5) * h, 3.5, 9, 'center', GRAY)
  }
  // Heavy corner identifies the top left even on a monochrome printout.
  d.fill(x - 0.45, y - 0.45, 6.45, 0.9)
  d.fill(x - 0.45, y - 0.45, 0.9, 6.45)
  for (let i = 0; i < columns * rows; i++) {
    const left = x + i % columns * w, top = y + Math.floor(i / columns) * h
    const entry = entries.get(i + 1)
    const inset = Math.min(3.7, h / 8, w / 10)
    d.label('S' + (i + 1), '', left + inset, top + inset + check / 2,
      Math.min(3.8, h / 4), w - 3 * inset - check, 'left', GRAY)
    if (entry) {
      d.box(left + w - inset - check, top + inset, check)
      d.label('#' + (entry.index + 1), '', left + w / 2, top + h / 2 + check * 0.69,
        Math.min(21, h * 0.38), w - 3, 'center')
    } else {
      d.label('EMPTY', '空槽', left + w / 2, top + h / 2 + check * 0.69, 4, w - 3, 'center', GRAY)
    }
  }
  notes(d, y + height)
}

// Beyond 10 rows or columns, spell out each used position. Four blocks of
// 25 still give each item a five-millimetre writing line on one A4 sheet.
function list(d: Drawing, page: JigPage) {
  const count = page.slots.length
  const blocks = Math.ceil(count / 25), rows = Math.ceil(count / blocks)
  const w = (182 - (blocks - 1) * 4) / blocks
  const h = Math.min(12, 127 / rows)
  for (let block = 0; block < blocks; block++) {
    const x = 14 + block * (w + 4)
    const tab = [0.13, 0.4, 0.615, 0.785].map(f => x + w * f)
    const headings = ['#', 'S', 'R', 'C']
    headings.forEach((s, i) => d.label(s, '', tab[i], 83, 3.65, 8, 'center', GRAY))
    d.line(x, 87, x + w, 87, BLACK, 0.4)
    page.slots.slice(block * rows, block * rows + rows).forEach((slot, row) => {
      const y = 87 + h * (row + 0.5), size = Math.min(h * 0.67, 4.4)
      const values = ['#' + (slot.index + 1), slot.slot, slot.row, slot.column]
      values.forEach((v, i) => d.label(String(v), '', tab[i], y, size, i < 2 ? 10.4 : 6.9, 'center', i ? GRAY : BLACK))
      const side = Math.min(4, h * 0.61)
      d.box(x + w - 3 - side / 2, y - side / 2, side)
      d.line(x, y + h / 2, x + w, y + h / 2, RULE, 0.16)
    })
  }
  notes(d, 87 + h * rows)
}

function mm(value: number) {
  if (!Number.isFinite(value)) throw new RangeError('checklist measurement')
  return String(+value.toFixed(5))
}

function sheet(d: Drawing, jig: Jig, page: JigPage, total: number, current: number, pages: number) {
  const { fill, label, line, box } = d
  const file = serial(page.page)
  const compact = jig.columns > 10 || jig.rows > 10
  fill(14, 12, 6, 6, YELLOW)
  fill(15, 13, 1, 4)
  fill(15, 13, 4, 1)
  fill(17, 15, 2, 2)
  label('QRKiln', '', 22.5, 15, 5, 19)
  line(42, 12.8, 42, 17.2)
  label('JIG CHECKLIST', '夹具核对单', 46, 15, 3.8, 64, 'left', GRAY)
  label('PAGE', '页码', 174, 15, 3.35, 15, 'right', GRAY)
  label(current + ' / ' + pages, '', 196, 15, 3.8, 20, 'right')

  label('Load', '版号', 14, 30, 10.8, 26)
  label(file, '', 44, 30, 10.8, 24)
  label('load-' + file + '.svg', '', 70, 31.7, 4.5, 42, 'left', GRAY)
  const count = page.slots.length
  fill(118, 21.5, 26, 17.5, YELLOW)
  line(170, 23.5, 170, 37)
  const stats = [
    ['THIS LOAD', '本版件数', count],
    ['EMPTY', '空槽', jig.rows * jig.columns - count],
    ['TOTAL', '总件数', total],
  ] as const
  stats.forEach(([en, zh, value], i) => {
    label(en, zh, 131 + i * 26, 25.8, 3, 22, 'center')
    label(String(value), '', 131 + i * 26, 33.5, 6.8, 23, 'center')
  })
  line(14, 41, 196, 41, BLACK, 0.45)

  const metrics = [
    ['Jig W x H / mm', '夹具宽高', mm(jig.width) + ' x ' + mm(jig.height)],
    ['Grid C x R', '列数与行数', jig.columns + ' x ' + jig.rows],
    ['First center X / Y', '首槽中心 X / Y', mm(jig.firstX) + ' / ' + mm(jig.firstY)],
    ['Pitch X / Y', '中心距 X / Y', mm(jig.pitchX) + ' / ' + mm(jig.pitchY)],
  ] as const
  metrics.forEach(([en, zh, value], i) => {
    const x = 14 + i * 46
    label(en, zh, x, 46.8, 3.4, 43, 'left', GRAY)
    label(value, '', x, 54, 4.8, 43)
  })
  line(14, 60, 196, 60)

  fill(14, 64.5, 1.8, 6.5, YELLOW)
  if (compact) label('Slot list', '槽位清单', 18, 67.5, 5.2, 30)
  else label('Slot map', '装料图', 18, 67.5, 5.2, 30)
  label('# Data row    S Slot    R Row    C Column', '# 件号（数据行号）    S 槽号    R 行    C 列', 52, 67.6, 3.55, 99)
  label('NOT TO SCALE', '非等比例', 196, 67.6, 3.35, 40, 'right', GRAY)
  label('TOP EDGE     Origin at top left     +X right     +Y down     mm',
    '上边    左上角为原点    X 向右    Y 向下    单位毫米', 14, 75, 3.45, 111, 'left', GRAY)
  if (compact) {
    label('All unlisted slots are empty.', '未列出的槽位全部留空', 196, 75, 3.45, 68, 'right')
    list(d, page)
  } else {
    label('Load only numbered items.', '只装有件号的槽位', 196, 75, 3.45, 68, 'right')
    grid(d, jig, page)
  }

  fill(14, 220, 1.8, 6.5, YELLOW)
  label('Artwork bounds', '实际图案包围框', 18, 223.2, 5.1, 60)
  label('mm from top left of jig', '从夹具左上角量起，单位毫米', 196, 223.2, 3.7, 106, 'right', GRAY)
  const bounds = [
    ['Left X', '左边距', page.ink.x], ['Top Y', '上边距', page.ink.y],
    ['Width', '图案宽度', page.ink.width], ['Height', '图案高度', page.ink.height],
  ] as const
  bounds.forEach(([en, zh, value], i) => {
    const x = 14 + 46 * i
    label(en, zh, x, 232.5, 3.55, 40, 'left', GRAY)
    label(mm(value), '', x, 240, 5.6, 42)
  })
  line(14, 246.5, 196, 246.5, BLACK, 0.45)
  label('Check position and size after import. Some editors center the artwork.',
    '导入后请复核位置和尺寸。部分软件会将图案重新居中。', 14, 254, 4.3, 181)
  const checks = [['File name', '文件名'], ['Count and slots', '件数与槽位'], ['Position and size', '位置与尺寸']]
  checks.forEach(([en, zh], i) => {
    box(14 + i * 62, 262.5, 4.7)
    label(en, zh, 22 + i * 62, 264.9, 3.95, 49)
  })
  label('Checked by', '核对人', 14, 279, 3.6, 29, 'left', GRAY)
  line(41, 281, 105, 281, GRAY)
  label('Date', '日期', 116, 279, 3.6, 14, 'left', GRAY)
  line(130, 281, 196, 281, GRAY)
  return d.out.join('\n') + '\nQ'
}

function check(jig: Jig, pages: readonly JigPage[]) {
  if (!pages.length) throw new BatchError('empty')
  const count = pages.reduce((sum, page) => sum + page.slots.length, 0)
  if (count > 100 || pages.length > 100) throw new BatchError('tooMany', 101)
  const valid = (v: number, max: number) => Number.isInteger(v) && v >= 1 && v <= max
  if (!valid(jig.columns, 100) || !valid(jig.rows, 100)) throw new RangeError('checklist grid')
  const items = new Set<number>(), loads = new Set<number>()
  for (const page of pages) {
    if (!page.slots.length) throw new BatchError('empty')
    if (!valid(page.page, 100) || loads.has(page.page)) throw new RangeError('checklist load')
    loads.add(page.page)
    const slots = new Set<number>()
    for (const s of page.slots) {
      if (!valid(s.index + 1, 100) || items.has(s.index) ||
          !valid(s.row, jig.rows) || !valid(s.column, jig.columns) ||
          s.slot !== (s.row - 1) * jig.columns + s.column || slots.has(s.slot)) {
        throw new RangeError('checklist slot')
      }
      items.add(s.index)
      slots.add(s.slot)
    }
  }
  return count
}

/** One A4 checklist per SVG. The only data taken from a load are numeric
 * references and measurements. There is no order text or scannable art. */
export function jigProof(jig: Jig, pages: readonly JigPage[], mode: 'zh' | 'en'): Uint8Array<ArrayBuffer> {
  const count = check(jig, pages)
  const zh = mode === 'zh' && hasChinese()
  const objects: Obj[] = [
    { dictionary: '/Type /Catalog /Pages 2 0 R /Lang ' + (zh ? '(zh-CN)' : '(en)') +
      ' /ViewerPreferences << /Duplex /Simplex >>' },
    { dictionary: '' },
    { dictionary: '/Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold' },
  ]
  function stream(dictionary: string, commands: string) {
    return objects.push({ dictionary, data: zlibSync(encoder.encode(commands), { level: 4 }) })
  }
  const forms = new Map<string, Form>()
  function caption(label: string) {
    if (!zh) return
    const cached = forms.get(label)
    if (cached) return cached
    const { width, height, rings } = lettering(label)
    const outline = rings.map(ring => ring.map(([x, y], i) =>
      n(x) + ' ' + n(y) + (i ? ' l' : ' m')).join('\n') + '\nh').join('\n') + '\nf*'
    const id = stream('/Type /XObject /Subtype /Form /BBox [0 0 ' + n(width) + ' ' + n(height) +
      '] /Resources << >>', outline)
    const form = { id, width, height }
    forms.set(label, form)
    return form
  }
  const ids = pages.map((page, i) => {
    const commands = sheet(drawing(caption), jig, page, count, i + 1, pages.length)
    const id = stream('', commands)
    return objects.push({ dictionary: '/Type /Page /Parent 2 0 R /Contents ' + id + ' 0 R' })
  })
  const refs = Array.from(forms.values(), ({ id }) => '/T' + id + ' ' + id + ' 0 R').join(' ')
  objects[1].dictionary = '/Type /Pages /Count ' + ids.length + ' /Kids [' + ids.map(id => id + ' 0 R').join(' ') +
    '] /MediaBox [0 0 ' + n(210 * PT) + ' ' + n(297 * PT) + ']' +
    ' /Resources << /Font << /B 3 0 R >> /XObject << ' + refs + ' >> >>'
  return serialize(objects)
}
