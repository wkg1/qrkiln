import {layout} from './batch'
import {diagnose,makePlan,profile} from './plan'
import type {Plan, Job,Settings} from './types'
import type {Labeler} from './plan'

export const spacing=3
export const margin=4
export const beds=[180,220,256,300] as const

export function onBed(items:{width:number,height:number}[],bed:number) {
  return layout(items,bed,bed,spacing,margin)
}

export function dimensionsFor(jobs:Job[],settings:Settings,width=settings.width){
  const plain={width,height:profile(settings.shape,width,false).height}
  const caption={width,height:profile(settings.shape,width,true).height}
  return jobs.map(j=>j.label.trim()?caption:plain)
}

/** Find the least shrinkage that removes a plate. Do not recommend a
 * change if it would put any module or caption below our print thresholds. */
export function saveRun(jobs:Job[],settings:Settings,bed:number,initial:number,outline?:Labeler) {
  if(initial<=1)return null
  const min=Math.max(32,Math.ceil(settings.width*.85))
  for(let width=Math.floor(settings.width)-1;width>=min;width--){
    const dims=dimensionsFor(jobs,settings,width)
    const sheets=onBed(dims,bed).length
    if(sheets>=initial)continue
    for(const job of jobs){
      const p=makePlan(job,{...settings,width},outline)
      const test=diagnose(p)
      if(test.small||test.smallText||test.lowContrast)return null
    }
    return {width,sheets,saved:initial-sheets}
  }
  return null
}

export function firstItem(plans:Pick<Plan,'width'|'height'>[],bed:number,index:number) {
  return onBed(plans,bed)[index]?.[0]?.index??0
}
