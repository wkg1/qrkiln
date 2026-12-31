import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { Hit } from '../src/proofCore'
import { compareRevision } from '../src/revisionCompare'
import type { Revision, RevisionInput, SheetSize, Tolerance } from '../src/revisionCompare'

const size = (width = 100, height = 100) => ({ width, height })
function hit(text: string, x = 30, y = 30, page = 1, sheet = size()): Hit {
  return { text, page, box: { left: (x - 1) / sheet.width, top: (y - 1) / sheet.height,
    width: 2 / sheet.width, height: 2 / sheet.height } }
}
function doc(hits: Hit[] = [], sizes: SheetSize[] = [size()], limited: number[] = []): RevisionInput {
  return { pages: sizes.length, sizes, limited, hits }
}
const pairs = (result: Revision) => result.entries.map(e =>
  [e.status, e.before?.index ?? null, e.after?.index ?? null])
const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-8)

test('two replacements at fixed positions beat following the swapped payloads', () => {
  const a = doc([hit('A', 10), hit('B', 80), hit('C', 50)])
  const b = doc([hit('A', 80), hit('C', 50), hit('B', 10)])
  const change = compareRevision(a, b)
  assert.deepEqual(pairs(change), [['changed', 0, 2], ['changed', 1, 0], ['same', 2, 1]])
  assert.equal(change.ok, false)
  assert.equal(change.tolerance, 1)
  const shuffled = compareRevision(a, doc([a.hits[2], a.hits[0], a.hits[1]]))
  assert.equal(shuffled.ok, true)
  assert.deepEqual(pairs(shuffled), [['same', 0, 1], ['same', 1, 2], ['same', 2, 0]])
})

test('valid same takes precedence over an even closer different code', () => {
  const a = doc([hit('A', 20), hit('B', 20.8)])
  const b = doc([hit('B', 20), hit('A', 20.8)])
  assert.deepEqual(pairs(compareRevision(a, b)), [['same', 0, 1], ['same', 1, 0]])
  assert.deepEqual(pairs(compareRevision(a, b, 0.5)), [['changed', 0, 0], ['changed', 1, 1]])
})

test('maximum cardinality for adjacent duplicates and replacements, then minimum travel', () => {
  const a = doc([hit('a', 10), hit('a', 9)])
  for (const [text, kind] of [['a', 'same'], ['new', 'changed']]) {
    // Greedy would consume the only candidate for the second old spot.
    const b = doc([hit(text, 10), hit(text, 11)])
    assert.deepEqual(pairs(compareRevision(a, b)), [[kind, 0, 1], [kind, 1, 0]])
  }
  const nearTwo = doc([hit('a', 10.05), hit('a', 9.9), hit('a', 9.02)])
  assert.deepEqual(pairs(compareRevision(a, nearTwo)), [['same', 0, 0], ['same', 1, 2], ['added', null, 1]])
  assert.deepEqual(pairs(compareRevision(nearTwo, a)), [['same', 0, 0], ['missing', 1, null], ['same', 2, 1]])
})

test('physical centers use each visible page, not internal units, rounded values, or corner distance', () => {
  for (const t of [0.5, 1, 2, 5] as const) {
    const a = doc([hit('label', 10, 11)])
    const at = (d: number) => doc([hit('label', 10 + d * .6, 11 + d * .8)])
    assert.equal(compareRevision(a, at(t), t).ok, true)
    assert.equal(compareRevision(a, at(t + 0.00001), t).counts.moved, 1)
  }
  const sheet = size(210, 297)
  const a = doc([hit('one', 100.12345, 29.54321, 1, sheet)], [sheet])
  const b = doc([hit('one', 100.12345, 29.54321, 1, size(297, 210))], [size(297, 210)])
  const result = compareRevision(a, b)
  assert.equal(result.counts.same, 1)
  assert.equal(result.ok, false)
  near(result.entries[0].before!.x, 100.12345)
  near(result.entries[0].after!.y, 29.54321)
  assert.deepEqual(result.pageChanges, [{ page: 1, before: sheet, after: size(297, 210) }])
  // Same center with a different bounding box size.
  const wider = { text: 'one', page: 1, box: { left: 0.1, top: 0.1, width: 0.4, height: 0.4 } }
  assert.equal(compareRevision(doc([hit('one')]), doc([wider])).ok, true)
})

