import {unzlibSync,zipSync} from 'fflate'
import {tallyPack,tallyOrder,stockPack,stockOrder} from 'proof:assets'
import {decodeTallyList,parseTallyList,tally} from './tallyCore'
import {bytes64,openPdf} from './proofScan'
import {MAX_PDF,ProofFailure} from './proofCore'
import {TALLY_LIMITS as limits,TallyFailure} from './tallyTypes'
import type {TallyExpected,TallyFormat,TallyFile,TallyQuality,TallyResult} from './tallyTypes'

export type SampleRun='trial'|'fixed'|'stock'|'stock-fixed'
export type Job={files:File[];name:string;csv:string;sample:SampleRun|null}
export const isStock=(job:Job)=>job.sample==='stock'||job.sample==='stock-fixed'
export type Options={format:TallyFormat;quality:TallyQuality}
export type BatchProgress={file:number;page:number;pages:number;found:number}
export type BatchAudit={
  check:TallyResult
  files:TallyFile[]
  errors:(ProofFailure|null)[]
  expected:TallyExpected[]|null
}
export type FileIssue='duplicateFile'|'notPdf'|'tooLarge'|'totalBytes'|'invalidFile'|'select'
export class BatchIssue extends Error {
  constructor(readonly code:FileIssue){super(code)}
}
export const formatName=(value:TallyFormat)=>({
  QRCode:'QR Code',Code128:'Code 128',EAN13:'EAN-13',DataMatrix:'Data Matrix',
})[value]
export const fileId=(id:number)=>'F'+String(id).padStart(2,'0')
export const emptyJob=():Job=>({files:[],csv:'',name:'',sample:null})

function samples(stock=false){
  const {block,files,zlib}=stock?stockPack:tallyPack
  const data=unzlibSync(bytes64(zlib))
  const items=files.map(([name,size])=>({name,bytes:new Uint8Array(size)}))
  let offset=0
  for(let start=0;start<Math.max(...items.map(f=>f.bytes.length));start+=block){
    for(const {bytes} of items){
      if(start>=bytes.length)continue
      const size=Math.min(bytes.length-start,block)
      bytes.set(data.subarray(offset,offset+size),start)
      offset+=size
    }
  }
  if(offset!==data.byteLength)throw new Error('Invalid embedded samples')
  return items
}
export function sampleBatch(fixed=false,stock=false):Job{
  const items=samples(stock)
  const ids=stock?(fixed?[0,2]:[0,1]):(fixed?[0,3,4]:[0,1,2])
  const files=ids.map(i=>{
    const {name,bytes}=items[i]
    return new File([bytes],name,{type:'application/pdf'})
  })
  const sample=stock?(fixed?'stock-fixed':'stock'):(fixed?'fixed':'trial')
  return {files,csv:stock?stockOrder:tallyOrder,name:'order.csv',sample}
}
export function ticketKit(stock=false){
  const parts:Record<string,Uint8Array>={'order.csv':new TextEncoder().encode(stock?stockOrder:tallyOrder)}
  for(const {name,bytes} of samples(stock))parts[name]=bytes
  const zip=zipSync(parts,{level:6,mtime:new Date(2026,0,1)})
  return new Blob([new Uint8Array(zip)],{type:'application/zip'})
}
export function appendPdfs(previous:Job,incoming:readonly File[]):Job{
  const base=previous.sample?emptyJob():previous
  if(!incoming.length)throw new BatchIssue('select')
  if(incoming.length+base.files.length>limits.files)throw new TallyFailure('files')
  const files=[...base.files,...incoming]
  const names=new Set<string>()
  let size=0
  for(const f of files){
    if(!/\.pdf$/i.test(f.name))throw new BatchIssue('notPdf')
    if(f.size<=0||f.size>MAX_PDF)throw new BatchIssue('tooLarge')
    const key=f.name.normalize('NFC').toLowerCase()
    if(names.has(key))throw new BatchIssue('duplicateFile')
    names.add(key)
    size+=f.size
  }
  if(size>limits.bytes)throw new BatchIssue('totalBytes')
  return {...base,files}
}
export async function localOrder(file:File){
  if(file.size>limits.manifestBytes)throw new TallyFailure('size')
  const text=decodeTallyList(new Uint8Array(await file.arrayBuffer()))
  parseTallyList(text)
  return text
}

export async function checkBatch(files:readonly File[],expected:TallyExpected[]|null,opts:Options,
    stop:AbortSignal,progress:(value:BatchProgress)=>void):Promise<BatchAudit>{
  // Work on one document at a time. Never keep a live renderer attached to
  // a completed file, or present an interrupted batch as a clean job.
  appendPdfs(emptyJob(),files)
  const scans:TallyFile[]=[],errors:(ProofFailure|null)[]=[]
  let pages=0,found=0
  function running(){if(stop.aborted)throw new ProofFailure('aborted')}
  for(let i=0;i<files.length;i++){
    running()
    const file=i+1
    progress({file,page:0,pages:0,found})
    let pdf:Awaited<ReturnType<typeof openPdf>>|undefined
    try{
      pdf=await openPdf(files[i],stop)
      running()
      if(pages+pdf.pages>limits.pages)throw new TallyFailure('pages')
      pages+=pdf.pages
      const scan=await pdf.scan(opts.quality,stop,state=>{
        progress({...state,file,found:found+state.found})
      },opts.format)
      running()
      if(found+scan.hits.length>limits.reads)throw new TallyFailure('reads')
      found+=scan.hits.length
      scans.push({scan})
      errors.push(null)
    }catch(e){
      if(stop.aborted||e instanceof ProofFailure&&e.code==='aborted')throw new ProofFailure('aborted')
      if(e instanceof TallyFailure)throw e
      const failure=e instanceof ProofFailure?e:new ProofFailure('badPdf')
      scans.push({scan:null,error:failure.code})
      errors.push(failure)
    }finally{pdf?.close()}
  }
  running()
  return {files:scans,errors,expected,check:tally(scans,expected)}
}
