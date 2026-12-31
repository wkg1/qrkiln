import { MAX_CODES, MAX_PAGES } from './proofCore'
import type { Revision, RevisionInput, RevisionRow, SheetChange, SheetSize, Spot, Tolerance } from './revisionTypes'

export type { Change, Revision, RevisionInput, RevisionRow, SheetChange, SheetSize, Spot, Tolerance } from './revisionTypes'

const EPS = 1e-9 // mm, for round trips from normalized page coordinates
const MAX_SIDE = 14400 * 25.4 / 72 // same page extent as renderPlan, in mm
const encoder = new TextEncoder()
const pageNumber = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max
const extent = (n: number) => Number.isFinite(n) && n > 0 && n <= MAX_SIDE + EPS
const normalized = (start: number, length: number) =>
  Number.isFinite(start) && Number.isFinite(length) && start >= 0 && start < 1 &&
  length > 0 && length <= 1 && start + length <= 1 + Number.EPSILON

function requireValid(test: unknown): asserts test {
  if (!test) throw new RangeError('revision')
}

// Text exists only in the local matching data. A Spot can safely be returned.
type Mark = { spot: Spot; text: string }

function checked(input: RevisionInput) {
  requireValid(input && pageNumber(input.pages, MAX_PAGES) &&
    Array.isArray(input.sizes) && input.sizes.length === input.pages &&
    Array.isArray(input.hits) && input.hits.length <= MAX_CODES &&
    Array.isArray(input.limited) && input.limited.length <= input.pages)
  const sizes: SheetSize[] = Array.from(input.sizes, s => {
    requireValid(s && extent(s.width) && extent(s.height))
    return { width: s.width, height: s.height }
  })
  const limited = new Set<number>()
  for (const n of input.limited) {
    requireValid(pageNumber(n, input.pages) && !limited.has(n))
    limited.add(n)
  }
  const marks: Mark[] = Array.from(input.hits, (hit, index) => {
    requireValid(hit && pageNumber(hit.page, input.pages) && typeof hit.text === 'string' && hit.box)
    const { left, top, width, height } = hit.box
    requireValid(normalized(left, width) && normalized(top, height))
    const sheet = sizes[hit.page - 1]
    const x = (left + width / 2) * sheet.width
    const y = (top + height / 2) * sheet.height
    const text = hit.text
    const supported = text.length > 0 && text.length <= 512 && !/[\ud800-\udfff]/u.test(text) &&
      encoder.encode(text).length <= 512
    return { spot: { index, page: hit.page, x, y }, text: supported ? text : '' }
  })
  return { sizes, limited: [...limited].sort((a, b) => a - b), marks }
}

// Rectangular Hungarian assignment. Rows are always the smaller side. The
// zero column starts each augmenting path. On equal costs prefer a vacant
// column, then input order, so coincident copies do not cause long searches.
function assignment(cost: Float64Array, rows: number, cols: number) {
  const u = new Float64Array(rows + 1), v = new Float64Array(cols + 1)
  const owner = new Int32Array(cols + 1), previous = new Int32Array(cols + 1)
  const best = new Float64Array(cols + 1), visited = new Uint8Array(cols + 1)
  for (let i = 1; i <= rows; i++) {
    owner[0] = i
    best.fill(Infinity)
    visited.fill(0)
    let col = 0
    do {
      visited[col] = 1
      const row = owner[col], offset = (row - 1) * cols
      let step = Infinity, next = 0
      for (let j = 1; j <= cols; j++) {
        if (visited[j]) continue
        const distance = cost[offset + j - 1] - u[row] - v[j]
        if (distance < best[j]) {
          best[j] = distance
          previous[j] = col
        }
        if (best[j] < step || (best[j] === step && owner[next] && !owner[j])) {
          step = best[j]
          next = j
        }
      }
      for (let j = 0; j <= cols; j++) {
        if (visited[j]) {
          u[owner[j]] += step
          v[j] -= step
        } else best[j] -= step
      }
      col = next
    } while (owner[col])
    do {
      const from = previous[col]
      owner[col] = owner[from]
      col = from
    } while (col)
  }
  return owner
}

type Pass = 'same' | 'changed' | 'localMove' | 'otherPage'

function key(mark: Mark, pass: Pass) {
  // Two undecodable symbols at the same place are one review item. An
  // undecodable symbol must never consume a readable one or imply a move.
  if (!mark.text && pass !== 'same') return null
  if (pass === 'otherPage') return mark.text
  if (pass === 'changed') return String(mark.spot.page)
  return mark.spot.page + ':' + mark.text
}