test('moves prefer local positions, then nearest pages, without claiming an occurrence twice', () => {
  const sheets = [size(), size(), size(), size(), size()]
  const a = doc([hit('k', 10), hit('k', 90), hit('k', 40, 25, 4)], sheets)
  const b = doc([hit('k', 10, 30, 2), hit('k', 68), hit('k', 30, 25, 5)], sheets)
  const result = compareRevision(a, b)
  assert.deepEqual(pairs(result), [['moved', 0, 0], ['moved', 1, 1], ['moved', 2, 2]])
  assert.equal(result.entries[2].after!.page, 5)
  const nearPage = doc([hit('v', 90, 25, 2)], sheets)
  const local = doc([hit('v', 90, 25, 3), hit('v', 10, 25, 2)], sheets)
  assert.deepEqual(pairs(compareRevision(nearPage, local)), [['moved', 0, 1], ['added', null, 0]])
})

test('UTF-8 opaque text is literal, and only two unsupported marks may share a review row', () => {
  for (const s of [' ', 'WIFI:T:WPA;S:sample;;', '行\n号', '\uFEFFplain', '🟡'.repeat(128)]) {
    assert.equal(compareRevision(doc([hit(s)]), doc([hit(s)])).ok, true)
  }
  for (const [a,b] of [['a', 'A'], ['\uFEFFa', 'a'], ['é', 'e\u0301'], ['a ', 'a'], ['%2f', '%2F']]) {
    assert.equal(compareRevision(doc([hit(a)]), doc([hit(b)])).counts.changed, 1)
  }
  for (const bad of ['', '\ud800', '\udfff', 'a'.repeat(513), '🟡'.repeat(128)+'a']) {
    const invalid = doc([hit(bad)])
    const unread = compareRevision(invalid, invalid)
    assert.equal(unread.ok, false)
    assert.deepEqual(pairs(unread), [['unsupported', 0, 0]])
    assert.deepEqual(pairs(compareRevision(invalid, doc([hit('ok')]))),
      [['unsupported', 0, null], ['added', null, 0]])
    assert.deepEqual(pairs(compareRevision(doc([hit('ok')]), invalid)),
      [['missing', 0, null], ['unsupported', null, 0]])
  }
  const far = compareRevision(doc([hit('', 10)]), doc([hit('', 70)]))
  assert.deepEqual(pairs(far), [['unsupported', 0, null], ['unsupported', null, 0]])
})

test('no reads, unmatched rows, and an unsupported neighbor cannot turn a check green', () => {
  const a = doc([hit('secret', 15), hit('', 25)])
  const b = doc([hit('new', 58), hit('secret', 25), hit('more', 80)])
  assert.deepEqual(pairs(compareRevision(a,b)),
    [['moved', 0, 1], ['unsupported', 1, null], ['added', null, 0], ['added', null, 2]])
  assert.deepEqual(pairs(compareRevision(doc(), a)), [['added', null, 0], ['unsupported', null, 1]])
  assert.deepEqual(pairs(compareRevision(a, doc())), [['missing', 0, null], ['unsupported', 1, null]])
  const empty = compareRevision(doc(), doc())
  assert.equal(empty.ok, false)
  assert.deepEqual(empty.entries, [])
  assert.deepEqual(empty.counts, { same: 0, changed: 0, moved: 0, missing: 0, added: 0, unsupported: 0 })
})

