import {useState} from 'preact/hooks'
import {CostDialog} from './costDialog'
import {exampleEstimate} from './estimateExample'
import {template} from './templates'
import {batchJobs} from './inputs'
import {toQuote} from './merchant'
import {proofSheet} from './proof'
import {lettering} from './lettering'
import {makePlan} from './plan'
import {readBack} from './check'
import {saveFile} from './output'
import type {Language} from './locale'
import type {Order} from './order'

/** No access to the working order, its settings or shop rate card. */
export function EstimateDemo({lang,close}:{lang:Language,close:()=>void}){
  const [order]=useState(()=>exampleEstimate(lang))
  async function download(value:Order){
    const sample=template('tables')
    const jobs=batchJobs(sample.multi)
    const plans=[]
    for(const job of jobs){
      const p=makePlan(job,sample.settings,lettering)
      if(!readBack(p,job.payload))throw Error('check')
      plans.push(p)
      await new Promise<void>(resolve=>setTimeout(resolve,0))
    }
    if(plans.length!==12)throw Error('count')
    const data=proofSheet(plans,toQuote(value.proof,lang))
    saveFile({name:'qrkiln-demo-'+lang+'.pdf',mime:'application/pdf',data})
  }
  return <CostDialog count={12} order={order} demo apply={download} close={close}/>
}