function pair(a: Mark[], b: Mark[], pass: Pass, tolerance: Tolerance,
              link: (before: Mark, after: Mark) => void) {
  if (!a.length || !b.length) return
  const flip = a.length > b.length
  const left = flip ? b : a, right = flip ? a : b
  const rows = left.length, cols = right.length
  const costs = new Float64Array(rows * cols)
  const positional = pass === 'same' || pass === 'changed'
  // One forbidden edge costs more than ALL permitted edges combined. Ignoring
  // forbidden assignments then maximizes cardinality before minimizing distance.
  const blocked = (rows + 1) * (tolerance + 1)
  let available = false
  for (let i = 0; i < rows; i++) {
    const p = left[i].spot
    for (let j = 0; j < cols; j++) {
      const q = right[j].spot
      let cost = Math.hypot(p.x - q.x, p.y - q.y)
      if (positional && (cost > tolerance + EPS || (pass === 'changed' && left[i].text === right[j].text))) {
        cost = blocked
      } else {
        available = true
        // All same-page moves have already been settled. Prefer the nearest
        // pages, with physical distance breaking ties on total page travel.
        if (pass === 'otherPage') cost = Math.abs(p.page - q.page) * (rows + 1) + cost / (2 * MAX_SIDE)
      }
      costs[i * cols + j] = cost
    }
  }
  if (!available) return
  const owner = assignment(costs, rows, cols)
  for (let j = 0; j < cols; j++) {
    const i = owner[j + 1] - 1
    if (i < 0 || (positional && costs[i * cols + j] === blocked)) continue
    if (flip) link(a[j], b[i])
    else link(a[i], b[j])
  }
}

export function compareRevision(before: RevisionInput, after: RevisionInput, tolerance: Tolerance = 1): Revision {
  requireValid(tolerance === 0.5 || tolerance === 1 || tolerance === 2 || tolerance === 5)
  const a = checked(before), b = checked(after)
  const pageChanges: SheetChange[] = []
  for (let i = 0; i < Math.max(a.sizes.length, b.sizes.length); i++) {
    const first = a.sizes[i] ?? null, second = b.sizes[i] ?? null
    if (!first || !second || Math.abs(first.width - second.width) > 0.5 + EPS ||
        Math.abs(first.height - second.height) > 0.5 + EPS) {
      pageChanges.push({ page: i + 1, before: first, after: second })
    }
  }
  const entries: RevisionRow[] = a.marks.map(({ spot, text }) =>
    ({ status: text ? 'missing' : 'unsupported', before: spot, after: null }))
  const used = new Uint8Array(b.marks.length)
  for (const pass of ['same', 'changed', 'localMove', 'otherPage'] as const) {
    const groups = new Map<string, { before: Mark[]; after: Mark[] }>()
    for (const mark of a.marks) {
      if (entries[mark.spot.index].after) continue
      const id = key(mark, pass)
      if (id === null) continue
      if (!groups.has(id)) groups.set(id, { before: [], after: [] })
      groups.get(id)!.before.push(mark)
    }
    for (const mark of b.marks) {
      if (used[mark.spot.index]) continue
      const id = key(mark, pass)
      if (id !== null) groups.get(id)?.after.push(mark)
    }
    for (const group of groups.values()) {
      pair(group.before, group.after, pass, tolerance, (first, second) => {
        const row = entries[first.spot.index]
        row.status = !first.text ? 'unsupported' : pass === 'same' || pass === 'changed' ? pass : 'moved'
        row.after = second.spot
        used[second.spot.index] = 1
      })
    }
  }
  for (const { spot, text } of b.marks) {
    if (!used[spot.index]) entries.push({ before: null, after: spot, status: text ? 'added' : 'unsupported' })
  }
  const counts = { same: 0, changed: 0, moved: 0, missing: 0, added: 0, unsupported: 0 }
  for (const row of entries) counts[row.status]++
  const ok = counts.same > 0 && counts.same === entries.length && !pageChanges.length &&
    !a.limited.length && !b.limited.length
  return {
    ok, tolerance, beforePages: a.sizes.length, afterPages: b.sizes.length,
    beforeCount: a.marks.length, afterCount: b.marks.length, beforeLimited: a.limited,
    afterLimited: b.limited, counts, entries, pageChanges,
  }
}
