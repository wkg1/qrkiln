import type {Point,Ring} from './types'
import type {Labeler} from './plan'
import {signedArea} from './contours'
import {PlanError} from './plan'

// Sampling fonts via the local text shaper keeps ligatures, kerning, scripts
// and fallbacks intact. Only the outline vertices ever leave this module.
const font='800 144px "Manrope","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif'
let scratch:HTMLCanvasElement|undefined

function simplify(ring:Ring, tolerance:number):Ring {
  const n=ring.length
  if(n<5) return ring
  const keep=new Uint8Array(n+1)
  keep[0]=1
  const work=[0,n]
  while(work.length){
    const b=work.pop()!,a=work.pop()!
    const [x,y]=ring[a], [u,v]=ring[b%n]
    const dx=u-x,dy=v-y, len=dx*dx+dy*dy
    let best=tolerance*tolerance,k=-1
    for(let i=a+1;i<b;i++){
      const tx=ring[i][0]-x,ty=ring[i][1]-y
      const t=len?Math.max(0,Math.min(1,(tx*dx+ty*dy)/len)):0
      const d=(tx-t*dx)**2+(ty-t*dy)**2
      if(d>best){best=d;k=i}
    }
    if(k>=0){keep[k]=1;work.push(a,k,k,b)}
  }
  return ring.filter((_,i)=>keep[i])
}

// Marching squares, directed around the ink. The sample has an empty border.
// Interpolate on a shared edge once, including at diagonal saddles.
export function alphaRings(data:Uint8ClampedArray, width:number, height:number):Ring[]{
  const points=new Map<number,Point>()
  const next=new Map<number,number>()
  const corners=[0,1,width+1,width]
  for(let y=0;y<height-1;y++){
    for(let x=0;x<width-1;x++){
      const k=y*width+x, a=k*4+3
      const mask=(data[a]>>7)|((data[a+4]>>7)<<1)|((data[a+(width+1)*4]>>7)<<2)|((data[a+width*4]>>7)<<3)
      if(mask===0||mask===15) continue
      const edge=(i:number)=>{
        const id=2*k+[0,3,2*width,1][i]
        if(!points.has(id)){
          const p=corners[i],q=corners[(i+1)%4]
          const t=Math.max(.04,Math.min(.96,(127.5-data[a+4*p])/(data[a+4*q]-data[a+4*p])))
          const X=x+p%width+(q%width-p%width)*t
          const Y=y+Math.floor(p/width)+(Math.floor(q/width)-Math.floor(p/width))*t
          points.set(id,[X,Y])
        }
        return id
      }
      for(let i=0;i<4;i++){
        if(!(mask&(1<<i)) || (mask&(1<<((i+1)%4)))) continue
        let j=(i+3)%4
        while(mask&(1<<j)) j=(j+3)%4
        next.set(edge(i),edge(j))
      }
    }
  }
  const rings:Ring[]=[]
  for(const [start] of next){
    const ring:Ring=[]
    let p=start
    do{
      if(!next.has(p)) throw new PlanError('font')
      ring.push(points.get(p)!)
      const q=next.get(p)!
      next.delete(p)
      p=q
    }while(p!==start)
    if(Math.abs(signedArea(ring))<1.8) continue
    const reduced=simplify(ring,.46)
    if(reduced.length>2)rings.push(reduced)
  }
  return rings
}

export async function prepareFonts() {
  if (typeof document==='undefined' || !document.fonts) return
  await document.fonts.load(font, 'STUDIO 08').catch(()=>[])
  await document.fonts.ready
}

let last: {text:string,art:ReturnType<Labeler>} | undefined
export const lettering:Labeler = (text) => {
  if(last?.text===text) return last.art
  const canvas=scratch??=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx) throw new PlanError('font')
  ctx.font=font
  if('letterSpacing' in ctx)ctx.letterSpacing='5px'
  const m=ctx.measureText(text)
  const left=Math.ceil(Math.max(0,m.actualBoundingBoxLeft))+8
  canvas.width=Math.ceil(Math.max(m.width,m.actualBoundingBoxRight))+left+12
  canvas.height=Math.ceil(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)+20
  if(canvas.width>8192 || canvas.height>640)throw new PlanError('label')
  ctx.font=font
  if('letterSpacing' in ctx)ctx.letterSpacing='5px'
  ctx.fillStyle='black'
  ctx.fillText(text,left,10+Math.ceil(m.actualBoundingBoxAscent))
  const rings=alphaRings(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const ring of rings) for(const [x,y] of ring){
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  if(!(r>l && b>t)) throw new PlanError('font')
  for(const ring of rings) for(const p of ring){p[0]-=l;p[1]-=t}
  const art={width:r-l,height:b-t,rings}
  last={text,art}
  return art
}
