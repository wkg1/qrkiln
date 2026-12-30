import { pathData } from './art'
import type { Plan } from './types'

/** Millimetres from the top left, increasing right and down. */
export type Jig = {
  width: number, height: number, firstX: number, firstY: number,
  pitchX: number, pitchY: number, columns: number, rows: number, skip: number
}
export const defaultJig: Jig = Object.freeze({
  width: 180, height: 180, firstX: 30, firstY: 30,
  pitchX: 60, pitchY: 60, columns: 3, rows: 3, skip: 0,
})

export type JigBounds = { x: number, y: number, width: number, height: number }
/** Only index is zero-based, for direct lookup in the original plans. */
export type JigSlot = JigBounds & {
  index: number, slot: number, row: number, column: number, cx: number, cy: number
}
export type JigPage = { page: number, width: number, height: number, slots: JigSlot[], ink: JigBounds }
export type JigCode = 'count' | 'size' | 'origin' | 'pitch' | 'grid' | 'skip' |
  'overlapX' | 'overlapY' | 'boundsX' | 'boundsY' | 'geometry'

export class JigError extends RangeError {
  constructor(readonly code: JigCode) { super(code) }
}

const integer = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
const round = (n: number) => +n.toFixed(5)
const eps = 1e-9

function setting(n: number, min: number, code: JigCode) {
  if (!Number.isFinite(n)) throw new JigError(code)
  const value = Math.round(n * 1000) / 1000
  if (value < min || value > 2000 || Math.abs(n - value) > 8 * Number.EPSILON * Math.max(1, Math.abs(n))) {
    throw new JigError(code)
  }
  return value
}

function footprint(plan: Plan) {
  if (!plan || ![plan.width, plan.height].every(v => Number.isFinite(v) && v >= 0.00001 && v <= 2000)) {
    throw new JigError('geometry')
  }
}

// Translations and path coordinates are rounded independently by the SVG
// writer. Measure that exact geometry, including counters and label outlines.
function inkBounds(plans: readonly Plan[], slots: JigSlot[]): JigBounds {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity
  for (const slot of slots) {
    const p = plans[slot.index]
    footprint(p)
    if (slot.width !== round(p.width) || slot.height !== round(p.height) ||
        !Array.isArray(p.marks) || !p.marks.length) throw new JigError('geometry')
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const ring of p.marks) {
      if (!Array.isArray(ring) || ring.length < 3) throw new JigError('geometry')
      let area = 0, px = 0, py = 0
      for (const point of ring) {
        if (!Array.isArray(point) || point.length !== 2 ||
            !Number.isFinite(point[0]) || !Number.isFinite(point[1])) throw new JigError('geometry')
        const [u,v] = point
        minX = Math.min(minX,u)
        minY = Math.min(minY,v)
        maxX = Math.max(maxX,u)
        maxY = Math.max(maxY,v)
        area += px*v - py*u
        px = u
        py = v
      }
      area += px*ring[0][1] - py*ring[0][0]
      if (!Number.isFinite(area) || !area) throw new JigError('geometry')
    }
    if (minX < -eps || minY < -eps || maxX > p.width + eps || maxY > p.height + eps) throw new JigError('geometry')
    x = Math.min(x, slot.x + round(minX))
    y = Math.min(y, slot.y + round(minY))
    right = Math.max(right, slot.x + round(maxX))
    bottom = Math.max(bottom, slot.y + round(maxY))
  }
  if (round(right-x) <= 0 || round(bottom-y) <= 0) throw new JigError('geometry')
  return { x:round(x), y:round(y), width:round(right-x), height:round(bottom-y) }
}

function checked(jig: Jig): Jig {
  if (!jig) throw new JigError('size')
  const width = setting(jig.width,32,'size'), height = setting(jig.height,32,'size')
  const firstX = setting(jig.firstX,0,'origin'), firstY = setting(jig.firstY,0,'origin')
  const pitchX = setting(jig.pitchX,0.001,'pitch'), pitchY = setting(jig.pitchY,0.001,'pitch')
  const { columns, rows, skip } = jig
  if (!integer(columns,1,100) || !integer(rows,1,100)) throw new JigError('grid')
  if (!integer(skip,0,columns*rows-1)) throw new JigError('skip')
  return { width, height, firstX, firstY, pitchX, pitchY, columns, rows, skip }
}

