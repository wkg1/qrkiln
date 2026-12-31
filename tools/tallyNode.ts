import {createHash} from 'node:crypto'
import {readdirSync,readFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {getDocument,GlobalWorkerOptions,version} from 'pdfjs-dist/legacy/build/pdf.mjs'
import type {PDFDocumentProxy} from 'pdfjs-dist/legacy/build/pdf.mjs'
import {prepareZXingModule,ZXING_WASM_SHA256,ZXING_WASM_VERSION} from 'zxing-wasm/reader'
import {MAX_PAGES,MAX_PDF,ProofFailure,renderPlan} from '../src/proofCore'
import type {ProofFault} from '../src/proofCore'
import {decodeTallyPage} from '../src/tallyRead'
import {TALLY_FORMATS,TALLY_LIMITS} from '../src/tallyTypes'
import type {TallyFormat,TallyQuality,TallyScan} from '../src/tallyTypes'

function local(specifier:string){
  const url=new URL(import.meta.resolve(specifier))
  if(url.protocol!=='file:'||url.host)throw new ProofFailure('unsupported')
  return url
}

const sha256=(input:string|Uint8Array)=>createHash('sha256').update(input).digest('hex')

async function prepare(){
  if(version!=='6.5.438'||ZXING_WASM_VERSION!=='3.1.9')throw new ProofFailure('unsupported')
  const root=local('pdfjs-dist/package.json')
  // Only these package files are eligible. PDF-supplied keys are looked up
  // verbatim below, never interpreted as a path or resolved against a URL.
  const paths:string[]=[],files=new Map<string,URL>()
  for(const [kind,folder,pattern] of [
    ['cMapUrl','cmaps',/\.bcmap$/],
    ['standardFontDataUrl','standard_fonts',/\.(pfb|ttf)$/],
    ['wasmUrl','wasm',/^(jbig2|openjpeg)\.wasm$/],
  ] as const){
    for(const entry of readdirSync(new URL(folder+'/',root),{withFileTypes:true})){
      if(!entry.isFile()||!pattern.test(entry.name))continue
      const path=folder+'/'+entry.name
      paths.push(path)
      files.set(kind+'/'+entry.name,new URL(path,root))
    }
  }
  // SHA-256 of the LF-joined, sorted relative filenames for PDF.js 6.5.438:
  // 168 CMaps, 14 standard fonts, two image codecs. Recheck on upgrades.
  if(sha256(paths.sort().join('\n'))!=='7f578a8f7a0d065974536129a1276e9c0ed678413dbb0ef471ea123a152bc5ad'){
    throw new ProofFailure('unsupported')
  }
  GlobalWorkerOptions.workerSrc=local('pdfjs-dist/legacy/build/pdf.worker.mjs').href
  const wasm=local('zxing-wasm/reader/zxing_reader.wasm')
  const binary=new Uint8Array(readFileSync(wasm))
  if(sha256(binary)!==ZXING_WASM_SHA256)throw new ProofFailure('decoder')
  await prepareZXingModule({fireImmediately:true,overrides:{wasmBinary:binary.buffer,locateFile:()=>wasm.href}})
  return class LocalFiles {
    async fetch({kind,filename}:{kind:string;filename:string}){
      const url=files.get(kind+'/'+filename)
      if(!url)throw new Error('Missing PDF resource')
      return new Uint8Array(readFileSync(url))
    }
  }
}

let prepared:ReturnType<typeof prepare>|undefined

async function raster(pdf:PDFDocumentProxy,n:number,quality:TallyQuality){
  const page=await pdf.getPage(n)
  try{
    const basis=page.getViewport({scale:1})
    const plan=renderPlan(basis.width,basis.height,quality,n,'tally')
    const viewport=page.getViewport({scale:plan.scale})
    // A 4,252 pt page at the side limit rounds to 6,000.000000000001 px.
    const canvas=createCanvas(Math.min(6000,Math.ceil(viewport.width)),Math.min(6000,Math.ceil(viewport.height)))
    try{
      const ctx=canvas.getContext('2d',{alpha:false})
      await page.render({canvas:canvas as unknown as HTMLCanvasElement,
        canvasContext:ctx as unknown as CanvasRenderingContext2D,
        viewport,background:'#ffffff',intent:'print'}).promise
      return {
        image:ctx.getImageData(0,0,canvas.width,canvas.height),limited:plan.limited,
        size:{width:basis.width*25.4/72,height:basis.height*25.4/72},
      }
    }finally{canvas.width=canvas.height=1}
  }finally{page.cleanup()}
}

/** One local PDF per CLI child. The parent controls the child's time budget. */
export async function scanTallyPdf(bytes:Uint8Array,format:TallyFormat,quality:TallyQuality,
  onPage?:(page:number,pages:number)=>void):Promise<TallyScan>{
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX_PDF)throw new ProofFailure('pdfSize')
  if(!new TextDecoder().decode(bytes.subarray(0,1024)).includes('%PDF-'))throw new ProofFailure('badPdf')
  if(!TALLY_FORMATS.includes(format)||(quality!=='normal'&&quality!=='fine'))throw new ProofFailure('unsupported')
  let task:ReturnType<typeof getDocument>|undefined
  let stage:ProofFault='unsupported',active=0
  try{
    const BinaryDataFactory=await (prepared??=prepare())
    stage='badPdf'
    // PDF.js transfers its input. Copy just the supplied view (including when
    // stdin supplied a pooled Node Buffer) so the caller retains its bytes.
    task=getDocument({data:new Uint8Array(bytes),verbosity:0,BinaryDataFactory,useWorkerFetch:false,
      disableStream:true,disableRange:true,disableAutoFetch:true,enableXfa:false,stopAtErrors:true,
      useSystemFonts:false,disableFontFace:true,isImageDecoderSupported:false,isOffscreenCanvasSupported:false,
      disableWorkerRendering:true,maxImageSize:32_000_000,canvasMaxAreaInBytes:64_000_000})
    const pdf=await task.promise
    const pages=pdf.numPages
    if(pages>MAX_PAGES)throw new ProofFailure('tooManyPages')
    if(pages<1||pdf.isPureXfa)throw new ProofFailure('badPdf')
    const result:TallyScan={pages,hits:[],limited:[],sizes:[]}
    for(let n=1;n<=pages;n++){
      active=n
      try{onPage?.(n,pages)}catch{throw new ProofFailure('aborted',n)}
      stage='render'
      const {image,limited,size}=await raster(pdf,n,quality)
      if(limited)result.limited.push(n)
      result.sizes.push(size)
      stage='decoder'
      const reads=await decodeTallyPage(image,format)
      if(reads.length>TALLY_LIMITS.perPage||reads.length+result.hits.length>TALLY_LIMITS.perFile){
        throw new ProofFailure('tooManyCodes',n)
      }
      for(const hit of reads)result.hits.push({...hit,page:n})
    }
    return result
  }catch(error){
    if(error instanceof ProofFailure)throw new ProofFailure(error.code,active)
    if(stage==='badPdf'&&error instanceof Error&&error.name==='PasswordException')throw new ProofFailure('locked')
    throw new ProofFailure(stage,active)
  }finally{await task?.destroy().catch(()=>{})}
}
