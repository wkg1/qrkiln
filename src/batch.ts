import type { Job } from './types'

const MAX_JOBS = 100
type BatchCode =
  | 'empty' | 'tooMany' | 'csv' | 'columns' | 'header' | 'missingPayload'
  | 'placeholder' | 'numbers' | 'bed' | 'tooLarge'

/** Never include payloads in diagnostics. Row is the one-based physical start
 * of a record, or the one-based part number for placement errors. */
export class BatchError extends Error {
  readonly code: BatchCode
  readonly row: number

  constructor(code: BatchCode, row = 0) {
    super(code)
    this.name = 'BatchError'
    this.code = code
    this.row = row
  }
}

const payloadNames = new Set([
  'payload', 'content', 'data', 'url', 'uri', 'link', 'text', 'value', 'href',
  'address', 'website', 'destination', 'target', 'qr', 'qrcode', 'qrdata',
  'qrtext', 'qrcontent', 'qrpayload', 'targeturl', 'qrurl', 'qrcodedata', 'qrcodeurl',
  'qrcodecontent', '内容', '数据', '链接', '网址',
  '地址', '网站', '文本', '二维码', '二维码内容', '二维码链接', '二维码数据',
  '二维码网址', '目标链接', '目标网址', '编码内容', '载荷', '連結', '網址', '內容',
  '二維碼內容', '二維碼連結', '二維碼網址', '資料', '連接',
])
const labelNames = new Set([
  'label', 'name', 'title', 'caption', 'tag', 'id', 'number', 'serial', 'display',
  'displayname', 'displaytext', 'tagname', 'labeltext', 'description', 'note',
  '标签', '名称', '标题', '编号',
  '序号', '名字', '备注', '说明', '标识', '文字', '标注', '显示文字', '显示名称',
  '标签文字', '標籤', '名稱', '編號', '標題', '備註', '序號', '顯示文字',
])

function heading(cell: string) {
  const key = cell.trim().toLowerCase().replace(/[ _-]/g, '')
  if (payloadNames.has(key)) return 'payload'
  if (labelNames.has(key)) return 'label'
}

// A tab outside quoted text wins over commas, so pasting a spreadsheet
// containing commas in a name or address still produces two fields.
function separator(source: string) {
  const nonblank = source.search(/\S/u)
  if (nonblank < 0) throw new BatchError('empty')
  const start = Math.max(source.lastIndexOf('\n', nonblank), source.lastIndexOf('\r', nonblank)) + 1
  let quoted = false
  for (let i = start; i < source.length; i++) {
    const c = source[i]
    if (c === '"') quoted = !quoted // doubled quotes have no net effect
    if (quoted) continue
    if (c === '\t') return '\t'
    if (c === '\r' || c === '\n') break
  }
  return ','
}

/** Stream records, preserving CR/LF and whitespace inside quoted QR data. */
function* records(source: string) {
  const sep = separator(source)
  let line = 1
  let i = 0
  const newline = () => source[i] === '\r' || source[i] === '\n'
  const nextLine = () => {
    if (source[i] === '\r' && source[i + 1] === '\n') i++
    i++
    line++
  }
  while (i < source.length) {
    const row = line
    const start = i
    const cells: string[] = []
    // Skip only blank physical lines. A row such as ",Label" is a data error.
    while (i < source.length && !newline() && /\s/u.test(source[i]!)) i++
    if (newline() || i === source.length) {
      nextLine()
      continue
    }
    i = start
    for (;;) {
      if (cells.length === 2) throw new BatchError('columns', row)
      while (source[i] === ' ') i++
      if (source[i] === '"') {
        const begin = ++i
        while (i < source.length) {
          if (source[i] === '"') {
            if (source[i + 1] !== '"') break
            i += 2
          } else if (newline()) nextLine()
          else i++
        }
        if (i === source.length) throw new BatchError('csv', row)
        cells.push(source.slice(begin, i).replace(/""/g, '"'))
        i++
        while (source[i] === ' ') i++
        if (i < source.length && !newline() && source[i] !== sep) throw new BatchError('csv', row)
      } else {
        const begin = i
        while (i < source.length && source[i] !== sep && !newline()) {
          if (source[i] === '"') throw new BatchError('csv', row)
          if (source[i] === '\t') throw new BatchError('columns', row)
          i++
        }
        cells.push(source.slice(begin, i).trim())
      }
      if (source[i] !== sep) break
      i++
    }
    if (i < source.length) nextLine()
    yield { row, cells }
  }
}

/** Headerless data is always payload[,label]. No URL guessing or truncation. */
export function parseList(raw: string): Job[] {
  const jobs: Job[] = []
  let columns = 0
  let payloadColumn = 0
  for (const { row, cells } of records(raw.replace(/^\uFEFF/, ''))) {
    if (!columns) {
      columns = cells.length
      const first = heading(cells[0]!)
      const second = columns === 2 ? heading(cells[1]!) : undefined
      if (columns === 1 && first === 'payload') continue
      // Reject incomplete or conflicting headers that might swap label and
      // payload. A headerless first row such as "https://a,Name" stays data.
      if (columns === 2 && (first || second === 'payload')) {
        if (!first || !second || first === second) throw new BatchError('header', row)
        payloadColumn = first === 'payload' ? 0 : 1
        continue
      }
    }
    if (columns !== cells.length) throw new BatchError('columns', row)
    if (jobs.length >= MAX_JOBS) throw new BatchError('tooMany', row)
    const payload = cells[payloadColumn]!
    if (!payload.trim()) throw new BatchError('missingPayload', row)
    jobs.push({ payload, label: cells[1 - payloadColumn] ?? '' })
  }
  if (!jobs.length) throw new BatchError('empty')
  return jobs
}

