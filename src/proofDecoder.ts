import {prepareZXingModule,readBarcodes} from 'zxing-wasm/reader'
import binary from 'zxing-wasm/reader/zxing_reader.wasm'
import {pageBox,readText,MAX_CODES} from './proofCore'

const worker=self as unknown as {
  onmessage:((message:MessageEvent<ImageData>)=>void)|null
  postMessage:(v:unknown)=>void
}
prepareZXingModule({overrides:{wasmBinary:binary.buffer,locateFile:()=> 'embedded/zxing_reader.wasm'}})
worker.onmessage=async({data})=>{
  try{
    const reads=await readBarcodes(data,{formats:['QRCode'],textMode:'Plain',tryHarder:true,tryInvert:true,
      tryRotate:true,tryDownscale:true,returnErrors:false,maxNumberOfSymbols:0})
    if(reads.length>MAX_CODES){worker.postMessage({fault:'tooManyCodes'});return}
    const hits=reads.filter(r=>r.isValid).map(r=>{
      const p=r.position
      return {text:r.sequenceSize>1?'':readText(r.bytes),
        box:pageBox([p.topLeft,p.topRight,p.bottomRight,p.bottomLeft],data.width,data.height)}
    })
    // Order is for presentation only. Matching never assumes a reading order on a page.
    hits.sort((a,b)=>a.box.top-b.box.top||a.box.left-b.box.left)
    worker.postMessage({hits})
  }catch{worker.postMessage({fault:'decoder'})}
}