/** Check a saved template without requiring any artwork. */
export function validateJig(jig: Jig): void {
  checked(jig)
}

export function layoutJig(plans: readonly Plan[], jig: Jig = defaultJig): JigPage[] {
  if (!Array.isArray(plans) || !integer(plans.length,1,100)) throw new JigError('count')
  const { width, height, firstX, firstY, pitchX, pitchY, columns, rows, skip } = checked(jig)
  const capacity = columns * rows

  // Reserve room for the largest blanks at every position, even empty ones.
  let w = 0, h = 0
  for (const plan of plans) {
    footprint(plan)
    w = Math.max(w, plan.width)
    h = Math.max(h, plan.height)
  }
  if (columns > 1 && pitchX + eps < w) throw new JigError('overlapX')
  if (rows > 1 && pitchY + eps < h) throw new JigError('overlapY')
  if (firstX + eps < w/2 || firstX + (columns-1)*pitchX + w/2 > width + eps) throw new JigError('boundsX')
  if (firstY + eps < h/2 || firstY + (rows-1)*pitchY + h/2 > height + eps) throw new JigError('boundsY')

  // Position is absolute across the job. Only the first page consumes skip.
  const groups: JigSlot[][] = []
  plans.forEach((p,index) => {
    const position = skip + index, page = Math.floor(position / capacity)
    const slot = position % capacity, col = slot % columns, row = Math.floor(slot / columns)
    const cx = round(firstX + col*pitchX), cy = round(firstY + row*pitchY)
    const slots = groups[page] ??= []
    slots.push({
      index, slot:slot+1, row:row+1, column:col+1, cx, cy,
      x:round(cx-p.width/2), y:round(cy-p.height/2), width:round(p.width), height:round(p.height),
    })
  })
  return groups.map((slots,i) => ({ page:i+1, width, height, slots, ink:inkBounds(plans,slots) }))
}

// Validate numeric fields at serialization too. A changed placement must
// never interpolate markup, formulas or untrusted order text into an export.
function checkPage(page: JigPage) {
  if (!page || !integer(page.page,1,100) || !Array.isArray(page.slots) || !integer(page.slots.length,1,100) ||
      ![page.width,page.height].every(n => Number.isFinite(n) && n >= 32 && n <= 2000)) throw new JigError('geometry')
  let previous = 0
  for (const s of page.slots) {
    if (!s || !integer(s.index,0,99) || !integer(s.row,1,100) || !integer(s.column,1,100) ||
        !integer(s.slot,previous+1,10000) || ![s.cx,s.cy,s.x,s.y,s.width,s.height].every(n => Number.isFinite(n) && n >= 0) ||
        !s.width || !s.height || s.x+s.width > page.width+eps || s.y+s.height > page.height+eps ||
        Math.abs(s.x+s.width/2-s.cx) > 0.00001 || Math.abs(s.y+s.height/2-s.cy) > 0.00001) {
      throw new JigError('geometry')
    }
    previous = s.slot
  }
}

/** Engraving only. Omitted slots produce no SVG nodes at all. */
export function jigSvg(plans: readonly Plan[], page: JigPage): string {
  checkPage(page)
  const bounds = inkBounds(plans,page.slots)
  for (const key of ['x','y','width','height'] as const) {
    if (bounds[key] !== page.ink?.[key]) throw new JigError('geometry')
  }
  const w = round(page.width), h = round(page.height)
  const groups = page.slots.map(s => '<g transform="translate(' + round(s.x) + ' ' + round(s.y) +
    ')"><path fill="#000000" d="' + pathData(plans[s.index].marks) + '"/></g>')
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + 'mm" height="' + h +
    'mm" viewBox="0 0 ' + w + ' ' + h + '" fill-rule="evenodd">\n' + groups.join('\n') + '\n</svg>\n'
}

export function jigCsv(pages: readonly JigPage[]): string {
  if (!Array.isArray(pages) || !integer(pages.length,1,100)) throw new JigError('count')
  const lines = ['page,row,column,slot,item,center_x_mm,center_y_mm,left_mm,top_mm,width_mm,height_mm']
  for (const page of pages) {
    checkPage(page)
    for (const s of page.slots) {
      lines.push([page.page,s.row,s.column,s.slot,s.index+1,s.cx,s.cy,s.x,s.y,s.width,s.height].map(round).join(','))
    }
  }
  return lines.join('\r\n') + '\r\n'
}
