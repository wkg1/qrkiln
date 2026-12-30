import type {Plan,Ring} from './types'
import type {layout} from './batch'

const n=(v:number)=>String(+v.toFixed(5))

export function pathData(rings:Ring[]) {
  return rings.map(r=>r.map(([x,y],i)=>(i?'L':'M')+n(x)+' '+n(y)).join('')+'Z').join('')
}

/** Output has only vector paths, no fonts, linked assets, scripts or payload attributes. */
export function svg(p:Plan, cut=false):string {
  const paths = cut ? cuttingPaths(p) :
    '<path fill="'+p.paper+'" d="'+pathData(p.body)+'"/>\n<path fill="'+p.ink+'" d="'+pathData(p.marks)+'"/>'
  return svgFile(p.width,p.height,paths)
}

function svgFile(w:number,h:number,paths:string) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+n(w)+'mm" height="'+n(h)+'mm" viewBox="0 0 '+n(w)+' '+n(h)+'" fill-rule="evenodd">\n'+paths+'\n</svg>\n'
}

function cuttingPaths(p:Plan) {
  return '<path fill="#000000" d="'+pathData(p.marks)+'"/>\n<path fill="none" stroke="#ff0000" stroke-width="0.05" d="'+pathData(p.body)+'"/>'
}

export function cutSheet(plans:Plan[],sheet:ReturnType<typeof layout>[number],w:number,h:number) {
  const groups=sheet.map(({index,x,y})=>'<g transform="translate('+n(x)+' '+n(h-y-plans[index].height)+')">'+cuttingPaths(plans[index])+'</g>')
  return svgFile(w,h,groups.join('\n'))
}

export function paintPaths(ctx:CanvasRenderingContext2D,rings:Ring[]){
  ctx.beginPath()
  for(const ring of rings) {
    ctx.moveTo(ring[0][0],ring[0][1])
    for(let i=1;i<ring.length;i++)ctx.lineTo(ring[i][0],ring[i][1])
    ctx.closePath()
  }
}

export function drawFlat(ctx:CanvasRenderingContext2D,p:Plan,scale:number,pad=0,white=false) {
  ctx.save()
  if(white){ctx.fillStyle='white';ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)}
  ctx.translate(pad,pad)
  ctx.scale(scale,scale)
  ctx.fillStyle=p.paper
  paintPaths(ctx,p.body);ctx.fill('evenodd')
  ctx.fillStyle=p.ink
  paintPaths(ctx,p.marks);ctx.fill('evenodd')
  ctx.restore()
}

export function raster(p:Plan,longSide=2400) {
  const scale=longSide/Math.max(p.width,p.height)
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(p.width*scale)
  canvas.height=Math.ceil(p.height*scale)
  const ctx=canvas.getContext('2d')
  if(!ctx) throw Error('Canvas unavailable')
  drawFlat(ctx,p,scale)
  return canvas
}

export async function png(p:Plan) {
  const canvas=raster(p)
  const file=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG failed')),'image/png'))
  return new Uint8Array(await file.arrayBuffer())
}