/** Replace every literal {n}; numbering must differentiate the QR data itself. */
export function series(pattern: string, labelPattern: string, start: number, count: number, pad: number): Job[] {
  if (!pattern.includes('{n}')) throw new BatchError('placeholder')
  if (![start, count, pad].every(Number.isSafeInteger) || start < 0 || count < 1 ||
      pad < 0 || pad > 16 || start > Number.MAX_SAFE_INTEGER - (count - 1)) {
    throw new BatchError('numbers')
  }
  if (count > MAX_JOBS) throw new BatchError('tooMany')
  return Array.from({ length: count }, (_, i) => {
    const n = String(start + i).padStart(pad, '0')
    return { payload: pattern.replaceAll('{n}', n), label: labelPattern.replaceAll('{n}', n) }
  })
}

interface Size { width: number, height: number }
interface Part extends Size { index: number }
interface Placement { index: number, x: number, y: number }
interface Rect { x: number, y: number, right: number, top: number }
interface Sheet { free: Rect[], placements: Placement[] }

// Keep maximal empty rectangles. They may overlap: each placement must
// therefore be removed from *every* free rectangle that it intersects.
function subtract(free: Rect[], used: Rect, eps: number) {
  const next: Rect[] = []
  for (const r of free) {
    if (r.right <= used.x + eps || r.top <= used.y + eps ||
        r.x >= used.right - eps || r.y >= used.top - eps) {
      next.push(r)
      continue
    }
    if (r.x < used.x - eps) next.push({ ...r, right: used.x })
    if (r.y < used.y - eps) next.push({ ...r, top: used.y })
    if (r.right > used.right + eps) next.push({ ...r, x: used.right })
    if (r.top > used.top + eps) next.push({ ...r, y: used.top })
  }
  const contains = (a: Rect, b: Rect) =>
    a.x <= b.x && a.y <= b.y && a.right >= b.right && a.top >= b.top
  return next.filter((r, i) => !next.some((other, j) =>
    i !== j && contains(other, r) && (j < i || !contains(r, other))))
}

function pack(parts: Part[], bounds: Rect, eps: number, tight: boolean) {
  const sheets: Sheet[] = []
  for (const { index, width, height } of parts) {
    for (let s = 0; ; s++) {
      if (s === sheets.length) sheets.push({ free: [bounds], placements: [] })
      const sheet = sheets[s]!
      let best: Rect | undefined
      let bestScore = Infinity
      for (const r of sheet.free) {
        const dx = r.right - r.x - width
        const dy = r.top - r.y - height
        if (dx < -eps || dy < -eps) continue
        const score = tight ? Math.min(dx, dy) : 0
        if (!best || score < bestScore ||
            (score === bestScore && (r.y < best.y || (r.y === best.y && r.x < best.x)))) {
          best = r
          bestScore = score
        }
      }
      if (!best) {
        if (!sheet.placements.length) throw new BatchError('tooLarge', index + 1)
        continue
      }
      const { x, y } = best
      sheet.placements.push({ index, x, y })
      sheet.free = subtract(sheet.free, { x, y, right: x + width, top: y + height }, eps)
      break
    }
  }
  return sheets.map(s => s.placements)
}

/** Lower-left origins in mm, with no rotation. Reserve the gap on the top
 * and right of each part, extending the packing area by that gap on those
 * two sides so that only the requested margin is needed at the bed edges. */
export function layout(items: Size[], width: number, height: number, gap: number, margin: number): Placement[][] {
  if (![width, height, gap, margin].every(Number.isFinite) || margin < 0 || gap < 0 ||
      width <= 2 * margin || height <= 2 * margin || !Number.isFinite(Math.max(width, height) + gap)) {
    throw new BatchError('bed')
  }
  // Beyond the longest bed dimension any gap forces one object per bed.
  // Capping it keeps comparison tolerances independent of oversized inputs.
  gap = Math.min(gap, Math.max(width, height))
  let eps = 64 * Number.EPSILON * Math.max(width, height)
  const bounds = { x: margin, y: margin, right: width - margin + gap, top: height - margin + gap }
  const parts = items.map(({ width: w, height: h }, index) => {
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 ||
        w > width - 2 * margin + eps || h > height - 2 * margin + eps ||
        margin + w + gap === margin || margin + h + gap === margin) {
      throw new BatchError('tooLarge', index + 1)
    }
    eps = Math.min(eps, (w + gap) / 4, (h + gap) / 4)
    return { index, width: w + gap, height: h + gap }
  })
  // Preserve input order if possible. For mixed sizes, try two more
  // deterministic insertion orders only if they could save a print run.
  let result = pack(parts, bounds, eps, false)
  if (result.length <= 1 || parts.every(p =>
    p.width === parts[0]!.width && p.height === parts[0]!.height)) return result
  const alternate = [
    (a: Part, b: Part) => b.height - a.height || b.width - a.width,
    (a: Part, b: Part) => b.width * b.height - a.width * a.height,
  ]
  for (const compare of alternate) {
    const candidate = pack([...parts].sort(compare), bounds, eps, true)
    if (candidate.length < result.length) result = candidate
    if (result.length === 1) break
  }
  return result
}
