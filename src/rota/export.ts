import {zipSync,strToU8} from 'fflate'
import {drawCard} from './cards'
import {toCalendar} from './model'
import type {Person} from './model'
import {hasWork,personalLink,before} from './share'
import type {Sheet} from './share'

export function save(data:string|Uint8Array|Blob,name:string,type='text/plain'){
  const bytes=data instanceof Uint8Array?new Uint8Array(data):data
  const blob=bytes instanceof Blob?bytes:new Blob([bytes],{type:type+';charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name
  document.body.appendChild(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export const png=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG'))))
export const stamp=({plan}:Sheet)=>'rota-'+plan.week+'-v'+plan.revision
export const slot=(sheet:Sheet,p:Person)=>String(sheet.plan.staff.indexOf(p)+1).padStart(2,'0')
export async function cardsZip(sheet:Sheet,people:Person[],zh:boolean){
  await document.fonts.ready
  const {plan,base}=sheet
  const files:Record<string,Uint8Array>={}
  const index=[zh?'编号  员工  ·  仅限本包，请重新核对，切勿转发整个压缩包':'No.  Staff  ·  Check names for this ZIP only. Keep the full archive private.']
  const canvas=document.createElement('canvas')
  for(const p of people){
    const key=slot(sheet,p)
    const file=key+'/'+stamp(sheet)+'-'+key
    const url=personalLink(plan,p,base,zh)
    drawCard(plan,p,before(base,p.id),zh,url,canvas)
    index.push(key+'  '+p.name)
    files[file+'.png']=new Uint8Array(await (await png(canvas)).arrayBuffer())
    if(hasWork(p))files[file+'.ics']=strToU8(toCalendar(plan,p,zh))
  }
  files['manager.txt']=strToU8('\uFEFF'+index.join('\r\n')+'\r\n')
  return zipSync(files,{level:0})
}