test('added/removed pages, 0.5 mm sheet threshold, and reduced resolution gate acceptance', () => {
  const hits = [hit('A')]
  const a = doc(hits, [size(), size(), size()])
  const b = doc(hits, [size(100.5, 99.5), size(100.50001), size(100, 99.49999), size()])
  const result = compareRevision(a, b)
  assert.equal(result.ok, false)
  assert.deepEqual(result.pageChanges, [
    { page: 2, before: size(), after: b.sizes[1] },
    { page: 3, before: size(), after: b.sizes[2] },
    { page: 4, before: null, after: size() }
  ])
  assert.deepEqual(compareRevision(b, a).pageChanges[2], { page: 4, before: size(), after: null })
  assert.equal(compareRevision(doc(hits), doc(hits, [size(99.5,100.5)])).ok, true)
  const limited = doc(hits, [...a.sizes], [3, 1])
  assert.equal(compareRevision(a, limited).ok, false)
  assert.equal(compareRevision(limited, a).ok, false)
  assert.deepEqual(compareRevision(limited, a).beforeLimited, [1, 3])
})

test('private strings and mutable input objects are never retained or mutated', () => {
  const secret = 'private-identifier-4873'
  const sizes = [{ width: 100, height: 100, filename: secret }]
  const row = { ...hit(secret), label: secret }
  const limited = [1]
  const a = { ...doc([row], sizes, limited), name: secret }
  const b = doc([hit(secret)], [size(102, 101)])
  const result = compareRevision(a, b)
  const snapshot = JSON.stringify(result)
  assert.ok(!snapshot.includes(secret))
  assert.deepEqual(Object.keys(result.entries[0].before!).sort(), ['index', 'page', 'x', 'y'])
  assert.notEqual(result.pageChanges[0].before, sizes[0])
  assert.notEqual(result.pageChanges[0].after, b.sizes[0])
  assert.notEqual(result.beforeLimited, limited)
  assert.deepEqual(sizes, [{ width: 100, height: 100, filename: secret }])
  row.box.left = 0
  row.text = 'replaced'
  sizes[0].width = 240
  b.sizes[0].height = 450
  limited.length = 0
  assert.equal(JSON.stringify(result), snapshot)
})

test('bad page, hit, geometry, limit and tolerance data throw one generic error', () => {
  const a = doc([hit('secret')])
  const invalid: unknown[] = [
    null, {}, { ...a, pages: 0 }, { ...a, pages: 1.1 }, { ...a, sizes: [] },
    { ...a, sizes: Array(1) }, { ...a, sizes: [null] }, { ...a, limited: [1, 1] },
    { ...a, limited: [2] }, { ...a, limited: [1.2] }, { ...a, limited: [0] },
    doc([], Array(501).fill(size())), doc(Array(501).fill(hit('too many'))),
    doc(Array(1)), { ...a, hits: [null] }, { ...a, hits: [{...a.hits[0], text: 1}] },
    { ...a, hits: [{...a.hits[0], box: null}] }, doc([hit('secret',10,10,0)]),
    doc([hit('secret',10,10,2)]), doc([hit('secret',10,10,1.5)])
  ]
  for (const n of [NaN, Infinity, 0, -1, 5081]) {
    invalid.push(doc([], [size(n)]), doc([], [size(100,n)]))
  }
  for (const box of [{ left: NaN }, { width: 0 }, { top: -0.01 }, { height: Infinity },
    { top: 0.999 }, { width: 1.2 }, { left: 0.5, width: 0.5001 }]) {
    invalid.push(doc([{...a.hits[0], box: {...a.hits[0].box, ...box}}]))
  }
  const generic = (f: () => unknown) => assert.throws(f, (e: unknown) =>
    e instanceof RangeError && e.message === 'revision' && !JSON.stringify(e).includes('secret'))
  for (const bad of invalid) {
    generic(() => compareRevision(a, bad as RevisionInput))
    generic(() => compareRevision(bad as RevisionInput, a))
  }
  for (const n of [null, '1', 0, 1.1, 4, 10, NaN, Infinity]) generic(() => compareRevision(a,a,n as Tolerance))
})

