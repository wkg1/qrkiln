import {readBarcodes} from 'zxing-wasm/reader'
import {MAX_TALLY_PIXELS,pageBox,ProofFailure,readText} from './proofCore'
import {maskBar,maskMatrix} from './tallyMask'
import {separateBars} from './tallyStripes'
import type {ReaderOptions} from 'zxing-wasm/reader'
import type {Detection} from './proofCore'
import {TALLY_FORMATS,TALLY_LIMITS,linearBarcode} from './tallyTypes'
import type {TallyFormat} from './tallyTypes'

interface Pixels {width:number; height:number; data:Uint8ClampedArray}

/** Read one selected symbology, preserving bytes and leading zeros.
 * Both runtimes supply the same local WASM to the reader before calling this.
 * Unsupported data remains visible as an unusable hit instead of disappearing. */
export function decodeTallyPage(image:Pixels,format:TallyFormat){
  return decodePage(image,format,false)
}
export function decodeProofPage(image:Pixels){
  return decodePage(image,'QRCode',true)
}
async function decodePage(image:Pixels,format:TallyFormat,proof:boolean):Promise<Detection[]>{
  const {width,height,data}=image
  if(!TALLY_FORMATS.includes(format)||!Number.isInteger(width)||!Number.isInteger(height)||
      width<=0||height<=0||width>6000||height>6000||width*height>MAX_TALLY_PIXELS+12_000||
      !(data instanceof Uint8ClampedArray)||data.length!==4*width*height)throw new ProofFailure('decoder')
  try{
    // The WASM API only needs dimensions and straight RGBA bytes. Node canvas
    // supplies those without the browser-specific ImageData methods.
    // On linear symbols multi-scale passes can produce conflicting readings
    // over the same bars. Use the full resolution for all line validation.
    const linear=linearBarcode(format)
    const opts:ReaderOptions={formats:[format],textMode:'Plain',
      tryHarder:true,tryRotate:true,tryDownscale:!linear,tryInvert:true,returnErrors:false,
      minLineCount:3,maxNumberOfSymbols:0,eanAddOnSymbol:'Ignore'}
    const budget={pixels:width*height*6,strips:TALLY_LIMITS.perPage*3}
    const hits:Detection[]=[]
    let source=image
    // The WASM build can return exactly 256 symbols with the documented
    // unlimited setting. Recover any remaining reads after masking this pass.
    // With linear codes also check the gaps covered by a merged rectangle.
    for(let pass=1;;pass++){
      const reads=await readBarcodes(source as ImageData,opts)
      if(reads.length+hits.length>TALLY_LIMITS.perPage)throw new ProofFailure('tooManyCodes')
      if(!reads.length)break
      let again=reads.length>=255
      const start=hits.length
      for(const r of reads){
        if(!r.isValid)continue
        const p=r.position
        const box=pageBox([p.topLeft,p.topRight,p.bottomRight,p.bottomLeft],width,height)
        const plain=r.format===format&&r.contentType==='Text'&&r.sequenceSize<0&&
          (format!=='Code128'||r.symbologyIdentifier===']C0')&&
          (format!=='DataMatrix'||r.symbologyIdentifier===']d1'||r.symbologyIdentifier===']d4')
        const code=(proof?r.sequenceSize<=1:plain)?readText(r.bytes):''
        const text=format==='EAN13'&&!/^\d{13}$/.test(code)?'':code
        if(linear){
          const parts=await separateBars(source,r,box,opts,budget)
          if(parts.boxes.length>1)again=true
          for(const mark of parts.boxes)hits.push({text:parts.uncertain?'':text,box:mark})
        }else hits.push({text,box})
        if(hits.length>TALLY_LIMITS.perPage)throw new ProofFailure('tooManyCodes')
      }
      if(!again)break
      if(pass>=6||hits.length===start)throw new ProofFailure('decoder')
      if(source===image)source={width,height,data:data.slice()}
      if(linear){
        for(let i=start;i<hits.length;i++)maskBar(source,hits[i].box)
      }else for(const r of reads)if(r.isValid)maskMatrix(source,r)
    }
    hits.sort((a,b)=>a.box.top-b.box.top||a.box.left-b.box.left)
    // A single raster pixel can shift the top of one symbol in an aligned
    // row. Anchor each row at its first top edge so the ordering is transitive.
    if(!proof)for(let i=0;i<hits.length;){
      let end=i+1
      while(end<hits.length&&(hits[end].box.top-hits[i].box.top)*height<=2.000001)end++
      if(end-i>1){
        const row=hits.slice(i,end).sort((a,b)=>a.box.left-b.box.left||a.box.top-b.box.top)
        hits.splice(i,end-i,...row)
      }
      i=end
    }
    return hits
  }catch(err){
    if(err instanceof ProofFailure)throw err
    throw new ProofFailure('decoder')
  }
}
