declare module 'proof:assets' {
  export const workerPdf:string,workerReader:string
  export const pdfSupport:Record<string,string>
  export const exampleBad:string,exampleGood:string,exampleTable:string
  export const revisionApproved:string,revisionReprint:string,revisionCorrected:string
  export const stockOrder:string
  export const stockPack:typeof tallyPack
  export const tallyOrder:string
  export const tallyPack:{block:number;files:[string,number][];zlib:string}
  export const releaseVersion:string
}
declare module 'zxing-wasm/reader/zxing_reader.wasm' {
  const image:Uint8Array<ArrayBuffer>
  export default image
}
