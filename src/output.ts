import {strToU8,zipSync} from 'fflate'
import {cutSheet,png,svg} from './art'
import {onBed} from './plates'
import {makeSolid} from './mesh'
import {printSheet} from './pdf'
import {stl,threeMF,type Slicer} from './print'
import type {Plan} from './types'

export const formats=['3mf','stl','svg','cut','png','pdf'] as const
export type Format=typeof formats[number]
export type Paper='letter'|'a4'
export interface ExportOptions {
  format: Format
  paper: Paper
  plate: number
  slicer?:Slicer
}
export interface ExportFile {
  data:Uint8Array
  mime:string
  name:string
}
const mime={ '3mf':'model/3mf',stl:'model/stl',svg:'image/svg+xml',cut:'image/svg+xml',png:'image/png',pdf:'application/pdf' }
const id=(i:number)=>String(i+1).padStart(3,'0')
const nextTask=()=>new Promise<void>(done=>setTimeout(done,0))

/** Jobs are identified by row number, never with untrusted labels or QR values. */
export async function buildFile(plans:Plan[],options:ExportOptions,
  checkpoint: (current:number,total:number)=>void=()=>{}):Promise<ExportFile> {
  const {format,plate,paper,slicer}=options
  const suffix=format==='3mf'&&slicer==='prusa'?'-prusa':''
  if(!plans.length) throw Error('No parts')
  const batch=plans.length>1
  const all:Record<string,Uint8Array>={}
  let bytes=0
  function add(name:string,data:Uint8Array){
    bytes+=data.byteLength
    if(bytes>128*1024*1024)throw new RangeError('Export exceeds the local memory limit')
    all[name]=data
  }
  if(format==='pdf'){
    checkpoint(0,1)
    await nextTask()
    return {name:'qrkiln-'+paper+'.pdf',mime:mime.pdf,data:printSheet(plans,paper)}
  }
  if(batch && (format==='3mf'||format==='cut')){
    const sheets=onBed(plans,plate)
    for(let i=0;i<sheets.length;i++){
      checkpoint(i,sheets.length)
      await nextTask()
      const s=sheets[i],name='qrkiln-plate-'+id(i)
      if(format==='3mf'){
        const print=s.map(({index,x,y})=>({plan:plans[index],x,y,name:'Tag '+id(index)}))
        add(name+suffix+'.3mf',threeMF(print,slicer))
      }else add(name+'-cut.svg',strToU8(cutSheet(plans,s,plate,plate)))
    }
    const positions=sheets.flatMap((s,i)=>s.map(t=>[t.index+1,i+1,+t.x.toFixed(4),+t.y.toFixed(4)].join(',')))
    add('placement.csv',strToU8(['row,plate,x_mm_from_left,y_mm_from_bottom',...positions].join('\r\n')+'\r\n'))
  }else{
    for(let i=0;i<plans.length;i++){
      checkpoint(i,plans.length)
      await nextTask()
      const plan=plans[i]
      const prefix='qrkiln-'+plan.shape+(batch?'-'+id(i):'')
      if(format==='3mf') add(prefix+suffix+'.3mf',threeMF([{plan,x:0,y:0,name:'QRKiln'}],slicer))
      else if(format==='stl') add(prefix+'.stl',stl(makeSolid(plan)))
      else if(format==='png') add(prefix+'.png',await png(plan))
      else if(format==='svg') add(prefix+'.svg',strToU8(svg(plan)))
      else if(format==='cut') add(prefix+'-cut.svg',strToU8(svg(plan,true)))
    }
  }
  checkpoint(1,1)
  if(!batch) {
    const [name,data]=Object.entries(all)[0]
    return {name,data,mime:mime[format]}
  }
  return {name:'qrkiln-'+plans.length+'-'+format+suffix+'.zip',mime:'application/zip',
    data:zipSync(all,{level: format==='3mf'||format==='png'?0:5})}
}

export function saveFile(file:ExportFile) {
  const blob=new Blob([file.data as Uint8Array<ArrayBuffer>],{type:file.mime})
  const href=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=href;a.download=file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(href),90000)
}
