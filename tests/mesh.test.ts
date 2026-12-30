import assert from 'node:assert/strict'
import test from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import QRCode from 'qrcode'
import { signedArea } from '../src/contours'
import { makeMeshes, makeSolid } from '../src/mesh'
import { defaults, makePlan } from '../src/plan'
import { stl, threeMF } from '../src/print'
import type { Mesh, Plan, Ring } from '../src/types'

function close(actual: number, expected: number, tolerance = 1e-5) {
  assert.ok(Math.abs(actual - expected) <= tolerance, 'Expected ' + expected + ', got ' + actual)
}

/** Recompute topology, connectivity, winding and signed volume independently of
 * the writer. Even coincident faces on two watertight shells are not a solid. */
function inspect({ positions: p, indices }: Mesh) {
  const count = p.length / 3
  const parent = Array.from({ length: count }, (_, i) => i)
  const roots = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const edges = new Set<number>()
  const vertices = new Set<string>()
  for (let i = 0; i < p.length; i += 3) {
    assert.ok(p[i] >= 0 && p[i + 1] >= 0 && p[i + 2] >= 0)
    vertices.add(p.slice(i, i + 3).join(','))
  }
  assert.equal(vertices.size, count)
  let volume = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    assert.ok(a < count && b < count && c < count)
    parent[roots(a)] = roots(b)
    parent[roots(b)] = roots(c)
    edges.add(a * count + b)
    edges.add(b * count + c)
    edges.add(c * count + a)
    const ax = p[3 * a], ay = p[3 * a + 1], az = p[3 * a + 2]
    const bx = p[3 * b], by = p[3 * b + 1], bz = p[3 * b + 2]
    const cx = p[3 * c], cy = p[3 * c + 1], cz = p[3 * c + 2]
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    assert.ok(nx || ny || nz, 'Zero-area face')
    volume += (ax * nx + ay * ny + az * nz) / 6
  }
  assert.equal(edges.size, indices.length, 'Repeated directed edge')
  for (const edge of edges) {
    assert.ok(edges.has((edge % count) * count + Math.floor(edge / count)), 'Unpaired edge')
  }
  assert.ok(volume > 0)
  return { components: new Set(parent.map(roots)).size, euler: count - edges.size / 2 + indices.length / 3, volume }
}

function box(x: number, y: number, size: number): Ring {
  return [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]
}

const job = { label: '', payload: 'https://example.org/menu/coffee?a=2' }
const fixture: Plan = {
  ...makePlan(job, defaults),
  height: 48,
  body: [[[0, 0], [4, 0], [48, 0], [48, 48], [0, 48], [0, 0]], box(38, 38, 5)],
  marks: [box(12, 12, 8), box(8, 8, 16).reverse(), box(4, 4, 24), box(30, 2, 4).reverse()],
}

test('the STL shell includes one through-hole, nested counters and no internal caps', () => {
  const { base, marks } = makeMeshes(fixture)
  const solid = makeSolid(fixture)
  const a = inspect(base), b = inspect(marks), c = inspect(solid)
  assert.deepEqual([a.components, b.components, c.components], [1, 3, 1])
  assert.deepEqual([a.euler, b.euler, c.euler], [0, 4, 0])
  close(a.volume, (48 ** 2 - 5 ** 2) * fixture.base, 0.001)
  close(b.volume, (24 ** 2 - 16 ** 2 + 8 ** 2 + 4 ** 2) * fixture.relief, 0.001)
  close(c.volume, a.volume + b.volume)
  const { positions: p, indices } = solid
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2]
    if (p[a + 2] === 0 || p[a + 2] !== p[b + 2] || p[a + 2] !== p[c + 2]) continue
    assert.ok((p[b] - p[a]) * (p[c + 1] - p[a + 1]) > (p[c] - p[a]) * (p[b + 1] - p[a + 1]))
  }
})

test('the four production profiles stay watertight across sizes and payloads', () => {
  const shapes = ['tile', 'arch', 'disc', 'keytag'] as const
  for (let i = 0; i < shapes.length; i++) {
    const plan = makePlan({ payload: job.payload + '咖啡'.repeat(i * 3), label: 'O' }, {
      ...defaults, shape: shapes[i], width: [32, 47.5, 160, 66][i],
      base: [1, 2.4, 5, 8][i], relief: [0.2, 0.6, 1, 2][i],
    }, () => ({ rings: [box(0, 0, 8), box(2, 2, 4).reverse()], width: 8, height: 8 }))
    const { base, marks } = makeMeshes(plan)
    const a = inspect(base), b = inspect(marks), c = inspect(makeSolid(plan))
    assert.equal(c.components, 1)
    assert.equal(c.euler, plan.shape === 'keytag' ? 0 : 2)
    const area = (rings: Ring[]) => rings.reduce((v, r) => v + signedArea(r), 0)
    close(a.volume, area(plan.body) * plan.base, a.volume * 1e-6)
    close(b.volume, area(plan.marks) * plan.relief, b.volume * 1e-6)
    close(c.volume, a.volume + b.volume)
  }
})

