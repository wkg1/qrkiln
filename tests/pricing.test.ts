import assert from 'node:assert/strict'
import test from 'node:test'
import {blankRates,blankWork,cents,estimate,money,readRates,saveRates,suggest,atPrice} from '../src/pricing'
import {putPlate,totalRun,forPricing,sameRun,duration} from '../src/costSource'
import {defaults} from '../src/plan'
import type {Inspection} from '../src/sliceReport'
import type {Usage} from '../src/usage'

const shop={
  ...blankRates('CNY'),machine:'3',labor:'45',fee:'5',target:'30',
  materials:{0:{kg:'79',density:'1.24'},1:{kg:'98',density:'1.24'}}
}
const batch={...blankWork(true),laborMinutes:'15',extras:'5'}
const job={count:12,seconds:32191,slots:[{index:0,g100:0,cm100:5926},{index:1,g100:0,cm100:468}]}

test('12 tags use the two distinct footer volumes, machine seconds and once-only order costs',()=>{
  const result=estimate(12,batch,shop,'8',job)
  assert.deepEqual(result.lines,[
    {index:0,ug:73482400n,amount:581n},{index:1,ug:5803200n,amount:57n}
  ])
  assert.deepEqual([result.materials,result.machine,result.labor,result.extras,result.base.cost],[638n,2683n,1125n,500n,4946n])
  assert.deepEqual(result.price,{unit:640n,subtotal:7680n,charge:8480n,profit:2310n,fees:424n,margin:3007n,meets:true})
  assert.equal(atPrice(result.base,639n).meets,false)
  assert.equal(atPrice(result.base,0n).margin,null)
  assert.equal(atPrice(result.base,1n).profit,-4975n)
  assert.equal(money(atPrice(result.base,1n).profit),'-49.75')
  assert.equal(duration(job.seconds),'08:56:31')
  assert.equal(duration(9010*3600+3260),'9010:54:20')
})

test('minimum price equals independent cent-by-cent enumeration including fee plateaus',()=>{
  let seed=124
  const r=(n:number)=>{seed=seed*48271%2147483647;return seed%n}
  for(let i=0;i<4000;i++){
    const count=1+r(20),target=r(7001),cost=1+r(900),fee=r(9701-target),shipping=r(350)
    const result=suggest({count,cost:BigInt(cost),fee:BigInt(fee),target:BigInt(target),shipping:BigInt(shipping)})
    let price=1
    for(;price<=50000;price++){
      const sales=count*price
      const charge=Math.ceil((sales+shipping)*fee/10000)
      if((sales-cost-charge)*10000>=sales*target)break
    }
    assert.equal(Number(result.unit),price)
  }
  assert.equal(suggest({count:1,cost:1n,shipping:0n,fee:9999n,target:0n}).unit,10000n)
})

test('manual inputs round up at most once per line and never infer missing rates',()=>{
  const work={...blankWork(),weights:['100.125','0.001'],hours:'1',minutes:'2',laborMinutes:'1'}
  const manual=estimate(2,work,shop,'',null)
  assert.deepEqual([manual.materials,manual.machine,manual.labor,manual.seconds],[792n,310n,75n,3720n])
  assert.equal(estimate(2,{...work,source:'manual'},shop,'1',job).base.cost,manual.base.cost)
  assert.throws(()=>estimate(12,batch,shop,'',null),/plates/)
  assert.throws(()=>estimate(13,batch,shop,'',job),/plates/)
  assert.throws(()=>estimate(12,batch,{...shop,materials:{}},'',job),/density/)
  assert.throws(()=>estimate(2,work,{...shop,materials:{}},'',null),/kg/)
  assert.throws(()=>estimate(2,work,{...shop,machine:''},'',null),/machine/)
  assert.throws(()=>estimate(2,work,{...shop,labor:''},'',null),/labor/)
  assert.throws(()=>estimate(2,{...work,minutes:'60'},shop,'',null),/minutes/)
  assert.throws(()=>estimate(2,work,{...shop,fee:'70'},'',null),/percent/)
  assert.throws(()=>estimate(2,{...work,weights:['.1']},shop,'',null),/weight/)
  assert.throws(()=>estimate(1,blankWork(),shop,'',null),/empty/)
  assert.throws(()=>estimate(1,{...blankWork(),extras:'9999999.99'},shop,'0',null),/overflow/)
  const freeMachine={...blankRates('USD'),machine:'0'}
  assert.equal(estimate(1,{...blankWork(),hours:'2',extras:'1.05'},freeMachine,'9.13',null).price.charge,1018n)
})

