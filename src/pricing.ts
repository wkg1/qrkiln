import type {PlateUse} from './costSource'
import type {ProofOptions} from './proof'

export type Currency=ProofOptions['currency']
export interface Material {kg:string,density:string}
export interface Rates {
  currency:Currency
  materials:Record<number,Material>
  machine:string, labor:string, fee:string, target:string
}
export interface Work {
  source:'manual'|'slicer'
  weights:string[]
  hours:string, minutes:string
  laborMinutes:string, extras:string
}
export const blankRates=(currency:Currency):Rates=>({currency,materials:{},machine:'',labor:'',fee:'',target:''})
export const blankWork=(sliced=false):Work=>({
  source:sliced?'slicer':'manual',weights:[''],hours:'',minutes:'',laborMinutes:'',extras:''
})

const unitLimit=999999999n // in cents, shared with the customer proof
const pct=10000n
const up=(a:bigint,b:bigint)=>(a+b-1n)/b
export const money=(v:bigint)=>(v<0n?'-':'')+String((v<0n?-v:v)/100n)+'.'+String((v<0n?-v:v)%100n).padStart(2,'0')

/** Parse decimal strings directly. Rates use hundredths of a percent.
 * No scientific notation, signed zero, implicit thousands or float rounding. */
function fixed(value:string,places:number,field:string,required=false){
  if(typeof value!=='string'||value.length>16)throw new RangeError(field)
  const s=value.trim()
  if(!s&&!required)return 0n
  const m=/^(\d{1,7})(?:\.(\d{1,4}))?$/.exec(s)
  if(!m||(m[2]?.length??0)>places)throw new RangeError(field)
  return BigInt(m[1]+(m[2]??'').padEnd(places,'0'))
}
function integer(s:string,field:string,max:bigint){
  const n=fixed(s,0,field)
  if(n>max)throw new RangeError(field)
  return n
}
export function cents(value:string,required=false){return fixed(value,2,'price',required)}

export interface Basis {count:number,cost:bigint,fee:bigint,target:bigint,shipping:bigint}
export function atPrice(b:Basis,unit:bigint){
  if(unit<0n||unit>unitLimit)throw new RangeError('price')
  const subtotal=BigInt(b.count)*unit
  const charge=subtotal+b.shipping
  const fees=up(charge*b.fee,pct)
  const profit=subtotal-b.cost-fees
  // Shipping is charged at cost. Margin is relative to goods only.
  const margin=subtotal===0n?null:(profit>=0n?profit*pct/subtotal:-up(-profit*pct,subtotal))
  return {unit,subtotal,charge,fees,profit,margin,meets:margin!==null&&margin>=b.target}
}

/** Start at the exact lower bound. A fee rounded up to the next cent may
 * require a higher unit price. Profit can plateau across that boundary, so
 * a monotonic binary search on the resulting margin would skip valid prices. */
export function suggest(b:Basis){
  if(!Number.isInteger(b.count)||b.count<1||b.count>100)throw new RangeError('count')
  if(b.cost<=0n)throw new RangeError('empty')
  if(b.fee<0n||b.target<0n||b.fee+b.target>=pct)throw new RangeError('percent')
  if(b.shipping<0n||b.shipping>unitLimit)throw new RangeError('price')
  const start=up(b.cost*pct+b.shipping*b.fee,(pct-b.fee-b.target)*BigInt(b.count))
  for(let unit=start;unit<=unitLimit;unit++){
    const price=atPrice(b,unit)
    if(price.meets)return price
  }
  throw new RangeError('overflow')
}

