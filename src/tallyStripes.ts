import {readBarcodes} from 'zxing-wasm/reader'
import type {ReadResult,ReaderOptions} from 'zxing-wasm/reader'
import {ProofFailure} from './proofCore'
import type {PageBox} from './proofCore'
import {TALLY_LIMITS} from './tallyTypes'

type Surface={width:number;height:number;data:Uint8ClampedArray}
type Budget={pixels:number;strips:number}
type Band={start:number;end:number}
export type Pieces={boxes:PageBox[];uncertain:boolean}

/** ZXing groups successful scan lines. Consecutive identical 1D labels can
 * therefore be returned as one long rectangle across the inter-label gap.
 * Locate candidate bands optically and require a second decode of each one.
 * No division by a guessed label height or the customer's desired quantity. */
export async function separateBars(image:Surface,r:ReadResult,full:PageBox,opts:ReaderOptions,budget:Budget):Promise<Pieces>{
  const intact={boxes:[full],uncertain:false}
  const review={boxes:[full],uncertain:true}
  const {width,height,data}=image
  const p=r.position,points=[p.topLeft,p.topRight,p.bottomLeft,p.bottomRight]
  const vertical=Math.abs(p.topRight.y-p.topLeft.y)>Math.abs(p.topRight.x-p.topLeft.x)
  const axis=points.map(pt=>vertical?pt.y:pt.x)
  const across=points.map(pt=>vertical?pt.x:pt.y)
  const left=Math.max(0,Math.floor(Math.min(...axis))),right=Math.min((vertical?height:width)-1,Math.ceil(Math.max(...axis)))
  const first=Math.max(0,Math.floor(Math.min(...across))),last=Math.min((vertical?width:height)-1,Math.ceil(Math.max(...across)))
  const length=right-left+1,extent=last-first+1
  if(r.lineCount>=extent||extent<7||length<20)return intact
  budget.pixels-=extent*length
  if(budget.pixels<0)throw new ProofFailure('decoder')
  // Scan perpendicular to the bars. Per-line contrast works for inverted
  // symbols and off-white stock. Hysteresis keeps anti-aliasing to one edge.
  const values=new Uint16Array(length),edges=new Uint16Array(extent)
  for(let i=0;i<extent;i++){
    let lo=1020,hi=0
    const step=vertical?width*4:4
    let at=4*(vertical?left*width+first+i:(first+i)*width+left)
    for(let j=0;j<length;j++,at+=step){
      const luma=data[at]+2*data[at+1]+data[at+2]
      values[j]=luma
      if(luma<lo)lo=luma
      if(luma>hi)hi=luma
    }
    if(hi-lo<96)continue
    const low=lo+(hi-lo)*0.36,high=hi-(hi-lo)*0.36
    let level=values[0]>(high+low)/2,count=0
    for(const v of values){
      if(level?v<low:v>high){count++;level=!level}
    }
    edges[i]=count
  }
  const threshold=Math.max(12,Math.min(edges[0],edges[extent-1])*0.6)
  const bands:Band[]=[]
  for(let i=0;i<extent;){
    if(edges[i]<threshold){i++;continue}
    const start=i
    while(i<extent&&edges[i]>=threshold)i++
    if(i-start>=3)bands.push({start:start+first,end:i-1+first})
  }
  if(bands.length<2){
    // An exceptionally tall read with many failed lines and no separable
    // bars may contain overprinted content. Do not silently count it as one.
    const coverage=bands.length?(bands[0].end-bands[0].start+1)/extent:0
    return coverage<0.9&&extent-r.lineCount>Math.max(4,extent*0.25)?review:intact
  }
  for(let i=1;i<bands.length;i++){
    // A one- or two-pixel break could be a scratch across a single symbol.
    if(bands[i].start-bands[i-1].end<=3)return review
  }
  const pad=Math.ceil(length/4)
  const a=Math.max(0,left-pad),b=Math.min((vertical?height:width)-1,right+pad)
  const boxes:PageBox[]=[]
  let coverage=0
  for(const band of bands){
    const x=vertical?band.start:a,y=vertical?a:band.start
    const w=vertical?band.end-band.start+1:b-a+1,h=vertical?b-a+1:band.end-band.start+1
    budget.pixels-=w*h
    if(budget.pixels<0||--budget.strips<0)throw new ProofFailure('decoder')
    const pixels=new Uint8ClampedArray(w*h*4)
    for(let i=0;i<h;i++){
      const off=((y+i)*width+x)*4
      pixels.set(data.subarray(off,off+4*w),4*w*i)
    }
    const crop={data:pixels,width:w,height:h} as ImageData
    const check=await readBarcodes(crop,opts)
    const verified=check.find(c=>{
      if(!c.isValid||c.format!==r.format||c.symbologyIdentifier!==r.symbologyIdentifier||
          c.bytes.length!==r.bytes.length||!c.bytes.every((v,i)=>v===r.bytes[i]))return false
      const q=c.position
      const lines=[q.topLeft,q.topRight,q.bottomLeft,q.bottomRight].map(t=>vertical?t.y+y:t.x+x)
      return Math.abs(Math.min(...lines)-left)<=length*0.15&&Math.abs(Math.max(...lines)-right)<=length*0.15
    })
    if(!verified)continue
    coverage+=verified.lineCount
    const t=verified.position
    const corners=[t.topLeft,t.topRight,t.bottomRight,t.bottomLeft]
    const xs=corners.map(c=>Math.min(width,Math.max(0,c.x+x))),ys=corners.map(c=>Math.min(height,Math.max(0,c.y+y)))
    const x1=Math.min(...xs),y1=Math.min(...ys),x2=Math.max(...xs),y2=Math.max(...ys)
    if(x1>=x2||y1>=y2)return review
    boxes.push({left:x1/width,top:y1/height,width:(x2-x1)/width,height:(y2-y1)/height})
    if(boxes.length>TALLY_LIMITS.perPage)throw new ProofFailure('tooManyCodes')
  }
  if(boxes.length<2||coverage<r.lineCount*0.9)return review
  return {boxes,uncertain:false}
}