test('binary STL stores counterclockwise triangles and the expected QR modules, without mirroring', () => {
  const plan = makePlan(job, defaults)
  const mesh = makeSolid(plan)
  const bytes = stl(mesh)
  const data = new DataView(bytes.buffer)
  const count = data.getUint32(80, true)
  assert.equal(count, mesh.indices.length / 3)
  assert.equal(bytes.length, 84 + count * 50)
  const f = (index: number) => data.getFloat32(index, true)
  const qr = plan.qr
  const sampled = new Uint8Array(qr.cells ** 2)
  for (let i = 84; i < bytes.length; i += 50) {
    const nx = f(i), ny = f(i + 4), nz = f(i + 8)
    close(Math.hypot(nx, ny, nz), 1)
    assert.equal(data.getUint16(i + 48, true), 0)
    const ax = f(i + 12), ay = f(i + 16), az = f(i + 20)
    const bx = f(i + 24), by = f(i + 28), bz = f(i + 32)
    const cx = f(i + 36), cy = f(i + 40), cz = f(i + 44)
    const u = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    const v = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    const w = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    assert.ok(nx * u + ny * v + nz * w > 0)
    if (nz !== 1 || az <= plan.base + 0.1) continue
    for (let row = 0; row < qr.cells; row++) {
      const y = plan.height - (qr.y + (row + 0.5) * qr.pitch)
      if (y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy)) continue
      for (let col = 0; col < qr.cells; col++) {
        const x = qr.x + (col + 0.5) * qr.pitch
        if ((bx - ax) * (y - ay) < (by - ay) * (x - ax) - 1e-9) continue
        if ((cx - bx) * (y - by) < (cy - by) * (x - bx) - 1e-9) continue
        if ((ax - cx) * (y - cy) < (ay - cy) * (x - cx) - 1e-9) continue
        sampled[row * qr.cells + col] = 1
      }
    }
  }
  assert.deepEqual(sampled, QRCode.create(job.payload, { errorCorrectionLevel: plan.ecc }).modules.data)
})

test('3MF contains movable assemblies, correct materials, escaped names and no raw payload', () => {
  const items = [
    { plan: makePlan(job, defaults), x: 6, y: 8.5, name: '杯 & <1> "2" \u0000 🍵' },
    { plan: { ...fixture, paper: '#AbcdEf' }, x: 70, y: 8.5, name: 'Table 2' },
  ]
  const archive = unzipSync(threeMF(items))
  assert.deepEqual(Object.keys(archive).sort(), ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'])
  assert.match(strFromU8(archive['_rels/.rels']), /Target="\/3D\/3dmodel.model"/)
  assert.match(strFromU8(archive['[Content_Types].xml']), /application\/vnd\.ms-package\.3dmanufacturing-3dmodel\+xml/)
  const xml = strFromU8(archive['3D/3dmodel.model'])
  assert.equal(xml.includes(job.payload), false)
  assert.equal(xml.includes('\u0000'), false)
  assert.match(xml, /杯 &amp; &lt;1&gt; &quot;2&quot; +🍵/)
  assert.match(xml, /unit="millimeter"/)
  assert.match(xml, /displaycolor="#ABCDEF"/)
  assert.equal(xml.match(/<base /g)?.length, 3)
  assert.deepEqual([...xml.matchAll(/pid="1" pindex="(\d+)"/g)].map(m => m[1]), ['0', '1', '2', '1'])
  assert.equal(xml.match(/<mesh>/g)?.length, 4)
  assert.equal(xml.match(/<components>/g)?.length, 2)
  assert.equal(xml.match(/<component /g)?.length, 4)
  assert.equal(xml.match(/<item /g)?.length, 2)
  assert.match(xml, /<item objectid="4" transform="1 0 0 0 1 0 0 0 1 6 8.5 0"\/>/)
  assert.match(xml, /<item objectid="7" transform="1 0 0 0 1 0 0 0 1 70 8.5 0"\/>/)
})

test('malformed contours and invalid manufacturing inputs fail closed', () => {
  assert.throws(() => makeSolid({ ...fixture, relief: 0 }))
  assert.throws(() => makeSolid({ ...fixture, marks: [box(38, 38, 1)] }))
  assert.throws(() => makeSolid({ ...fixture, marks: [box(39, 39, 1)] }))
  assert.throws(() => makeMeshes({ ...fixture, marks: [box(0, 0, 0)] }))
  assert.throws(() => makeMeshes({ ...fixture, body: [box(NaN, 0, 1)] }))
  assert.throws(() => threeMF([]))
  assert.throws(() => threeMF([{ plan: fixture, x: Infinity, y: 1, name: 'X' }]))
  assert.throws(() => threeMF([{ plan: { ...fixture, ink: '"/>' }, x: 1, y: 1, name: 'X' }]))
  assert.throws(() => stl({ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }))
})
