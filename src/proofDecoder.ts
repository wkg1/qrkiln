import {prepareZXingModule} from 'zxing-wasm/reader'
import binary from 'zxing-wasm/reader/zxing_reader.wasm'
import {ProofFailure} from './proofCore'
import {decodeProofPage,decodeTallyPage} from './tallyRead'
import type {TallyFormat} from './tallyTypes'

type Request={image:ImageData;format?:TallyFormat}
const worker=self as unknown as {
  onmessage:((message:MessageEvent<Request>)=>void)|null
  postMessage:(v:unknown)=>void
}
prepareZXingModule({overrides:{wasmBinary:binary.buffer,locateFile:()=> 'embedded/zxing_reader.wasm'}})
worker.onmessage=async({data:{image,format}})=>{
  try{
    const hits=format?await decodeTallyPage(image,format):await decodeProofPage(image)
    worker.postMessage({hits})
  }catch(e){worker.postMessage({fault:e instanceof ProofFailure?e.code:'decoder'})}
}
