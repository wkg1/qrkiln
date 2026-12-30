// @ts-expect-error cdt2d 1.0 ships no declaration file.
import cdt2d from 'cdt2d'
import type { Mesh, Plan, Point, Ring } from './types'

type Edge = [number, number]
type Face = [number, number, number]
type Profile = { points: Point[], edges: Edge[] }
type Section = Profile & { faces: Face[] }

const triangulate: (points: Point[], edges: Edge[], options: { exterior: boolean, delaunay: boolean }) => Face[] = cdt2d

// Circular fillets can land a few ulps outside the zero plane.
const coordinate = (x: number) => Math.abs(x) < 1e-8 ? 0 : Math.fround(x)

function profile(rings: Ring[], height: number): Profile {
  const points: Point[] = []
  const edges: Edge[] = []
  for (const ring of rings) {
    const first = points.length
    for (const [x, y] of ring) {
      // Triangulate the same coordinates that the printer will see. Two distinct
      // doubles can otherwise collapse onto each other when serialized to STL.
      const px = coordinate(x)
      const py = coordinate(height - y)
      if (!Number.isFinite(px) || !Number.isFinite(py)) throw Error('Invalid contour coordinate')
      const prev = points[points.length - 1]
      if (points.length === first || prev[0] !== px || prev[1] !== py) points.push([px, py])
    }
    const last = points[points.length - 1]
    if (first < points.length && last[0] === points[first][0] && last[1] === points[first][1]) points.pop()
    if (points.length - first < 3) throw Error('Collapsed contour')
    for (let i = first; i < points.length; i++) {
      edges.push([i, i + 1 === points.length ? first : i + 1])
    }
  }
  return { points, edges }
}

/** The triangulator walks through constraints using even-odd parity. The
 * unmatched triangle edges give the exact winding for each extrusion wall,
 * including islands inside counters, without assuming a font's path order. */
function section({ points, edges }: Profile, checkWinding = false): Section {
  const n = points.length
  if (new Set(points.map(([x, y]) => x + ',' + y)).size !== n) throw Error('Touching contours')
  // Delaunay refinement is particularly expensive on a QR lattice (many
  // co-circular vertices). A constrained sweep already preserves every edge.
  const faces = triangulate(points, edges, { exterior: false, delaunay: false })
  const boundary = new Set<number>()
  function visit(a: number, b: number) {
    const key = a * n + b
    if (boundary.delete(b * n + a)) return
    if (boundary.has(key)) throw Error('Overlapping faces')
    boundary.add(key)
  }
  for (const [i, j, k] of faces) {
    const a = points[i], b = points[j], c = points[k]
    if ((b[0] - a[0]) * (c[1] - a[1]) <= (b[1] - a[1]) * (c[0] - a[0])) {
      throw Error('Collapsed face')
    }
    visit(i, j)
    visit(j, k)
    visit(k, i)
  }
  if (boundary.size !== edges.length) throw Error('Open contour')
  const walls: Edge[] = edges.map(([i, j]) => {
    if (boundary.has(i * n + j)) return [i, j]
    if (!checkWinding && boundary.has(j * n + i)) return [j, i]
    throw Error('Invalid relief boundary')
  })
  return { points, edges: walls, faces }
}

function sections(plan: Plan) {
  const baseZ = Math.fround(plan.base)
  const topZ = Math.fround(plan.base + plan.relief)
  if (!(baseZ > 0 && topZ > baseZ && Number.isFinite(topZ))) throw Error('Invalid extrusion height')
  if (!plan.body.length || !plan.marks.length) throw Error('Missing contours')
  const body = section(profile(plan.body, plan.height))
  const marks = section(profile(plan.marks, plan.height))
  return { body, marks, baseZ, topZ }
}

class Builder {
  private coords: number[] = []
  private triangles: number[] = []

  extrude(part: Section, bottom: number, top: number, cap: 'both' | 'bottom' | 'top') {
    const lo = this.coords.length / 3
    const hi = lo + part.points.length
    for (const [x, y] of part.points) this.coords.push(x, y, bottom)
    for (const [x, y] of part.points) this.coords.push(x, y, top)
    for (const [a, b] of part.edges) {
      this.triangles.push(lo + a, lo + b, hi + b, lo + a, hi + b, hi + a)
    }
    for (const [a, b, c] of part.faces) {
      if (cap !== 'top') this.triangles.push(lo + a, lo + c, lo + b)
      if (cap !== 'bottom') this.triangles.push(hi + a, hi + b, hi + c)
    }
    return this
  }

  finish(): Mesh {
    return { positions: new Float32Array(this.coords), indices: new Uint32Array(this.triangles) }
  }

  shoulder(body: Section, marks: Section) {
    // Vertex order is [body low, body high, relief low, relief high]. The
    // middle pair share one plane. Reuse their indices for the exposed shelf
    // between the layers, so no duplicate or buried faces end up in the STL.
    const n = body.points.length
    const cutouts: Edge[] = marks.edges.map(([a, b]) => [n + b, n + a])
    const shelf = section({
      points: body.points.concat(marks.points),
      edges: body.edges.concat(cutouts),
    }, true)
    for (const [a, b, c] of shelf.faces) this.triangles.push(n + a, n + b, n + c)
    return this
  }
}

/** Independent closed parts in a common coordinate system for material swaps. */
export function makeMeshes(plan: Plan): { base: Mesh, marks: Mesh } {
  const { body, marks, baseZ, topZ } = sections(plan)
  return {
    base: new Builder().extrude(body, 0, baseZ, 'both').finish(),
    marks: new Builder().extrude(marks, baseZ, topZ, 'both').finish(),
  }
}

/** One watertight shell, even if the artwork contains hundreds of islands. */
export function makeSolid(plan: Plan): Mesh {
  const { body, marks, baseZ, topZ } = sections(plan)
  return new Builder()
    .extrude(body, 0, baseZ, 'bottom')
    .extrude(marks, baseZ, topZ, 'top')
    .shoulder(body, marks)
    .finish()
}