export function estimate(count:number,work:Work,rates:Rates,shipping:string,usage:PlateUse|null){
  const sliced=work.source==='slicer'
  if(sliced&&(!usage||usage.count!==count||!usage.seconds||!usage.slots.length))throw new RangeError('plates')
  if(work.weights.length>8||!work.weights.length)throw new RangeError('material')
  const slots=sliced?usage!.slots:work.weights.map((_,index)=>({index,g100:0,cm100:0}))
  const lines=slots.map(({index,g100,cm100})=>{
    const rate=rates.materials[index]??{kg:'',density:''}
    // Micrograms preserve the product of a 0.01 cm³ volume and a
    // 0.0001 g/cm³ density without rounding before the cost calculation.
    let ug=sliced?BigInt(g100)*10000n:fixed(work.weights[index],3,'weight')*1000n
    if(sliced&&cm100){
      const density=fixed(rate.density,4,'density',true)
      if(!density||density>1000000n)throw new RangeError('density')
      ug+=BigInt(cm100)*density
    }
    if(sliced&&!ug)throw new RangeError('weight')
    const kg=fixed(rate.kg,2,'kg',ug>0n)
    return {index,ug,amount:up(ug*kg,1000000000n)}
  })
  const materials=lines.reduce((n,v)=>n+v.amount,0n)
  const seconds=sliced?BigInt(usage!.seconds):
    3600n*integer(work.hours,'hours',9999999n)+60n*integer(work.minutes,'minutes',59n)
  const machine=up(seconds*fixed(rates.machine,2,'machine',!!seconds),3600n)
  const minutes=integer(work.laborMinutes,'laborMinutes',9999999n)
  const labor=up(minutes*fixed(rates.labor,2,'labor',!!minutes),60n)
  const extras=fixed(work.extras,2,'extras')
  const cost=materials+machine+labor+extras
  const base={count,cost,fee:fixed(rates.fee,2,'percent'),target:fixed(rates.target,2,'percent'),shipping:cents(shipping)}
  const price=suggest(base)
  return {lines,materials,machine,labor,extras,seconds,base,price}
}
export type Estimate=ReturnType<typeof estimate>

// Shareable between jobs via an explicit local save. No customer names,
// quantities, plate records, order amounts, QR data, filenames or comments.
function profile(r:Rates){
  const {currency,machine,labor,fee,target}=r
  if(!['CNY','USD','EUR','GBP'].includes(currency))throw new RangeError('currency')
  fixed(machine,2,'machine');fixed(labor,2,'labor')
  if(fixed(fee,2,'percent')+fixed(target,2,'percent')>=pct)throw new RangeError('percent')
  const materials:Rates['materials']={}
  if(!r.materials||typeof r.materials!=='object'||Array.isArray(r.materials)||Object.keys(r.materials).length>256)throw new RangeError('material')
  for(const [key,rate] of Object.entries(r.materials)){
    if(!/^(?:0|[1-9]\d{0,2})$/.test(key)||Number(key)>255)throw new RangeError('material')
    const {kg,density}=rate
    fixed(kg,2,'kg')
    const n=fixed(density,4,'density')
    if(density.trim()&&(!n||n>1000000n))throw new RangeError('density')
    materials[Number(key)]={kg,density}
  }
  return {currency,machine,labor,fee,target,materials}
}
export function saveRates(r:Rates){return JSON.stringify({format:'QRKiln-rates-1',...profile(r)},null,2)+'\n'}
export function readRates(contents:string,currency:Currency):Rates {
  if(contents.length>32768)throw new RangeError('profile')
  let item
  try{item=JSON.parse(contents)}catch{throw new RangeError('profile')}
  if(item?.format!=='QRKiln-rates-1')throw new RangeError('profile')
  if(item.currency!==currency)throw new RangeError('currency')
  const next=profile(item)
  // JSON.parse silently keeps the last of duplicate keys. In a rate
  // card, count the complete key set after validating the required fields.
  let keys=0
  for(const token of contents.matchAll(/"(?:[^"\\]|\\[\s\S])*"[ \t\r\n]*/g)){
    if(contents[token.index+token[0].length]===':')keys++
  }
  if(keys!==7+Object.keys(next.materials).length*3)throw new RangeError('profile')
  return next
}
