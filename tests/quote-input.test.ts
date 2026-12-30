import assert from 'node:assert/strict'
import test from 'node:test'
import { proofBytes, readProofOptions } from '../tools/quote-input'

const hidden = {
  lang:'zh', shop:'  里巷 "Print": 08  ', reference:'Cafe\u0301', currency:'CNY', showPrice:false,
}
const approved = { ...hidden, lang:'en', currency:'USD', showPrice:true, unit:'8.90', shipping:'0' }

function rejects(input: unknown, error?: string) {
  const text = typeof input === 'string' ? input : JSON.stringify(input)
  assert.throws(() => readProofOptions(text), e =>
    e instanceof RangeError && (error ? e.message === error : ['fields','price','json','limit','caption'].includes(e.message)))
}

test('proof fields are exact, normalized and independent of shop rates', () => {
  assert.deepEqual(readProofOptions(JSON.stringify(hidden)), {
    ...hidden, shop:'里巷 "Print": 08', reference:'Café', unit:0, shipping:0,
  })
  for (const currency of ['USD','EUR','GBP','CNY']) {
    const input = { ...approved, shop:'', reference:'', unit:'9999999.99', shipping:'0.29', currency }
    assert.deepEqual(readProofOptions(JSON.stringify(input)), { ...input, unit:9999999.99, shipping:0.29 })
  }
  assert.equal(readProofOptions(JSON.stringify(approved)).shipping, 0)
  const full = { ...hidden, shop:'🔧'.repeat(36), reference:'号'.repeat(24) }
  assert.equal(readProofOptions(JSON.stringify(full)).shop, full.shop)
})

test('requires an explicit price decision and both final charges when visible', () => {
  for (const key of Object.keys(approved)) {
    rejects({ ...approved, [key]:undefined }, 'fields')
  }
  for (const patch of [
    {unit:'0'}, {shipping:'0'}, {showPrice:'false'}, {showPrice:1}, {currency:'usd'}, {currency:'JPY'},
    {lang:'FR'}, {shop:0}, {reference:null}, {reference:'x'.repeat(25)}, {shop:'x'.repeat(37)},
    {reference:'name\u202e'}, {shop:'end\n'}, {reference:'\ud800'}, {shop:'test\x00'},
  ]) rejects({ ...hidden, ...patch })
  for (const v of ['',' ',0,8.5,-1,false,null,'+2','-0','1,20','1.200','.50','1.','1e2',' 1','1\n','10000000.00']) {
    rejects({ ...approved, unit:v }, 'price')
    rejects({ ...approved, shipping:v }, 'price')
  }
})

test('rejects unknown and duplicate names, including Unicode-escaped duplicates', () => {
  const valid = JSON.stringify(approved)
  for (const patch of [
    { rates:{} }, { materials:{} }, { margin:'12' }, { fee:'10' }, { cost:'0.50' },
    { customer:'private' }, { __private:true }, { constructor:'payload' }, { items:[] },
  ]) rejects({ ...approved, ...patch }, 'fields')
  for (const prefix of ['"unit":"0"', '"\\u0075nit":"44"', '"__proto__":{}', '"showPrice":false']) {
    rejects('{' + prefix + ',' + valid.slice(1), 'fields')
  }
  for (const input of ['{}', '[]', 'null', 'true', '[{}]', '"private"', 'not JSON', '{"private":']) rejects(input)
})

test('enforces a byte limit and rejects malformed JSON without echoing any excerpt', () => {
  const json = JSON.stringify(hidden)
  const exactly = json + ' '.repeat(proofBytes - Buffer.byteLength(json))
  assert.equal(readProofOptions(exactly).showPrice, false)
  assert.ok(exactly.length < proofBytes)
  rejects(exactly + ' ', 'limit')
  rejects('{"shop":"private-test-4235", bad', 'json')
})
