import type {ReadResult} from 'zxing-wasm/reader'
import type {PageBox} from './proofCore'

type Raster={width:number;height:number;data:Uint8ClampedArray}

/** Draw only in a disposable readback buffer. The PDF and its preview stay intact. */
export function maskBar(image:Raster,box:PageBox){
  const {width:w,height:h,data}=image
  const left=Math.max(0,Math.round(box.left*w)-1)
  const right=Math.min(w,Math.round((box.left+box.width)*w)+2)
  const start=Math.max(0,Math.round(box.top*h)-1)
  const end=Math.min(h,Math.round((box.top+box.height)*h)+2)
  for(let y=start;y<end;y++)data.fill(255,(y*w+left)*4,(y*w+right)*4)
}

// Stay inside the detected quadrilateral, including on rotated art. Using
// the whole enclosing rectangle could hide a second code in a nearby corner.
export function maskMatrix(image:Raster,hit:ReadResult){
  const {width:w,height:h,data}=image
  const p=hit.position
  const quad=[p.topLeft,p.topRight,p.bottomRight,p.bottomLeft]
  const low=Math.max(0,Math.floor(Math.min(...quad.map(q=>q.y))))
  const high=Math.min(h,Math.ceil(Math.max(...quad.map(q=>q.y))))
  for(let y=low;y<high;y++){
    const yc=y+0.5
    const cut:number[]=[]
    for(let i=0;i<4;i++){
      const a=quad[i],b=quad[(i+1)%4]
      if((a.y<=yc)===(b.y<=yc))continue
      cut.push(a.x+(yc-a.y)*(b.x-a.x)/(b.y-a.y))
    }
    if(cut.length!==2)continue
    const left=Math.max(0,Math.round(Math.min(...cut)))
    const right=Math.min(w,Math.round(Math.max(...cut)))
    if(right>left)data.fill(255,(y*w+left)*4,(y*w+right)*4)
  }
}
