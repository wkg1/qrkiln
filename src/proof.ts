import { zlibSync } from 'fflate'
import { BatchError } from './batch'
import { alphaRings } from './lettering'
import { PlanError } from './plan'
import type { Plan, Ring } from './types'

export interface ProofOptions {
  lang: 'en' | 'zh'
  shop: string
  reference: string
  currency: 'CNY' | 'USD' | 'EUR' | 'GBP'
  unit: number
  shipping: number
  showPrice: boolean
}

const PT = 72 / 25.4
const EM = 88
const LEFT = 14, RIGHT = 196, WIDTH = RIGHT - LEFT, ART_BOTTOM = 261
const BLACK = '#20211e', GRAY = '#565955', RULE = '#d6d8d3', YELLOW = '#ffcf36'
const encoder = new TextEncoder()

function field(value: string, name: 'shop' | 'reference', limit: number) {
  const text = value.trim().normalize('NFC')
  if (text.length > limit * 2 || Array.from(text).length > limit ||
      /[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/.test(text)) {
    throw new RangeError(name)
  }
  return text
}

// Round away only floating-point noise. Extra decimal places are rejected
// so the displayed unit price always adds up to the displayed total.
function cents(amount: number) {
  const minor = Math.round(amount * 100)
  if (!Number.isFinite(amount) || amount < 0 || amount > 9999999.99 ||
      Math.abs(minor - amount * 100) > 4 * Number.EPSILON * Math.max(1, minor)) throw new RangeError('price')
  return minor
}

function prices(options: ProofOptions, count: number) {
  if (options.showPrice !== true) return null
  const { currency } = options
  if (!['CNY', 'USD', 'EUR', 'GBP'].includes(currency)) throw new RangeError('price')
  const unit = cents(options.unit), shipping = cents(options.shipping)
  return [unit, shipping, unit * count + shipping].map(value => {
    const whole = String(Math.floor(value / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    return currency + ' ' + whole + '.' + String(value % 100).padStart(2, '0')
  })
}

function num(x: number) {
  if (!Number.isFinite(x)) throw new RangeError('geometry')
  return String(Math.round(x * 10000) / 10000)
}

function rgb(hex: string) {
  if (!/^#[a-f0-9]{6}$/i.test(hex)) throw new RangeError('color')
  return [1, 3, 5].map(i => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ') + ' rg'
}

function outline(rings: Ring[]) {
  const path: string[] = []
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i]
      path.push(num(x) + ' ' + num(y) + (i ? ' l' : ' m'))
    }
    path.push('h')
  }
  return path.join('\n')
}

interface PDFObject { dictionary: string, data?: Uint8Array }

function serialize(objects: PDFObject[]): Uint8Array<ArrayBuffer> {
  const chunks: Uint8Array[] = []
  let length = 0
  function append(data: string | Uint8Array) {
    const chunk = typeof data === 'string' ? encoder.encode(data) : data
    length += chunk.length
    chunks.push(chunk)
  }
  append('%PDF-1.7\n%')
  append(Uint8Array.of(0xe2, 0xe3, 0xcf, 0xd3, 10))
  const xref = ['0000000000 65535 f ']
  objects.forEach(({ dictionary, data }, i) => {
    xref.push(String(length).padStart(10, '0') + ' 00000 n ')
    append((i + 1) + ' 0 obj\n<< ' + dictionary)
    if (data) {
      append(' /Length ' + data.length + ' /Filter /FlateDecode >>\nstream\n')
      append(data)
      append('\nendstream\n')
    } else append(' >>\n')
    append('endobj\n')
  })
  const start = length
  append('xref\n0 ' + xref.length + '\n' + xref.join('\n') + '\ntrailer\n<< /Root 1 0 R /Size ' +
    xref.length + ' >>\nstartxref\n' + start + '\n%%EOF\n')
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

// All names, identifiers and translated text pass through the device font
// shaper, never a PDF string literal. Reuse each vector caption across pages.
function lettering(canvas: HTMLCanvasElement, text: string, weight: number) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new PlanError('font')
  const font = weight + ' ' + EM +
    'px "Manrope","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'
  ctx.font = font
  const m = ctx.measureText(text)
  const x = 4 + Math.ceil(Math.max(0, m.actualBoundingBoxLeft))
  const y = 4 + Math.ceil(Math.max(0, m.actualBoundingBoxAscent))
  const w = x + 5 + Math.ceil(Math.max(m.width, m.actualBoundingBoxRight))
  const h = y + 5 + Math.ceil(Math.max(0, m.actualBoundingBoxDescent))
  if (w > 8192 || h > 512) throw new PlanError('font')
  canvas.width = w
  canvas.height = h
  ctx.font = font
  ctx.fillText(text, x, y)
  const rings = alphaRings(ctx.getImageData(0, 0, w, h).data, w, h)
  if (!rings.length) throw new PlanError('font')
  const commands = outline(rings) + '\nf*'
  return { w, h, commands }
}

function grid(count: number, height: number) {
  const columns = count === 1 ? 1 : count <= 4 ? 2 : 3
  const rows = Math.ceil(count / columns)
  const w = WIDTH / columns, h = height / rows
  const scale = (plan: Plan) => Math.min((w - 12) / plan.width, (h - 22) / plan.height)
  return { rows, h, scale }
}

// Balance the final sheets and allow more space for dense codes. A proof
// scales each preview to its cell; printed dimensions always use the model.
function paginate(plans: Plan[], height: number) {
  const pages: Plan[][] = []
  for (let i = 0; i < plans.length;) {
    const remaining = plans.length - i
    let count = Math.ceil(remaining / Math.ceil(remaining / 9))
    while (count > 1) {
      const { scale } = grid(count, height)
      if (plans.slice(i, i + count).every(p => scale(p) * p.qr.pitch >= 0.6)) break
      count--
    }
    pages.push(plans.slice(i, i + count))
    i += count
  }
  return pages
}

/** A4 customer review, distinct from the real-size cutting sheets.
 * Requires a browser canvas or the offline tools/canvas.ts adapter. */
export function proofSheet(plans: Plan[], options: ProofOptions): Uint8Array<ArrayBuffer> {
  if (!plans.length) throw new BatchError('empty')
  if (plans.length > 100) throw new BatchError('tooMany', 101)
  const shop = field(options.shop, 'shop', 36)
  const reference = field(options.reference, 'reference', 24)
  const amounts = prices(options, plans.length)
  const zh = options.lang === 'zh'
  const shapes = zh
    ? { keytag: '钥匙牌', tile: '方牌', arch: '拱牌', disc: '圆牌' }
    : { keytag: 'Key tag', tile: 'Tile', arch: 'Arch', disc: 'Disc' }
  const headingY = shop || reference ? 29 : 14
  const artY = headingY + (amounts ? 46 : 23)
  const pages = paginate(plans, ART_BOTTOM - artY)
  const objects: PDFObject[] = [
    { dictionary: '/Type /Catalog /Pages 2 0 R /Lang ' + (zh ? '(zh-CN)' : '(en)') },
    { dictionary: '' }, // Fill the page tree after assigning form object IDs.
    { dictionary: '/Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold' },
  ]
  function stream(dictionary: string, commands: string) {
    return objects.push({ dictionary, data: zlibSync(encoder.encode(commands), { level: 4 }) })
  }
  const canvas = document.createElement('canvas')
  const captions = new Map<string, { id: number, w: number, h: number }>()
  const ids: number[] = []
  let serial = 0
  pages.forEach((page, pageIndex) => {
    const out = ['q ' + PT + ' 0 0 -' + PT + ' 0 ' + num(297 * PT) + ' cm']
    function rect(x: number, y: number, w: number, h: number, color: string) {
      out.push(rgb(color), [x, y, w, h].map(num).join(' ') + ' re f')
    }
    function text(s: string, x: number, y: number, size: number, max: number,
      align: 'left' | 'center' | 'right' = 'left', weight = 700, color = BLACK) {
      const key = weight + ':' + s
      let form = captions.get(key)
      if (!form) {
        const { w, h, commands } = lettering(canvas, s, weight)
        const id = stream('/Type /XObject /Subtype /Form /BBox [0 0 ' + w + ' ' + h +
          '] /Resources << >>', commands)
        form = { id, w, h }
        captions.set(key, form)
      }
      const scale = Math.min(size / EM, max / form.w)
      const left = x - scale * form.w * (align === 'left' ? 0 : align === 'center' ? 0.5 : 1)
      out.push('q ' + rgb(color), [scale, 0, 0, scale, left, y - scale * form.h / 2]
        .map(num).join(' ') + ' cm /T' + form.id + ' Do Q')
    }

    if (shop || reference) {
      rect(LEFT, 12, 2, 6.5, YELLOW)
      if (shop) text(shop, 19, 15.25, 5.6, reference ? 98 : 176, 'left', 800)
      if (reference) text((zh ? '编号  ' : 'Ref.  ') + reference, shop ? RIGHT : 19, 15.25, 4,
        shop ? 75 : 172, shop ? 'right' : 'left', 650)
      rect(LEFT, 22.5, WIDTH, 0.42, BLACK)
    }
    text(zh ? '订单校样单' : 'Order proof', LEFT, headingY + 5, 11.6, 132, 'left', 800)
    text(zh ? '仅供确认，图示并非实物比例。' : 'For review only. Artwork is not to scale.',
      LEFT, headingY + 15.4, 3.95, 132, 'left', 550, GRAY)
    rect(149, headingY, 47, 18, YELLOW)
    text(zh ? '共 ' + plans.length + ' 件' : plans.length + (plans.length === 1 ? ' item' : ' items'),
      172.5, headingY + 9, 6.2, 41, 'center', 800)

    if (amounts) {
      const labels = zh ? ['单价', '运费', '合计'] : ['Unit price', 'Shipping', 'Order total']
      const y = headingY + 23
      rect(LEFT, y, 116, 19, '#f2f3f0')
      rect(72, y + 4, 0.2, 11, '#c4c7c1')
      rect(130, y, 66, 19, BLACK)
      amounts.forEach((amount, i) => {
        const x = 19 + i * 58
        text(labels[i], x, y + 5.4, 3.4, 46, 'left', 700, i === 2 ? '#ffffff' : GRAY)
        // Only a whitelisted currency and formatted decimal digits reach Tj.
        const size = Math.min(i === 2 ? 6.1 : 5.3, (i === 2 ? 56 : 48) / (amount.length * 0.56 + 0.3))
        out.push(rgb(i === 2 ? YELLOW : BLACK), 'BT /B ' + num(size) +
          ' Tf 1 0 0 -1 ' + x + ' ' + num(y + 12.8 + size * 0.35) + ' Tm (' + amount + ') Tj ET')
      })
    }

    const { h, rows, scale } = grid(page.length, ART_BOTTOM - artY)
    let start = 0
    for (let r = 0; r < rows; r++) {
      // Distribute spare cells across rows rather than showing empty slots.
      const columns = Math.ceil((page.length - r) / rows)
      const row = page.slice(start, start + columns)
      start += columns
      const w = WIDTH / columns, y = artY + r * h
      const tallest = Math.max(...row.map(p => p.height * scale(p)))
      const captionY = y + (h + tallest) / 2 - 0.2
      if (r) rect(LEFT + 2, y, WIDTH - 4, 0.16, RULE)
      for (let c = 1; c < columns; c++) {
        const top = r === 0 ? 3 : 0, bottom = r === rows - 1 ? 3 : 0
        rect(LEFT + c * w, y + top, 0.16, h - top - bottom, RULE)
      }
      row.forEach((p, i) => {
        const cx = LEFT + (i + 0.5) * w
        const k = scale(p)
        const x0 = cx - p.width * k / 2, y0 = y + (h - 12 - p.height * k) / 2
        out.push('q ' + [k, 0, 0, k, x0, y0].map(num).join(' ') + ' cm',
          '0.62 G ' + num(0.1 / k) + ' w 1 j', rgb(p.paper), outline(p.body), 'B*',
          rgb(p.ink), outline(p.marks), 'f*', 'Q')
        const number = String(++serial).padStart(2, '0')
        const dims = [p.width, p.height, p.base + p.relief].map(n => +n.toFixed(2)).join(' × ') + ' mm'
        text('#' + number + '    ' + shapes[p.shape], cx, captionY, rows === 1 ? 4.35 : 3.85, w - 5, 'center', 800)
        text(dims, cx, captionY + 5.85, rows === 1 ? 3.9 : 3.35, w - 5, 'center', 600, GRAY)
      })
    }
    rect(LEFT, 266, WIDTH, 0.42, BLACK)
    text(zh ? '请逐一扫码，核对文字、形状和尺寸。' : 'Scan each code and check the lettering, shape and size.',
      LEFT, 274, 4, 145, 'left', 750)
    text(zh ? '尺寸依次为宽、高、厚。如需修改，请注明对应序号。' :
      'Dimensions show width × height × thickness. For changes, quote the item number.',
      LEFT, 281.2, 3.35, 148, 'left', 550, GRAY)
    text(zh ? '第 ' + (pageIndex + 1) + ' 页，共 ' + pages.length + ' 页' :
      'Page ' + (pageIndex + 1) + ' of ' + pages.length, RIGHT, 277.5, 3.8, 32, 'right', 800)
    out.push('Q')
    const contents = stream('', out.join('\n'))
    ids.push(objects.push({ dictionary: '/Type /Page /Parent 2 0 R /Contents ' + contents + ' 0 R' }))
  })
  const refs = Array.from(captions.values(), ({ id }) => '/T' + id + ' ' + id + ' 0 R').join(' ')
  objects[1].dictionary = '/Type /Pages /Count ' + ids.length + ' /Kids [' + ids.map(i => i + ' 0 R').join(' ') +
    '] /MediaBox [0 0 ' + num(210 * PT) + ' ' + num(297 * PT) + ']' +
    ' /Resources << /Font << /B 3 0 R >> /XObject << ' + refs + ' >> >>'
  return serialize(objects)
}