test('random layouts agree with exhaustive matching at each of the four stages', () => {
  let seed = 3472
  const random = (bound: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.floor(seed / 4294967296 * bound)
  }
  const scene = () => Array.from({length: random(6)}, () => ({
    x: 5 + random(8)/2, y: 5 + random(5)/2, page: 1 + random(4), text: String(random(2))
  }))
  const make = (spots: ReturnType<typeof scene>) =>
    doc(spots.map(p => hit(p.text,p.x,p.y,p.page)), [size(),size(),size(),size()])
  for (let n = 0; n < 400; n++) {
    const a = scene(), b = scene()
    const result = compareRevision(make(a),make(b))
    const seenA = new Set<number>(), seenB = new Set<number>()
    for (const e of result.entries) {
      if (e.before) seenA.add(e.before.index)
      if (e.after) seenB.add(e.after.index)
    }
    assert.equal(seenA.size,a.length)
    assert.equal(seenB.size,b.length)
    assert.equal(result.entries.length, a.length + result.counts.added)
    const usedA = new Set<number>(), usedB = new Set<number>()
    for (const kind of ['same','changed','local','across'] as const) {
      const positional = kind === 'same' || kind === 'changed'
      let max = -1, minPages = Infinity, min = Infinity
      function search(i: number, count: number, pages: number, distance: number) {
        if (i === a.length) {
          if (count > max || (count === max &&
              (pages < minPages || (pages === minPages && distance < min)))) {
            max = count
            minPages = pages
            min = distance
          }
          return
        }
        search(i+1,count,pages,distance)
        if (usedA.has(i)) return
        for (const [j,p] of b.entries()) {
          const span = Math.abs(a[i].page - p.page)
          if (usedB.has(j) || (span > 0) !== (kind === 'across') ||
              (a[i].text !== p.text) !== (kind === 'changed')) continue
          const d = Math.hypot(a[i].x-p.x,a[i].y-p.y)
          if (positional && d > 1) continue
          usedB.add(j)
          search(i+1,count+1,pages+span,distance+d)
          usedB.delete(j)
        }
      }
      search(0,0,0,0)
      let travel = 0, pages = 0
      const rows = result.entries.filter(e => positional ? e.status === kind :
        e.status === 'moved' && (e.before!.page !== e.after!.page) === (kind === 'across'))
      for (const row of rows) {
        const i = row.before!.index, j = row.after!.index
        assert.ok(!usedA.has(i) && !usedB.has(j))
        assert.equal(a[i].text !== b[j].text, kind === 'changed')
        const span = Math.abs(a[i].page-b[j].page)
        const d = Math.hypot(a[i].x-b[j].x,a[i].y-b[j].y)
        if (positional) assert.ok(span === 0 && d <= 1)
        usedA.add(i)
        usedB.add(j)
        travel += d
        pages += span
      }
      assert.equal(rows.length,max)
      assert.equal(pages,minPages)
      near(travel,min)
    }
  }
})

test('500 coincident marks, adversarial neighbors, and 500 shuffled pages are deterministic', () => {
  const list = (fn: (i: number) => Hit) => Array.from({length:500},(_,i)=>fn(i))
  const all = doc(list(()=>hit('repeated')))
  const exact = compareRevision(all,all)
  assert.equal(exact.counts.same,500)
  assert.deepEqual(exact, compareRevision(all,all))
  const dense = doc(list(i=>hit('replacement',30+i/1000)))
  const changed = compareRevision(all,dense)
  assert.equal(changed.counts.changed,500)
  assert.equal(new Set(changed.entries.map(e=>e.after!.index)).size,500)
  const pages = Array.from({length:500},()=>size())
  const perPage = list(i=>hit('repeated',30,30,i+1))
  const reverse = compareRevision(doc(perPage,pages),doc([...perPage].reverse(),pages))
  assert.equal(reverse.ok,true)
  assert.ok(reverse.entries.every((row,i)=>row.before!.index===i&&row.after!.index===499-i))
})
