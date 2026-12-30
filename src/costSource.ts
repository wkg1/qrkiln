import type {Usage} from './usage'
import type {Settings} from './types'
import {assess,type Inspection} from './sliceReport'

/** Only public indices and numeric, checked estimates survive a slice review.
 * Weight and volume are hundredths of g and cm³. Only the volume on
 * plates WITHOUT reliable weight is converted, never counted twice. */
export interface Portion {index:number,g100:number,cm100:number}
export interface PlateUse {seconds:number,slots:Portion[],count:number}
export interface Run {bed:number, sizes:number[], plates:Record<number,PlateUse>}
export const duration=(seconds:number)=>[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60]
  .map(n=>String(n).padStart(2,'0')).join(':')
export const qty=(hundredths:number)=>String(hundredths/100)
function hundredths(x:number|null){
  if(x==null||x<=0||!Number.isFinite(x)||x>999999999.99)return 0
  const n=Math.round(x*100)
  return Math.abs(n-x*100)<=1e-5?n:0
}

export function forPricing(result:Inspection,usage:Usage,settings:Settings,expected:number[]){
  if(assess(result,settings).review||usage.source!=='PrusaSlicer'||!usage.seconds||
     !Number.isSafeInteger(usage.seconds)||usage.seconds<=0||usage.seconds>360000000||
     !usage.tools.length||usage.tools.length>8||result.rows.length!==expected.length||
     result.rows.some((r,i)=>r.index!==expected[i]))return null
  const slots:Portion[]=[]
  for(const tool of usage.tools){
    const {index}=tool
    if(!Number.isInteger(index)||index<0||index>255||slots.some(item=>item.index===index))return null
    const g100=hundredths(tool.grams)
    const cm100=g100?0:hundredths(tool.volumeCm3)
    if(!g100&&!cm100)return null
    slots.push({index,g100,cm100})
  }
  if([...result.tools,...result.baseTools].some(id=>!slots.some(item=>item.index===id)))return null
  return {seconds:usage.seconds,slots,count:expected.length}
}

export function sameRun(run:Run|null,bed:number,sizes:number[]):run is Run {
  return !!run&&run.bed===bed&&run.sizes.length===sizes.length&&sizes.every((n,i)=>n===run.sizes[i])
}
export function putPlate(run:Run|null,bed:number,sizes:number[],page:number,value:PlateUse|null):Run {
  if(!Number.isInteger(page)||!sizes[page]||(value&&value.count!==sizes[page]))throw new RangeError('plate')
  const plates=sameRun(run,bed,sizes)?{...run.plates}:{}
  if(value)plates[page]=value
  else delete plates[page]
  return {bed,sizes,plates}
}
export function totalRun(run:Run|null,count:number):PlateUse|null {
  if(!run||!count||!run.sizes.length||run.sizes.reduce((n,i)=>n+i,0)!==count)return null
  const slots:Portion[]=[]
  let seconds=0
  for(const [i,n] of run.sizes.entries()){
    const plate=run.plates[i]
    if(!plate||plate.count!==n)return null
    seconds+=plate.seconds
    for(const part of plate.slots){
      const item=slots.find(s=>s.index===part.index)
      if(item){
        item.cm100+=part.cm100
        item.g100+=part.g100
      }else slots.push({...part})
    }
  }
  if(!slots.length||slots.length>8)return null
  slots.sort((a,b)=>a.index-b.index)
  return {seconds,slots,count}
}
