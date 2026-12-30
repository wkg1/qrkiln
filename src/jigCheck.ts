import jsQR from 'jsqr'
import {pathData} from './art'
import {jigDecimal as n} from './jigSettings'
import type {Jig,JigPage,JigSlot} from './jig'
import type {Job,Plan} from './types'

export class JigCheckError extends Error {
  constructor(public code:'structure'|'placement'|'design'|'scan'|'cancel'|'memory',public item=0){
    super(code)
  }
}

const near=(a:number,b:number)=>Math.abs(a-b)<=0.0000051

function checkCell(s:JigSlot,plan:Plan,jig:Jig,page:number,x:number,y:number){
  const ordinal=s.index+jig.skip
  const capacity=jig.columns*jig.rows
  const cell=ordinal%capacity
  const col=cell%jig.columns, row=Math.floor(cell/jig.columns)
  const centerX=jig.firstX+col*jig.pitchX,centerY=jig.firstY+row*jig.pitchY
  if(page!==Math.floor(ordinal/capacity)+1||s.slot!==cell+1||s.row!==row+1||s.column!==col+1||
    !near(centerX,s.cx)||!near(centerY,s.cy)||!near(x,s.x)||!near(y,s.y)||
    !near(x+plan.width/2,centerX)||!near(y+plan.height/2,centerY)||
    !near(s.width,plan.width)||!near(s.height,plan.height)){
    throw new JigCheckError('placement',s.index+1)
  }
}

/** Decode ink re-parsed from a final SVG in the coordinate frame of the
 * intended blank. This intentionally treats the unmarked substrate as white.
 * Input is internal output only. Never render a user-supplied SVG document. */
function readCell(plan:Plan,payload:string,d:string,dx:number,dy:number){
  const canvas=document.createElement('canvas')
  const k=Math.max(8/plan.qr.pitch,420/Math.max(plan.width,plan.height))
  const pad=16
  canvas.width=Math.ceil(plan.width*k)+pad*2
  canvas.height=Math.ceil(plan.height*k)+pad*2
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)return false
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.setTransform(k,0,0,k,pad+dx*k,pad+dy*k)
  ctx.fillStyle='#000'
  ctx.fill(new Path2D(d),'evenodd')
  const img=ctx.getImageData(0,0,canvas.width,canvas.height)
  const decoded=jsQR(img.data,img.width,img.height,{inversionAttempts:'dontInvert'})
  const bytes=new TextEncoder().encode(payload)
  return !!decoded&&decoded.binaryData.length===bytes.length&&decoded.binaryData.every((x,i)=>x===bytes[i])
}

/** Fail closed for an additional mark, an unexpected cut path, a missing
 * caption, a shift, a skipped item or even a correct code in a wrong slot.
 * Accept only the narrow grammar emitted by jigSvg in this version. */
export async function checkJigPage(svg:string,jig:Jig,page:JigPage,plans:readonly Plan[],jobs:readonly Job[],
  progress?:(item:number)=>Promise<void>){
  const lines=svg.split('\n')
  const header='<svg xmlns="http://www.w3.org/2000/svg" width="'+n(jig.width)+'mm" height="'+n(jig.height)+
    'mm" viewBox="0 0 '+n(jig.width)+' '+n(jig.height)+'" fill-rule="evenodd">'
  const capacity=jig.columns*jig.rows
  const start=Math.max(0,(page.page-1)*capacity-jig.skip)
  const end=Math.min(page.page*capacity-jig.skip,plans.length)
  if(jobs.length!==plans.length||!Number.isInteger(page.page)||page.page<1||end<=start||
    page.slots.length!==end-start||lines.length!==page.slots.length+3||
    lines[0]!==header||lines.at(-2)!=='</svg>'||lines.at(-1)!=='')throw new JigCheckError('structure')
  for(const [i,s] of page.slots.entries()){
    const item=start+i+1
    if(s.index!==item-1)throw new JigCheckError('placement',item)
    const match=/^<g transform="translate\(([\d.]+) ([\d.]+)\)"><path fill="#000000" d="([MLZ\d. -]+)"\/><\/g>$/.exec(lines[i+1])
    if(!match)throw new JigCheckError('structure',item)
    const [,x,y,d]=match
    const plan=plans[s.index]
    checkCell(s,plan,jig,page.page,+x,+y)
    if(d!==pathData(plan.marks))throw new JigCheckError('design',item)
    const cx=jig.firstX+(s.column-1)*jig.pitchX,cy=jig.firstY+(s.row-1)*jig.pitchY
    if(!readCell(plan,jobs[s.index].payload,d,+x+plan.width/2-cx,+y+plan.height/2-cy)){
      throw new JigCheckError('scan',item)
    }
    await progress?.(item)
  }
}
