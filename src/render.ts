import type {Plan,Ring,Point} from './types'
import {paintPaths} from './art'

export interface View {angle:number,tilt:number,zoom:number,flat:boolean}
export const home: View={angle:-.305,tilt:.515,zoom:1,flat:false}
type Context=CanvasRenderingContext2D
type Projection=(x:number,y:number,z:number)=>[number,number,number]
const clamp=(a:number)=>Math.max(0, Math.min(Math.round(a),255))
function shade(hex:string,f:number,add=0) {
  const x=parseInt(hex.slice(1),16)
  return 'rgb('+[x>>16,x>>8&255,x&255].map(v=>clamp(v*f+add)).join(',')+')'
}

let noise:HTMLCanvasElement | undefined
function stipple(ctx:Context, path:Path2D,opacity:number) {
  if(!noise){
    noise=document.createElement('canvas')
    noise.width=noise.height=191
    const g=noise.getContext('2d')!
    const d=g.createImageData(noise.width,noise.height)
    let seed=81
    for(let i=0;i<d.data.length;i+=4){
      seed=seed*16807%2147483647
      d.data[i]=d.data[i+1]=d.data[i+2]=seed%2===0?255:0
      d.data[i+3]=seed%211
    }
    g.putImageData(d,0,0)
  }
  ctx.save()
  ctx.clip(path,'evenodd')
  ctx.resetTransform()
  ctx.globalAlpha=opacity
  ctx.fillStyle=ctx.createPattern(noise,'repeat')!
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
  ctx.restore()
}

// A split wire loop threads the hole. It is displayed as hardware only and
// is deliberately absent from every printable/exportable profile.
function hardware(ctx:Context,p:Plan,project:Projection,scale:number,phase:'under'|'over'|'shadow') {
  if(!p.hole) return
  const {x,y,r}=p.hole
  const radius=r*4.45
  const thickness=Math.min(r*.334,.94)*scale
  const dir=-.46, c=Math.cos(dir), s=Math.sin(dir)
  const tilt=.825, ct=Math.cos(tilt), st=Math.sin(tilt)
  const point=(a:number)=>{
    const u=radius*(1-Math.cos(a)), v=radius*Math.sin(a)
    const x0=x+s*u+ct*c*v
    const y0=y-c*u+ct*s*v
    const z0=p.base*.48-v*st
    return {coord:project(x0,y0,z0),z:z0}
  }
  const segments=[]
  const N=244
  for(let i=0;i<N;i++){
    const a=(i/N)*Math.PI*2, b=(i+1)/N*Math.PI*2
    const start=point(a),end=point(b)
    if(phase==='under'&&start.z>=p.base*.94 || phase==='over'&&start.z<p.base*.94)continue
    segments.push({a,start:start.coord,end:end.coord})
  }
  segments.sort((a,b)=>a.start[2]-b.start[2])
  ctx.save()
  ctx.resetTransform()
  ctx.lineCap='round'
  if(phase==='shadow'){
    ctx.strokeStyle='rgba(0,0,0,.22)';ctx.lineWidth=thickness*2
    ctx.shadowColor='rgba(23,24,21,.6)'
    ctx.shadowOffsetX=scale*.9;ctx.shadowOffsetY=scale*2.2
    ctx.shadowBlur=scale*2.2
    ctx.beginPath()
    for(let i=0;i<=N;i++){
      const {coord:[x0,y0]}=point(i/N*Math.PI*2)
      if(!i)ctx.moveTo(x0,y0);else ctx.lineTo(x0,y0)
    }
    ctx.stroke()
  }else {
    for(const {a,start:[x0,y0],end:[x1,y1]} of segments) {
      const d=Math.hypot(x1-x0,y1-y0)||1
      const ux=(x1-x0)/d,uy=(y1-y0)/d
      const dx=-uy*thickness, dy=ux*thickness
      const g=ctx.createLinearGradient(x0-dx,y0-dy,x0+dx,y0+dy)
      const shine=.7+.26*Math.cos(3*a-1)+.1*Math.cos(8*a)
      const highlight=.38+.18*Math.sin(a-1)
      g.addColorStop(0,'#383b39')
      g.addColorStop(highlight*.52,shade('#bfc2bb',shine))
      g.addColorStop(highlight,'#fcffff')
      g.addColorStop(highlight+.15,shade('#e0e3dc',shine))
      g.addColorStop(.77,shade('#434844',shine))
      g.addColorStop(.91,'#b9bebf')
      g.addColorStop(1,'#595e5a')
      ctx.strokeStyle=g
      ctx.lineWidth=thickness*2
      ctx.beginPath();ctx.moveTo(x0-ux,y0-uy);ctx.lineTo(x1+ux,y1+uy);ctx.stroke()
    }
  }
  ctx.restore()
}

function path(rings:Ring[]){
  const result=new Path2D()
  for(const r of rings){
    result.moveTo(...r[0])
    for(let i=1;i<r.length;i++)result.lineTo(...r[i])
    result.closePath()
  }
  return result
}

/** Orthographic projection of a layered 3D object, rasterized with Canvas.
 * No graphics driver, WebGL, off-site images or model downloads required. */
