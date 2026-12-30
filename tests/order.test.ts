import test from 'node:test'
import assert from 'node:assert/strict'
import '../tools/canvas'
import {changeRun,newOrder,reviewPrice,editProof,acceptEstimate} from '../src/order'
import {toQuote} from '../src/merchant'
import {defaults,makePlan} from '../src/plan'
import {proofSheet} from '../src/proof'
import {blankRates,blankWork} from '../src/pricing'

const run={bed:220,sizes:[2],plates:{0:{seconds:3600,count:2,slots:[{index:1,g100:5000,cm100:0}]}}}
const rates={...blankRates('CNY'),target:'25',machine:'14',materials:{1:{kg:'99',density:''}}}
const accepted=changeRun(newOrder('CNY'),run,true)
const priced=acceptEstimate(accepted,2,blankWork(true),rates,'6')

test('a checked plate does not price an order until explicit acceptance',()=>{
  assert.equal(accepted.work.source,'slicer')
  assert.equal(accepted.proof.showPrice,false)
  assert.equal(accepted.proof.unit,'')
  assert.equal(reviewPrice(accepted,2),null)
  assert.equal(priced.proof.showPrice,true)
  assert.equal(priced.proof.unit,'12.64')
  assert.equal(reviewPrice(priced,2)?.profit,633n)
  const override=editProof(priced,{...priced.proof,unit:'8.50'})
  assert.equal(reviewPrice(override,2)?.profit,-195n)
  assert.equal(reviewPrice(override,2)?.meets,false)
  assert.equal(reviewPrice(editProof(override,{...override.proof,showPrice:false}),2),null)
  assert.equal(changeRun(priced,null).proof.unit,'')
  assert.equal(changeRun(priced,null).work.source,'manual')
  assert.equal(changeRun(priced,run,true).proof.unit,'')
})

test('currency changes preserve the order but never reinterpret amounts or rates',()=>{
  const changed=editProof(priced,{...priced.proof,shop:'Studio',currency:'GBP'})
  assert.equal(changed.proof.shop,'Studio')
  assert.equal(changed.proof.unit,'')
  assert.equal(changed.proof.shipping,'')
  assert.equal(changed.applied,false)
  assert.equal(changed.run,run)
  assert.deepEqual(changed.rates,blankRates('GBP'))
  assert.throws(()=>acceptEstimate(changed,2,blankWork(true),rates,'6'),/currency/)
})

test('a private cost record cannot add fields to the proof, regardless of unexpected input keys',()=>{
  const extra={...priced.proof,rates,secret:'customer note',run,work:priced.work,materialPrice:99}
  const quote=toQuote(extra,'zh')
  assert.deepEqual(quote,{lang:'zh',shop:'',reference:'',unit:12.64,shipping:6,currency:'CNY',showPrice:true})
  const p=makePlan({payload:'https://example.com',label:''},defaults)
  const expected=toQuote({...newOrder('CNY').proof,showPrice:true,unit:'12.64',shipping:'6.00'},'zh')
  assert.deepEqual(proofSheet([p,p],quote),proofSheet([p,p],expected))
  assert.equal(toQuote({...extra,showPrice:false,unit:'typo'},'zh').unit,0)
})
