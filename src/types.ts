/** All distances are millimetres. Plans use SVG coordinates, X right and Y down.
 * Each ring has an implicit closing edge. Fill rule is even-odd. */
export type Point = [number, number]
export type Ring = Point[]
export type Shape = 'keytag' | 'tile' | 'arch' | 'disc'
export type Ecc = 'L' | 'M' | 'Q' | 'H'

export interface Settings {
  shape: Shape
  width: number
  base: number
  relief: number
  paper: string
  ink: string
  ecc: Ecc
  nozzle: number
}

export interface Job {
  /** Actual bytes encoded in QR. Never serialize to metadata or logs. */
  payload: string
  label: string
}

export interface Plan extends Settings {
  height: number
  /** First ring is outer profile, any further rings are holes. */
  body: Ring[]
  /** Raised regions, including outlined text, with nested counters. */
  marks: Ring[]
  /** Bounds of code without the 4-module quiet zone. */
  qr: { x:number, y:number, size:number, cells:number, pitch:number }
  /** Hole center and radius for keytags, if present. */
  hole?: { x:number, y:number, r:number }
  label: string
  labelHeight: number
}

/** Mesh space is X right, Y up, Z out of the face. Bottom-left origin.
 * For every point on a plan, mesh X = x, mesh Y = plan.height - y.
 * Indices give outward-facing CCW triangles. */
export interface Mesh {
  positions: Float32Array
  indices: Uint32Array
}
