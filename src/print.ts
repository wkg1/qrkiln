import { strToU8, Zip, ZipDeflate } from 'fflate'
import { makeMeshes } from './mesh'
import type { Mesh, Plan } from './types'

/** Little-endian binary STL. Input and output coordinates are millimetres. */
export function stl({ positions: p, indices }: Mesh): Uint8Array<ArrayBuffer> {
  if (!indices.length || indices.length % 3 || p.length % 3) throw Error('Invalid triangle array')
  const count = indices.length / 3
  const bytes = new Uint8Array(84 + 50 * count)
  bytes.set(strToU8('QRKiln | millimeters'))
  const view = new DataView(bytes.buffer)
  view.setUint32(80, count, true)
  let offset = 84
  function write(x: number) {
    view.setFloat32(offset, x, true)
    offset += 4
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (!length || !Number.isFinite(length)) throw Error('Invalid triangle')
    write(nx / length)
    write(ny / length)
    write(nz / length)
    for (let j = i; j < i + 3; j++) {
      const v = indices[j] * 3
      write(p[v])
      write(p[v + 1])
      write(p[v + 2])
    }
    offset += 2 // Attribute byte count is zero.
  }
  return bytes
}

const header = '<?xml version="1.0" encoding="UTF-8"?>\n'
const contentTypes = header +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' +
  '</Types>'
const relationships = header +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" Target="/3D/3dmodel.model"/>' +
  '</Relationships>'

function attribute(value: string) {
  return value.replace(/[\u0000-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu, ' ')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function coordinate(value: number) {
  // Keep dimensions such as 2.4 mm readable and preserve Float32 round trips.
  const rounded = Math.round(value * 1e6) / 1e6
  return Math.fround(rounded) === value ? rounded : Number(value.toPrecision(9))
}

type Writer = (chunk: string) => void

function vertices(write: Writer, { positions }: Mesh, left = 0, bottom = 0) {
  for (let i = 0; i < positions.length; i += 3) {
    const x = coordinate(positions[i] + left), y = coordinate(positions[i + 1] + bottom), z = coordinate(positions[i + 2])
    write('<vertex x="' + x + '" y="' + y + '" z="' + z + '"/>')
  }
}

function triangles(write: Writer, { indices }: Mesh, offset = 0, material?: number) {
  const props = material === undefined ? '' : ' pid="1" p1="' + material + '"'
  for (let i = 0; i < indices.length; i += 3) {
    write('<triangle v1="' + (indices[i] + offset) + '" v2="' + (indices[i + 1] + offset) +
      '" v3="' + (indices[i + 2] + offset) + '"' + props + '/>')
  }
}

function writeMesh(write: Writer, mesh: Mesh) {
  write('<mesh><vertices>')
  vertices(write, mesh)
  write('</vertices><triangles>')
  triangles(write, mesh)
  write('</triangles></mesh>')
}

function prusaVolume(first: number, stop: number, name: string, slot: number) {
  return '<volume firstid="' + first + '" lastid="' + (stop - 1) + '">' +
    '<metadata type="volume" key="name" value="' + name + '"/>' +
    '<metadata type="volume" key="volume_type" value="ModelPart"/>' +
    '<metadata type="volume" key="extruder" value="' + slot + '"/></volume>'
}

export interface PrintItem {
  plan: Plan
  /** Lower left corner on the build plate, in mm. */
  x: number
  y: number
  /** A public part name, never the QR payload. */
  name: string
}

export type Slicer = 'core' | 'prusa'

/** Core 3MF uses two movable components. PrusaSlicer treats the components
 * as independent objects, so its variant stores one mesh per tag with
 * volume ranges and explicit filament slots, without a printer profile. */
export function threeMF(items: readonly PrintItem[], slicer: Slicer = 'core'): Uint8Array<ArrayBuffer> {
  if (!items.length) throw Error('Empty build plate')
  const chunks: Uint8Array[] = []
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    chunks.push(chunk)
  })
  function entry(path: string) {
    const file = new ZipDeflate(path, { level: 4 })
    file.mtime = new Date(1980, 0, 1)
    zip.add(file)
    return file
  }
  const prusa = slicer === 'prusa'
  const types = prusa ? contentTypes.replace('</Types>', '<Default Extension="config" ContentType="application/xml"/></Types>') : contentTypes
  entry('[Content_Types].xml').push(strToU8(types), true)
  entry('_rels/.rels').push(strToU8(relationships), true)
  const model = entry('3D/3dmodel.model')
  // Stream the XML so even a full bed of detailed tags only needs one
  // uncompressed mesh and a small string buffer in memory at a time.
  let buffer = ''
  function write(str: string) {
    buffer += str
    if (buffer.length >= 65536) {
      model.push(strToU8(buffer))
      buffer = ''
    }
  }
  write(header + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">')
  write('<metadata name="Application">QRKiln</metadata><resources><basematerials id="1">')
  const materials = new Map<string, number>()
  function material(role: string, color: string) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) throw Error('Invalid material color')
    color = color.toUpperCase()
    const key = role + ' ' + color
    const existing = materials.get(key)
    if (existing !== undefined) return existing
    const index = materials.size
    materials.set(key, index)
    write('<base name="' + key + '" displaycolor="' + color + '"/>')
    return index
  }
  const assignments = items.map(({ plan }) => [material('Base', plan.paper), material('Relief', plan.ink)])
  write('</basematerials>')
  const build: string[] = [], config: string[] = []
  items.forEach(({ plan, x, y, name }, i) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('Invalid build position')
    const first = 2 + i * 3
    const title = attribute(name.trim() || 'Tag ' + (i + 1))
    const { base, marks } = makeMeshes(plan)
    if (prusa) {
      const id = i + 2
      // Keep both volumes in bed space. Some importers apply a build item's
      // transform to just the first volume, displacing the upper artwork.
      write('<object id="' + id + '" type="model" name="' + title + '" pid="1" pindex="' + assignments[i][0] + '"><mesh><vertices>')
      vertices(write, base, x, y)
      vertices(write, marks, x, y)
      write('</vertices><triangles>')
      triangles(write, base, 0, assignments[i][0])
      triangles(write, marks, base.positions.length / 3, assignments[i][1])
      write('</triangles></mesh></object>')
      const split = base.indices.length / 3
      config.push('<object id="' + id + '" instances_count="1"><metadata type="object" key="name" value="' + title + '"/>',
        prusaVolume(0, split, title + ' - Base', 1),
        prusaVolume(split, split + marks.indices.length / 3, title + ' - Relief', 2), '</object>')
      build.push('<item objectid="' + id + '"/>')
      return
    }
    function object(id: number, role: string, index: number, mesh: Mesh) {
      write('<object id="' + id + '" type="model" name="' + title + ' - ' + role + '" pid="1" pindex="' + index + '">')
      writeMesh(write, mesh)
      write('</object>')
    }
    object(first, 'Base', assignments[i][0], base)
    object(first + 1, 'Relief', assignments[i][1], marks)
    write('<object id="' + (first + 2) + '" type="model" name="' + title + '"><components>')
    write('<component objectid="' + first + '"/><component objectid="' + (first + 1) + '"/>')
    write('</components></object>')
    build.push('<item objectid="' + (first + 2) + '" transform="1 0 0 0 1 0 0 0 1 ' + x + ' ' + y + ' 0"/>')
  })
  write('</resources><build>' + build.join('') + '</build></model>')
  model.push(strToU8(buffer), true)
  if (prusa) entry('Metadata/Slic3r_PE_model.config').push(strToU8(header + '<config>' + config.join('') + '</config>'), true)
  zip.end()
  const result = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }
  return result
}
