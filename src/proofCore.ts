/** Coordinates are relative to the rotated, visible page in the rendered PDF. */
export type PageBox={left:number;top:number;width:number;height:number}
export type Detection={text:string;box:PageBox}
export type Hit=Detection&{page:number}
export type RenderQuality='normal'|'fine'|'preview'|'zoom'
export const MAX_PAGES=500,MAX_CODES=500,MAX_PDF=64*1024*1024
export type ProofFault='pdfSize'|'unsupported'|'badPdf'|'locked'|'tooManyPages'|'geometry'|'render'|'decoder'|'tooManyCodes'|'timeout'|'aborted'
export class ProofFailure extends Error {
  constructor(readonly code:ProofFault,readonly page=0){
    super(code)
    this.name='ProofFailure'
  }
}

export const MAX_TALLY_PIXELS=9_200_000
export function renderPlan(w:number,h:number,quality:RenderQuality,page=0,profile:'proof'|'tally'='proof'){
  if(!Number.isFinite(w+h)||w<1||h<1||w>14400||h>14400||Math.max(w/h,h/w)>24)throw new ProofFailure('geometry',page)
  const preview=quality==='preview'||quality==='zoom'
  const maxSide=preview?(quality==='zoom'?2200:1360):6000
  // Use 216/288 ppi for counts, which are sensitive to a single missed copy.
  // The count budget fits A3 at 216 ppi and A4 at 288 ppi.
  const tally=profile==='tally'
  const target=preview?maxSide/Math.max(w,h):(quality==='fine'?3:2)+(tally?1:0)
  const maxPixels=preview?4_400_000:tally?MAX_TALLY_PIXELS:7_500_000
  const scale=Math.min(target,maxSide/Math.max(w,h),Math.sqrt(maxPixels/(w*h)))
  return {scale,limited:!preview&&scale<target-1e-5,dpi:Math.round(72*scale)}
}

export function readText(bytes:Uint8Array):string{
  if(!bytes.length||bytes.byteLength>512)return ''
  // Literal URL bytes only. Keep the BOM visible so it cannot become a match.
  try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}catch{return ''}
}

export function pageBox(points:readonly {x:number;y:number}[],width:number,height:number):PageBox{
  if(!Number.isFinite(width+height)||width<1||height<1||points.length!==4)throw new ProofFailure('decoder')
  const limit=(v:number)=>Math.min(1,Math.max(v,0))
  const xs=points.map(p=>limit(p.x/width)),ys=points.map(p=>limit(p.y/height))
  const left=Math.min(...xs),top=Math.min(...ys),w=Math.max(...xs)-left,h=Math.max(...ys)-top
  if(!(w>0&&h>0))throw new ProofFailure('decoder')
  return {left,top,width:w,height:h}
}
