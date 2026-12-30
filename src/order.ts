import type {ProofForm} from './merchant'
import {blankRates,blankWork,estimate,atPrice,cents,money,type Work,type Rates,type Currency} from './pricing'
import {totalRun,type Run} from './costSource'

export interface Order {
  proof:ProofForm, work:Work, rates:Rates, run:Run|null, applied:boolean
}
export function newOrder(currency:Currency):Order{
  return {proof:{shop:'',reference:'',currency,unit:'',shipping:'',showPrice:false},
    work:blankWork(),rates:blankRates(currency),run:null,applied:false}
}
export function editProof(order:Order,proof:ProofForm):Order{
  if(proof.currency===order.proof.currency)return {...order,proof}
  // Swapping the symbol would present a numeric quote in another currency.
  return {...order,proof:{...proof,unit:'',shipping:''},applied:false,
    rates:blankRates(proof.currency),work:{...order.work,extras:''}}
}
export function changeRun(order:Order,run:Run|null,activate=false):Order{
  const sliced=order.work.source==='slicer'
  const proof=(sliced||activate)&&order.applied?{...order.proof,unit:''}:order.proof
  return {...order,run,proof,
    applied:activate||sliced?false:order.applied,
    work:{...order.work,source:activate?'slicer':sliced?'manual':order.work.source}}
}

export function acceptEstimate(order:Order,count:number,work:Work,rates:Rates,shipping:string):Order{
  if(rates.currency!==order.proof.currency)throw new RangeError('currency')
  const calc=estimate(count,work,rates,shipping,totalRun(order.run,count))
  return {...order,work,rates,applied:true,proof:{...order.proof,showPrice:true,shipping,unit:money(calc.price.unit)}}
}
export function reviewPrice(order:Order,count:number){
  if(!order.applied||!order.proof.showPrice||!order.proof.unit)return null
  try{
    const calc=estimate(count,order.work,order.rates,order.proof.shipping,totalRun(order.run,count))
    return atPrice(calc.base,cents(order.proof.unit,true))
  }catch{
    return null
  }
}
