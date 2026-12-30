import {defaultJig,JigError,validateJig} from './jig'
import type {Jig,JigCode} from './jig'
import type {Copy} from './locale'
import type {Job,Plan} from './types'

export const jigFields=(['width','height','columns','rows','firstX','firstY','pitchX','pitchY','skip'] as const)
export const jigLimit=4096
export const jigDecimal=(v:number)=>String(+v.toFixed(5))

/** Only settings for the fixture are portable. Changing jobs never copies a caption
 * into a JSON preset and a new order starts at slot one unless requested. */
export function jigSettings(value:Jig){
  return JSON.stringify(Object.fromEntries(jigFields.map(k=>[k,value[k]])),null,2)+'\n'
}

export function parseJig(source:string):Jig {
  const bad=()=>new RangeError('jigPreset')
  if(typeof source!=='string'||new TextEncoder().encode(source).length>jigLimit)throw bad()
  let raw:unknown
  try{raw=JSON.parse(source)}catch{throw bad()}
  // Numeric fields, unescaped keys and no duplicates. Never accept rounded
  // exponents, sub-micron input or strings disguised as numbers.
  if(raw===null||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==jigFields.length)throw bad()
  const matches=[...source.matchAll(/"([A-Za-z]+)"\s*:\s*(\d+(?:\.\d{1,3})?)\s*(?=[,}])/g)]
  if(matches.length!==jigFields.length||source.split(':').length!==jigFields.length+1)throw bad()
  const value={...defaultJig}
  for(const k of jigFields){
    const row=matches.find(a=>a[1]===k)
    if(!row||!Object.hasOwn(raw,k))throw bad()
    value[k]=Number(row[2])
    if(!Number.isFinite(value[k]))throw bad()
  }
  // Basic validation here keeps damaged files from replacing current fields.
  // Actual dimensions are validated with the complete set of plans.
  validateJig(value)
  return value
}

export function initialJig(plans:readonly Plan[]):Jig{
  const half=(d:number)=>Math.max(30,Math.ceil((d+8)/10)*5)
  const x=half(Math.max(...plans.map(p=>p.width))),y=half(Math.max(...plans.map(p=>p.height)))
  return {...defaultJig,width:x*6,height:y*6,firstX:x,firstY:y,pitchX:x*2,pitchY:y*2}
}

export function repeats(jobs:readonly Job[]){
  const found=new Map<string,number[]>()
  for(let i=0;i<jobs.length;i++){
    const key=jobs[i].payload
    const same=found.get(key)
    if(same)same.push(i+1)
    else found.set(key,[i+1])
  }
  return [...found.values()].filter(a=>a.length>1)
}

export function jigMessage(err:unknown,t:Copy):string{
  const hints:Record<JigCode,string>={
    count:t('支持 1–100 件。','Use 1 to 100 tags.'),
    size:t('夹具宽高应为 32–2000 mm，最多三位小数。','Choose a width and height of 32–2000 mm with up to three decimals.'),
    origin:t('首槽中心坐标应为 0–2000 mm，最多三位小数。','Enter first center coordinates of 0–2000 mm with up to three decimals.'),
    pitch:t('中心距须大于 0 且不超过 2000 mm，最多三位小数。','Enter a pitch above 0 and up to 2000 mm with up to three decimals.'),
    grid:t('行数和列数各为 1–100 的整数。','Use 1–100 whole rows and columns.'),
    skip:t('首页跳过的槽数应从零开始，至少留一格。','Skip zero or more whole slots. Leave at least one slot on the first load.'),
    overlapX:t('左右牌重叠，请增大横向中心距。','Tags overlap horizontally. Increase the X pitch.'),
    overlapY:t('上下牌重叠，请增大纵向中心距。','Tags overlap vertically. Increase the Y pitch.'),
    boundsX:t('有槽位超出左右边界，请核对首槽中心 X、横向中心距、列数和板宽。','A slot extends past the left or right edge. Check first X, pitch X, columns and width.'),
    boundsY:t('有槽位超出上下边界，请核对首槽中心 Y、纵向中心距、行数和板高。','A slot extends past the top or bottom. Check first Y, pitch Y, rows and height.'),
    geometry:t('图案几何无法核对，请检查牌型和文字。','Check the shape and caption. The artwork could not be verified.')
  }
  if(err instanceof JigError)return hints[err.code]
  return t('请使用夹具 ZIP 内的 jig.json。只接受九项数值设置。','Use jig.json from the jig archive with exactly nine numeric settings.')
}
