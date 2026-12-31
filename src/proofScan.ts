import {getDocument,PDFWorker} from 'pdfjs-dist'
import type {PDFDocumentProxy,PDFPageProxy,RenderTask} from 'pdfjs-dist'
import {unzlibSync} from 'fflate'
import {workerPdf,workerReader,pdfSupport} from 'proof:assets'
import {MAX_CODES,MAX_PAGES,MAX_PDF,ProofFailure,renderPlan} from './proofCore'
import type {Detection,Hit,RenderQuality} from './proofCore'
import type {SheetSize} from './revisionTypes'
import type {TallyFormat} from './tallyTypes'
import {TALLY_LIMITS} from './tallyTypes'

export function bytes64(text:string):Uint8Array<ArrayBuffer>{
  const src=atob(text),out=new Uint8Array(src.length)
  for(let i=0;i<out.length;i++)out[i]=src.charCodeAt(i)
  return out
}

function embeddedWorker(code:string,name:string){
  const blob=URL.createObjectURL(new Blob([unzlibSync(bytes64(code))],{type:'text/javascript'}))
  try{return new Worker(blob,{name,type:'module'})}
  finally{URL.revokeObjectURL(blob)}
}

// No URL resolution, credentials, external fonts or CDN fallbacks. A PDF can
// select a bundled data file only by one of the exact PDF.js request keys.
class BinaryFiles {
  async fetch({kind,filename}:{kind:string;filename:string}){
    const id=kind+'/'+filename
    if(!Object.hasOwn(pdfSupport,id))throw Error('Missing PDF resource')
    return unzlibSync(bytes64(pdfSupport[id]))
  }
}

function failIfStopped(signal:AbortSignal){
  if(signal.aborted)throw new ProofFailure('aborted')
}

function within<T>(promise:Promise<T>,signal:AbortSignal,page:number,stop?:()=>void):Promise<T>{
  if(signal.aborted){
    promise.catch(()=>{})
    stop?.()
    return Promise.reject(new ProofFailure('aborted'))
  }
  return new Promise((resolve,reject)=>{
    const clean=()=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
    }
    const end=(code:'timeout'|'aborted')=>{
      clean()
      reject(new ProofFailure(code,page))
      stop?.()
    }
    const timer=setTimeout(()=>end('timeout'),45_000)
    const abort=()=>end('aborted')
    signal.addEventListener('abort',abort,{once:true})
    promise.then(value=>{clean();resolve(value)},err=>{clean();reject(err)})
  })
}

export interface ScanResult {hits:Hit[];limited:number[];sizes:SheetSize[];pages:number;quality:'normal'|'fine'}
export interface ScanProgress {page:number;pages:number;found:number}
export interface OpenPdf {
  pages:number
  close():void
  preview(page:number,zoom:boolean,signal:AbortSignal):Promise<HTMLCanvasElement>
  scan(quality:'normal'|'fine',signal:AbortSignal,onProgress:(value:ScanProgress)=>void,format?:TallyFormat):Promise<ScanResult>
}

