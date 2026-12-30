export type Stroke = {
  x0: number, y0: number, x1: number, y1: number,
  z: number, width: number, tool: number
}

const modelRoles = new Set([
  'perimeter', 'external perimeter', 'overhang perimeter', 'internal infill',
  'solid infill', 'top solid infill', 'bridge infill', 'gap fill',
])
const otherRoles = new Set([
  'custom', 'skirt/brim', 'skirt', 'brim', 'support material', 'support material interface',
  'wipe tower', 'prime tower', 'purge', 'ironing', 'unknown',
])

function fail(reason: 'unsupported' | 'invalid' | 'empty' | 'limit'): never {
  throw new RangeError(reason)
}

function measurement(value: string, maximum: number) {
  if (!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) fail('invalid')
  const n = Number(value)
  if (!(n > 0 && n <= maximum)) fail('invalid')
  return n
}

/**
 * Read planar PrusaSlicer text as nominal model strokes, in millimetres.
 * No firmware, macro or machine simulation. T numbers are zero based. A
 * manual colour change is not a tool change. Discard all emitted strokes
 * if any later line fails. The callback lets callers avoid storing a file's
 * entire geometry when they only need a few layers.
 */
export function readToolpath(text: string, nozzle: number, emit: (s: Stroke) => void) {
  if (typeof text !== 'string' || !(Number.isFinite(nozzle) && nozzle > 0 && nozzle <= 10)) fail('invalid')
  if (text.length > 64 * 1024 * 1024) fail('limit')
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  if (/^GCDE|[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\uFFFD]/.test(text)) fail('unsupported')
  const typed = /^[ \t]*;[ \t]*TYPE:/im.test(text)
  const layers = new Set<number>(), tools = new Set<number>()
  let count = 0, estimatedWidth = false
  let x = 0, y = 0, z = 0, e = 0, tool = 0
  let ox = 0, oy = 0, oz = 0
  let relative = false, relativeE = false
  let layer = 0, width = 0, hasLayer = false, positioned = false
  let model = !typed, skipped = 0
  const lines = /[^\r\n]+/g
  const word = /[ \t]*([a-z])([+-]?(?:\d+\.?\d*|\.\d+))/iy
  let next
  while ((next = lines.exec(text))) {
    if (next[0].length > 65536) fail('limit')
    const line = next[0].trim()
    if (!line) continue
    if (line[0] === ';') {
      const tag = line.slice(1).trim()
      if (/^TYPE:/i.test(tag)) {
        const role = tag.slice(5).trim().toLowerCase()
        model = modelRoles.has(role)
        if (!model && !otherRoles.has(role)) fail('unsupported')
      } else if (/^WIDTH:/i.test(tag)) {
        width = measurement(tag.slice(6).trim(), 10)
      } else if (/^Z:/i.test(tag)) {
        layer = measurement(tag.slice(2).trim(), 10000)
        positioned = false
        hasLayer = true
      } else if (tag === 'LAYER_CHANGE') {
        layer = 0
        hasLayer = true
      } else if (tag === 'WIPE_START') skipped |= 1
      else if (tag === 'WIPE_END') skipped &= ~1
      else if (tag === 'FLUSH_START') skipped |= 2
      else if (tag === 'FLUSH_END') skipped &= ~2
      else if (tag === 'EXCLUDE_E_START') skipped |= 4
      else if (tag === 'EXCLUDE_E_END') skipped &= ~4
      continue
    }
    const comment = line.indexOf(';')
    const code = comment < 0 ? line : line.slice(0, comment).trimEnd()
    const command = /^([gmt])(\d+)(?=$|[a-z \t.])/i.exec(code)
    if (!command) fail('unsupported')
    const kind = command[1].toUpperCase(), id = Number(command[2]), start = command[0].length
    if (kind === 'M') {
      if (id === 82 || id === 83) {
        if (start !== code.length) fail('invalid')
        relativeE = id === 83
      } else if ([32, 98, 99, 163, 164, 165, 200, 206, 218, 290, 428, 563, 567, 605].includes(id)) {
        fail('unsupported')
      }
      continue
    }
    if (kind === 'T') {
      if (start !== code.length || id > 255) fail('unsupported')
      tool = id
      continue
    }
    if (code[start] === '.') fail('unsupported')
    if (id === 90 || id === 91 || id === 21) {
      if (start !== code.length) fail('invalid')
      if (id !== 21) relative = id === 91
      continue
    }
    if (id === 28) {
      const axes = code.slice(start).toUpperCase(), all = !/[XYZ]/.test(axes)
      if (all || axes.includes('X')) x = ox = 0
      if (all || axes.includes('Y')) y = oy = 0
      if (all || axes.includes('Z')) z = oz = 0
      continue
    }
    if (id === 4 || id === 29 || id === 30 || id === 80 || ((id === 10 || id === 11) && start === code.length)) continue
    if (id !== 0 && id !== 1 && id !== 92) fail('unsupported')
    let ax: number | undefined, ay: number | undefined, az: number | undefined, ae: number | undefined
    word.lastIndex = start
    while (word.lastIndex < code.length) {
      const match = word.exec(code)
      if (!match) fail('invalid')
      const value = Number(match[2])
      if (!Number.isFinite(value) || Math.abs(value) > 1e9) fail('invalid')
      switch (match[1].toUpperCase()) {
        case 'X':
          if (ax !== undefined) fail('invalid')
          ax = value
          break
        case 'Y':
          if (ay !== undefined) fail('invalid')
          ay = value
          break
        case 'Z':
          if (az !== undefined) fail('invalid')
          az = value
          break
        case 'E':
          if (ae !== undefined) fail('invalid')
          ae = value
          break
        case 'F':
          if (id === 92) fail('invalid')
          break
        default: fail('unsupported')
      }
    }
    if (id === 92) {
      // G92 changes the logical origin without physically moving the head.
      if (start === code.length) ax = ay = az = ae = 0
      if (ax !== undefined) ox = x - ax
      if (ay !== undefined) oy = y - ay
      if (az !== undefined) oz = z - az
      if (ae !== undefined) e = ae
      continue
    }
    const x0 = x, y0 = y, previousZ = z, previousE = e
    if (ax !== undefined) x = (relative ? x : ox) + ax
    if (ay !== undefined) y = (relative ? y : oy) + ay
    if (az !== undefined) {
      z = (relative ? z : oz) + az
      positioned = true
    }
    // PrusaSlicer treats E as relative if either G91 or M83 is active.
    if (ae !== undefined) e = (relative || relativeE ? e : 0) + ae
    if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 10000 || Math.abs(e) > 1e9) fail('limit')
    if (!model || skipped || e <= previousE || (x0 === x && y0 === y)) continue
    if (!typed && !hasLayer) continue
    if (az !== undefined && Math.abs(z - previousZ) > 0.000001) fail('unsupported')
    if (layer && positioned && Math.abs(z - layer) > 0.001) fail('unsupported')
    const height = Math.round((layer || z) * 1e6) / 1e6
    if (height <= 0) fail('invalid')
    layers.add(height)
    tools.add(tool)
    if (++count > 1_000_000 || layers.size > 4096) fail('limit')
    if (!width) estimatedWidth = true
    emit({ x0, y0, x1: x, y1: y, z: height, width: width || nozzle, tool })
  }
  if (skipped) fail('invalid')
  if (!count) fail('empty')
  const ascending = (a: number, b: number) => a - b
  return { count, tools: [...tools].sort(ascending), layers: [...layers].sort(ascending), estimatedWidth }
}