export function drawModel(ctx:Context,p:Plan,view:View,fast=false) {
  const W=ctx.canvas.width, H=ctx.canvas.height
  ctx.save()
  ctx.resetTransform()
  ctx.clearRect(0,0,W,H)
  const w=p.width,h=p.height
  if(view.flat){
    const s=Math.min(W/(w*1.19),H/(h*1.2))*view.zoom
    ctx.setTransform(s,0,0,s,(W-w*s)/2,(H-h*s)/2)
    ctx.shadowColor='rgba(32,32,22,.12)';ctx.shadowBlur=s*1.5;ctx.shadowOffsetY=s*.5
    ctx.fillStyle=p.paper
    paintPaths(ctx,p.body);ctx.fill('evenodd')
    ctx.shadowColor='transparent'
    ctx.fillStyle=p.ink;paintPaths(ctx,p.marks);ctx.fill('evenodd')
    ctx.restore()
    return
  }
  const ca=Math.cos(view.angle),sa=Math.sin(view.angle)
  const ct=Math.cos(view.tilt),st=Math.sin(view.tilt)
  const yaw=-.24*view.tilt,cy=Math.cos(yaw),sy=Math.sin(yaw)
  const xx=ca*cy-sa*st*sy,xy=sa*cy+ca*st*sy
  const yx=-sa*ct,yy=ca*ct
  const zx=ca*sy+sa*st*cy,zy=sa*sy-ca*st*cy
  const extra=p.hole?p.hole.r*5.8:0
  const spanX=Math.abs(xx)*w+Math.abs(yx)*h+extra*.16
  const spanY=Math.abs(xy)*w+Math.abs(yy)*h+extra*.73
  const size=Math.min((W*.85)/Math.max(w,spanX),(H*.89)/Math.max(h*.86,spanY))*view.zoom
  const ox=W*.5-(xx*w+yx*h+zx*p.base)*.5*size + yx*extra*.35*size
  const oy=H*.5-(xy*w+yy*h+zy*p.base)*.5*size + yy*extra*.34*size
  const project:Projection=(x,y,z)=>[ox+size*(xx*x+yx*y+zx*z),oy+size*(xy*x+yy*y+zy*z),st*y+ct*(cy*z-sy*x)]
  const setZ=(z:number)=>ctx.setTransform(xx*size,xy*size,yx*size,yy*size,ox+zx*z*size,oy+zy*z*size)
  const body=path(p.body),marks=path(p.marks)
  const shadow=(item:Path2D,x:number,y:number,blur:number,alpha:number,color:string)=>{
    ctx.save()
    ctx.fillStyle=color
    ctx.shadowColor='rgba(29,30,20,'+alpha+')'
    ctx.shadowOffsetX=x*size
    ctx.shadowOffsetY=y*size
    ctx.shadowBlur=blur*size
    ctx.fill(item,'evenodd')
    ctx.restore()
  }
  setZ(0)
  const side=shade(p.paper,.69)
  if(!fast) shadow(body,1.6,3.3,3.3,.18,side)
  shadow(body,.66,1.05,1.25,.26,side)
  if(!fast)shadow(body,.13,.24,.36,.28,side)
  if(!fast)hardware(ctx,p,project,size,'shadow')
  hardware(ctx,p,project,size,'under')
  // Render the extrusion in narrow slices for tangent-free, smooth sidewalls.
  const layers=Math.max(2,Math.ceil(Math.abs(st*size*p.base)*1.3))
  for(let k=0;k<layers;k++){
    setZ(p.base*k/layers)
    const t=k/layers
    const g=ctx.createLinearGradient(0,h*.78,w,h*.48)
    const val=.86-.09*Math.exp(-t*12)+.012*Math.sin(t*p.base*31.42)
    g.addColorStop(0,shade(p.paper,val+.05))
    g.addColorStop(.7,shade(p.paper,val-.05))
    g.addColorStop(1,shade(p.paper,val-.19))
    ctx.fillStyle=g
    ctx.fill(body,'evenodd')
  }
  setZ(p.base)
  const light=ctx.createLinearGradient(w*.1,0,w*.75,h)
  light.addColorStop(0,shade(p.paper,1,17))
  light.addColorStop(.67,p.paper)
  light.addColorStop(1,shade(p.paper,.974))
  ctx.fillStyle=light;ctx.fill(body,'evenodd')
  ctx.save()
  ctx.clip(body,'evenodd')
  ctx.strokeStyle='rgba(255,255,255,.52)'
  ctx.lineWidth=.31
  ctx.stroke(body)
  ctx.restore()
  if(!fast)stipple(ctx,body,.067)
  const dark=shade(p.ink,.53)
  if(!fast)shadow(marks,.13,.23,.205,.38,dark)
  const layers2=Math.max(2,Math.ceil(st*size*p.relief))
  ctx.fillStyle=dark
  for(let k=0;k<layers2;k++){
    setZ(p.base+p.relief*k/layers2)
    ctx.fill(marks,'evenodd')
  }
  setZ(p.base+p.relief)
  const ink=ctx.createLinearGradient(0,0,w,h)
  ink.addColorStop(0,shade(p.ink,1,13));ink.addColorStop(.68,p.ink);ink.addColorStop(1,shade(p.ink,.87))
  ctx.fillStyle=ink;ctx.fill(marks,'evenodd')
  if(!fast){
    ctx.lineWidth=.038;ctx.strokeStyle='rgba(255,255,255,.32)';ctx.stroke(marks)
    stipple(ctx,marks,.041)
  }
  hardware(ctx,p,project,size,'over')
  ctx.restore()
}

export function poseAfterDrag(start:View,delta:Point):View {
  return {...start,angle:start.angle+delta[0]*.008,tilt:Math.max(.02,Math.min(1.22,start.tilt+delta[1]*.008))}
}