export async function openPdf(file:Blob,signal:AbortSignal):Promise<OpenPdf>{
  if(file.size>MAX_PDF||file.size===0)throw new ProofFailure('pdfSize')
  const bytes=new Uint8Array(await file.arrayBuffer())
  failIfStopped(signal)
  if(!new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-'))throw new ProofFailure('badPdf')
  let port:Worker|undefined,pdfWorker:PDFWorker|undefined,task:ReturnType<typeof getDocument>|undefined
  let closed=false
  function close(){
    if(closed)return
    closed=true
    const release=()=>{pdfWorker?.destroy();port?.terminate()}
    if(!task){release();return}
    const kill=setTimeout(release,750)
    void task.destroy().catch(()=>{}).finally(()=>{clearTimeout(kill);release()})
  }
  let pdf:PDFDocumentProxy
  try{
    try{
      port=embeddedWorker(workerPdf,'QRKiln PDF')
      pdfWorker=PDFWorker.create({port,verbosity:0})
    }catch{throw new ProofFailure('unsupported')}
    const miss=new Promise<never>((_,reject)=>{
      port!.onerror=()=>reject(new ProofFailure('unsupported'))
    })
    task=getDocument({data:bytes,worker:pdfWorker,verbosity:0,
      BinaryDataFactory:BinaryFiles,useWorkerFetch:false,useSystemFonts:true,
      disableStream:true,disableRange:true,disableAutoFetch:true,
      enableXfa:false,stopAtErrors:true,maxImageSize:32_000_000,
      isImageDecoderSupported:false,disableWorkerRendering:true,canvasMaxAreaInBytes:64_000_000})
    pdf=await within(Promise.race([task.promise,miss]),signal,0)
    failIfStopped(signal)
    if(pdf.numPages>MAX_PAGES)throw new ProofFailure('tooManyPages')
    if(pdf.numPages<1||pdf.isPureXfa)throw new ProofFailure('badPdf')
  }catch(e){
    close()
    if(e instanceof ProofFailure)throw e
    if(e instanceof Error&&e.name==='PasswordException')throw new ProofFailure('locked')
    throw new ProofFailure('badPdf')
  }
  const pages=pdf.numPages

  async function render(n:number,quality:RenderQuality,stop:AbortSignal,profile:'proof'|'tally'='proof'){
    failIfStopped(stop)
    if(closed)throw new ProofFailure('aborted')
    let page:PDFPageProxy|undefined
    const canvas=document.createElement('canvas')
    let job:RenderTask|undefined
    try{
      page=await within(pdf.getPage(n),stop,n)
      failIfStopped(stop)
      const basis=page.getViewport({scale:1})
      const plan=renderPlan(basis.width,basis.height,quality,n,profile)
      const viewport=page.getViewport({scale:plan.scale})
      canvas.width=Math.min(6000,Math.ceil(viewport.width))
      canvas.height=Math.min(6000,Math.ceil(viewport.height))
      const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:quality==='normal'||quality==='fine'})
      if(!ctx)throw new ProofFailure('unsupported',n)
      job=page.render({viewport,canvas,canvasContext:ctx,background:'#ffffff',intent:'print'})
      await within(job.promise,stop,n,()=>job?.cancel())
      failIfStopped(stop)
      // getViewport at scale 1 includes PDF UserUnit and page rotation.
      const size={width:basis.width*25.4/72,height:basis.height*25.4/72}
      return {canvas,ctx,limited:plan.limited,size}
    }catch(e){
      canvas.width=canvas.height=1
      if(e instanceof ProofFailure)throw e
      if(closed||stop.aborted)throw new ProofFailure('aborted')
      throw new ProofFailure('render',n)
    }finally{page?.cleanup()}
  }

  async function scan(quality:'normal'|'fine',stop:AbortSignal,onProgress:(s:ScanProgress)=>void,format?:TallyFormat){
    failIfStopped(stop)
    const hits:Hit[]=[],limited:number[]=[],sizes:SheetSize[]=[]
    let reader:Worker|undefined
    let active=0
    let broken=false
    try{
      reader=embeddedWorker(workerReader,'QRKiln QR')
      reader.onerror=()=>{broken=true}
      for(let page=1;page<=pages;page++){
        active=page
        failIfStopped(stop)
        onProgress({page,pages,found:hits.length})
        const {canvas,ctx,limited:reduced,size}=await render(page,quality,stop,format?'tally':'proof')
        sizes.push(size)
        let data:ImageData
        try{data=ctx.getImageData(0,0,canvas.width,canvas.height)}
        finally{canvas.width=canvas.height=1}
        if(reduced)limited.push(page)
        if(broken)throw new ProofFailure('decoder',page)
        const parse=new Promise<Detection[]>((resolve,reject)=>{
          reader!.onmessage=e=>{
            if(e.data.fault)reject(new ProofFailure(e.data.fault,page))
            else resolve(e.data.hits as Detection[])
          }
          reader!.onerror=reader!.onmessageerror=()=>{broken=true;reject(new ProofFailure('decoder',page))}
          reader!.postMessage({image:data,format},[data.data.buffer])
        })
        const result=await within(parse,stop,page)
        if(result.length+hits.length>(format?TALLY_LIMITS.perFile:MAX_CODES))throw new ProofFailure('tooManyCodes',page)
        for(const mark of result)hits.push({...mark,page})
      }
      failIfStopped(stop)
      return {hits,limited,pages,quality,sizes}
    }catch(e){
      if(e instanceof ProofFailure)throw e
      throw new ProofFailure('decoder',active)
    }finally{reader?.terminate()}
  }
  return {pages,close,scan,preview:async(n,zoom,stop)=>(await render(n,zoom?'zoom':'preview',stop)).canvas}
}
