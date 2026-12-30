import test from 'node:test'
import assert from 'node:assert/strict'
import { unzlibSync } from 'fflate'
import '../tools/canvas'
import { BatchError } from '../src/batch'
import { defaults, makePlan } from '../src/plan'
import { proofSheet, type ProofOptions } from '../src/proof'

const example: ProofOptions = {
  lang: 'en', shop: 'Workshop', reference: 'ABC-095',
  currency: 'USD', unit: 0.1 + 0.2, shipping: 0.29, showPrice: true,
}
const model = makePlan({ payload: 'https://example.org/private?token=sensitive', label: '' }, defaults)

// Decode every stream, including caption forms. Looking at compressed bytes
// alone would miss a leaked URL or other source text inside the drawing.
function read(bytes: Uint8Array) {
  const pdf = Buffer.from(bytes).toString('latin1')
  const xref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(pdf)![1])
  const lines = pdf.slice(xref).split('\n')
  assert.equal(lines[0], 'xref')
  const size = Number(lines[1].split(' ')[1])
  const objects = new Map<number, string>()
  const commands = new Map<number, string>()
  for (let id = 1; id < size; id++) {
    const start = Number(lines[id + 2].slice(0, 10))
    const end = id + 1 === size ? xref : Number(lines[id + 3].slice(0, 10))
    const part = pdf.slice(start, end)
    assert.ok(part.startsWith(id + ' 0 obj\n'))
    const header = part.split('\n')[1]
    objects.set(id, header)
    if (!header.includes('/FlateDecode')) continue
    const first = start + part.indexOf('\nstream\n') + 8
    const length = Number(/\/Length (\d+)/.exec(header)![1])
    assert.equal(pdf.slice(first + length, end), '\nendstream\nendobj\n')
    commands.set(id, new TextDecoder().decode(unzlibSync(bytes.slice(first, first + length))))
  }
  const tree = objects.get(2)!
  assert.ok(tree.includes('/MediaBox [0 0 595.2756 841.8898]'))
  const pages = [.../\/Kids \[([^\]]+)\]/.exec(tree)![1].matchAll(/(\d+) 0 R/g)].map(m => {
    const header = objects.get(Number(m[1]))!
    const page = commands.get(Number(/\/Contents (\d+) 0 R/.exec(header)![1]))!
    assert.ok(page.startsWith('q ') && page.endsWith('\nQ'))
    for (const ref of page.matchAll(/\/T(\d+) Do/g)) {
      assert.ok(tree.includes('/T' + ref[1] + ' ' + ref[1] + ' 0 R'))
      assert.ok(objects.get(Number(ref[1]))!.includes('/Subtype /Form'))
    }
    return page
  })
  assert.equal(Number(/\/Count (\d+)/.exec(tree)![1]), pages.length)
  return { pages, all: [...objects.values(), ...commands.values()].join('\n') }
}

test('proof totals use integer cents and include shipping once per order', () => {
  const { pages, all } = read(proofSheet([model, model, model], example))
  assert.equal(pages.length, 1)
  assert.ok(all.includes('/Lang (en)'))
  assert.deepEqual(pages[0].match(/\(USD [\d,.]+\) Tj/g), [
    '(USD 0.30) Tj', '(USD 0.29) Tj', '(USD 1.19) Tj',
  ])
  const many = read(proofSheet(Array(12).fill(model), { ...example, unit: 8.8, shipping: 7.5, currency: 'EUR' }))
  assert.equal(many.pages.length, 2)
  for (const page of many.pages) assert.ok(page.includes('(EUR 113.10) Tj'))
})

test('hiding prices removes the entire pricing row and ignores stale values', () => {
  const options = { ...example, showPrice: false, shop: '', reference: '' }
  const a = proofSheet([model], options)
  const b = proofSheet([model], { ...options, unit: NaN, shipping: -1, currency: 'GBP' })
  assert.deepEqual(a, b)
  assert.doesNotMatch(read(a).all, /USD|EUR|GBP|CNY|\bTj\b/)
})

test('Chinese text, untrusted fields and QR data stay out of PDF strings and metadata', () => {
  const { pages, all } = read(proofSheet([model], {
    ...example, lang: 'zh', shop: '中文工坊) Tj ET /JavaScript', reference: '(bad) /URI',
    currency: 'CNY', unit: 18.89, shipping: 4.66,
  }))
  assert.ok(all.includes('/Lang (zh-CN)'))
  assert.ok(pages[0].includes('(CNY 23.55) Tj'))
  assert.doesNotMatch(all, /example\.org|private|sensitive|\/(JavaScript|Image|URI|Info|Annots|Metadata)\b/)
  assert.equal(pages[0].match(/\nB\*\n/g)?.length, 1)
  assert.equal(pages[0].match(/\nf\*\n/g)?.length, 1)
})

test('100 items keep unique ordinals, all previews, and the full maximum total', () => {
  const { pages } = read(proofSheet(Array(100).fill(model), {
    ...example, currency: 'GBP', unit: 9999999.99, shipping: 9999999.99,
  }))
  const ordinals = new Set<string>()
  let count = 0
  for (const page of pages) {
    assert.ok(page.includes('(GBP 1,009,999,998.99) Tj'))
    const parts = page.split('\nf*\nQ\n').slice(1)
    assert.ok(parts.length > 0 && parts.length <= 9)
    for (const part of parts) ordinals.add(/\/T(\d+) Do/.exec(part)![1])
    count += parts.length
  }
  assert.equal(count, 100)
  assert.equal(ordinals.size, 100)
})

test('dense QR artwork receives more space than ordinary short links', () => {
  const dense = makePlan({ payload: 'a'.repeat(512), label: '' }, { ...defaults, shape: 'disc', ecc: 'H' })
  const { pages } = read(proofSheet([dense, dense], example))
  assert.equal(pages.length, 2)
})

test('invalid quantities, fields and fractional cents fail before export', () => {
  assert.throws(() => proofSheet([], example), (e: unknown) => e instanceof BatchError && e.code === 'empty')
  assert.throws(() => proofSheet(Array(101).fill(model), example),
    (e: unknown) => e instanceof BatchError && e.code === 'tooMany')
  const bad = (option: Partial<ProofOptions>, message: string) =>
    assert.throws(() => proofSheet([model], { ...example, ...option }), { name: 'RangeError', message })
  bad({ shop: 's'.repeat(37) }, 'shop')
  bad({ reference: '号'.repeat(25) }, 'reference')
  bad({ shop: 'store\nnext' }, 'shop')
  bad({ reference: 'AB\u202e23' }, 'reference')
  for (const unit of [-1, Infinity, NaN, 1.005, 0.0000001, 10000000]) bad({ unit }, 'price')
  bad({ shipping: 3.999 }, 'price')
  bad({ currency: 'bad) Tj ET' as ProofOptions['currency'] }, 'price')
})