test('cents accept full proof range, reject ambiguous separators, scripts and negatives',()=>{
  assert.equal(cents('9999999.99'),999999999n)
  assert.equal(cents(' 01.2 '),120n)
  assert.equal(money(-1n),'-0.01')
  for(const bad of ['0.009','-0','-1','0.3.','123.','0x4','2e3','NaN','1,25','<a>','10000000',' ','.3']){
    assert.throws(()=>cents(bad,true),/price/)
  }
})

const slice:Inspection={
  tools:[1],baseTools:[0],count:12231,estimatedWidth:false,noBase:[],above:[],highestExtra:0,layers:[2.6,2.8,3],
  rows:[{index:2,top:true,stack:true,match:'ok',tools:[1],preview:{} as HTMLCanvasElement}]
}
const usage:Usage={source:'PrusaSlicer',seconds:30,volumeCm3:7.5,grams:null,needsDensity:true,gramsSource:null,tools:[
  {index:0,grams:5.02,volumeCm3:4.48},{index:1,grams:null,volumeCm3:3.02}
]}

test('only verified rows with a complete footer are eligible, and no QR or comments enter pricing',()=>{
  const first=forPricing(slice,usage,defaults,[2])
  assert.deepEqual(first,{count:1,seconds:30,slots:[{index:0,g100:502,cm100:0},{index:1,g100:0,cm100:302}]})
  assert.equal(forPricing(slice,usage,defaults,[1]),null)
  assert.equal(forPricing({...slice,noBase:[2]},usage,defaults,[2]),null)
  assert.equal(forPricing({...slice,estimatedWidth:true},usage,defaults,[2]),null)
  for(const invalid of [{source:null},{seconds:null},{tools:[]},{tools:usage.tools.slice(1)},{tools:[...usage.tools,...usage.tools]}]){
    assert.equal(forPricing(slice,{...usage,...invalid},defaults,[2]),null)
  }
})

test('all plates must be present once, a recheck replaces its own estimate, bed changes reset',()=>{
  const use=forPricing(slice,usage,defaults,[2])!
  const first=putPlate(null,220,[2,1],1,use)
  assert.equal(totalRun(first,3),null)
  const other={seconds:7200,count:2,slots:[{index:1,g100:5100,cm100:0},{index:0,cm100:2500,g100:0}]}
  const all=putPlate(first,220,[2,1],0,other)
  const expected={count:3,seconds:7230,slots:[{index:0,g100:502,cm100:2500},{index:1,g100:5100,cm100:302}]}
  assert.deepEqual(totalRun(all,3),expected)
  assert.equal(totalRun(all,2),null)
  assert.deepEqual(totalRun(putPlate(all,220,[2,1],0,other),3),expected)
  assert.equal(totalRun(putPlate(all,220,[2,1],1,null),3),null)
  assert.equal(totalRun(putPlate(all,256,[2,1],0,other),3),null)
  assert.equal(sameRun(all,220,[1,2]),false)
  assert.throws(()=>putPlate(all,220,[2,1],0,use),/plate/)
  const calc=estimate(3,batch,shop,'',expected)
  assert.deepEqual(calc.lines.map(n=>n.ug),[36020000n,54744800n])
})

test('rate profiles whitelist only shop rates, are currency locked and size bounded',()=>{
  const data={...shop,order:'client',weights:['19'],password:'token',materials:{...shop.materials,0:{...shop.materials[0],memo:'my secret'}}}
  const text=saveRates(data)
  assert.doesNotMatch(text,/client|weights|password|token|memo|secret/)
  assert.deepEqual(readRates(text,'CNY'),shop)
  assert.throws(()=>readRates(text,'EUR'),/currency/)
  assert.throws(()=>readRates(text.repeat(777),'CNY'),/profile/)
  assert.throws(()=>readRates(text.replace('"79"','"79", "kg":"0"'),'CNY'),/profile/)
  assert.throws(()=>readRates(text.replace('"45"','"45","order":2'),'CNY'),/profile/)
  assert.throws(()=>readRates(text.replace('"79"','"1e3"'),'CNY'),/kg/)
  assert.throws(()=>readRates(text.replace('"0":','"__proto__":'),'CNY'),/material/)
  assert.throws(()=>readRates(text.replace('"1.24"','"0"'),'CNY'),/density/)
})
