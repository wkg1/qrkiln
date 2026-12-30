import jsQR from 'jsqr'
import {readToolpath, type Stroke} from './gcode'
import type {Settings} from './types'

/** The same bottom-left plate coordinates used in the 3MF build. */
export type Target = {index:number, x:number, y:number, width:number, height:number, payload:string}
export type SliceRow = {
  index:number
  match:'ok'|'fragile'|'unreadable'|'wrong'|'missing'
  /** True only when the decoded payload matches the expected job. */
  top:boolean
  stack:boolean
  tools:number[]
  preview:HTMLCanvasElement
}

const tolerance = .0001 // mm, only for rounding at layer/placement boundaries
const stride = 6
const chunkSize = 1024
const sorted = (values:Set<number>) => Array.from(values).sort((a,b)=>a-b)
const pause = () => new Promise<void>(resolve=>setTimeout(resolve,0))

/** Keep only the relief, in bounded chunks (24 bytes per segment). The
 * scratch canvas can then be reused for the entire plate, one tag at a time. */
class Region {
  private chunks:Float32Array[] = []
  private used = 0
  readonly tools = new Set<number>()
  hasBase = false
  overshoot = 0
  constructor(readonly target:Target) {}

  contains(s:Stroke) {
    const {x,y,width,height} = this.target
    // Both ends must be on the same tag. A long purge or connecting line
    // crossing several tags cannot be attributed to one of their designs.
    return Math.min(s.x0,s.x1)>=x-tolerance && Math.max(s.x0,s.x1)<=x+width+tolerance &&
      Math.min(s.y0,s.y1)>=y-tolerance && Math.max(s.y0,s.y1)<=y+height+tolerance
  }

  add(s:Stroke) {
    // Canvas silently keeps the preceding stroke width if assigned zero.
    if (!(Math.fround(s.width)>0)) throw new RangeError('invalid')
    const k = (this.used++ % chunkSize)*stride
    if (!k) this.chunks.push(new Float32Array(chunkSize*stride))
    const data = this.chunks[this.chunks.length-1]
    data[k]=s.x0-this.target.x
    data[k+1]=s.y0-this.target.y
    data[k+2]=s.x1-this.target.x
    data[k+3]=s.y1-this.target.y
    data[k+4]=s.width
    data[k+5]=s.z
    this.tools.add(s.tool)
  }

  async draw(ctx:CanvasRenderingContext2D, highest:number, top:boolean) {
    const z = Math.fround(highest)
    let remaining = this.used, count = 0, since = performance.now()
    for (const data of this.chunks) {
      const end = Math.min(remaining,chunkSize)*stride
      for (let k=0;k<end;k+=stride) {
        if ((data[k+5]===z)!==top) continue
        ctx.lineWidth = data[k+4]
        ctx.beginPath()
        ctx.moveTo(data[k],data[k+1])
        ctx.lineTo(data[k+2],data[k+3])
        ctx.stroke()
        count++
      }
      remaining -= chunkSize
      if (remaining>0 && performance.now()-since>32) {
        await pause()
        since=performance.now()
      }
    }
    if (!top) this.chunks.length = 0
    return count
  }
}

function decode(ctx:CanvasRenderingContext2D, expected:string) {
  const {width,height} = ctx.canvas
  const image = ctx.getImageData(0,0,width,height)
  const code = jsQR(image.data,width,height,{inversionAttempts:'dontInvert'})
  if (!code) return 'unreadable'
  // jsQR can omit undecodable byte segments from its display text. Compare
  // the full byte sequence so an unexpected suffix cannot pass as a match.
  const bytes = new TextEncoder().encode(expected)
  return code.binaryData.length===bytes.length && code.binaryData.every((x,i)=>x===bytes[i])
    ? 'ok' : 'wrong'
}

async function inspectRegion(region:Region, highest:number, ctx:CanvasRenderingContext2D):Promise<SliceRow> {
  const {index,width,height,payload} = region.target
  const longest = Math.max(width,height)
  const preview = document.createElement('canvas')
  preview.width = Math.max(1,Math.round(width*224/longest))
  preview.height = Math.max(1,Math.round(height*224/longest))
  const thumb = preview.getContext('2d')
  if (!thumb) throw new RangeError('unsupported')
  thumb.fillStyle = '#fff'
  thumb.fillRect(0,0,preview.width,preview.height)
  const tools = sorted(region.tools)
  if (!tools.length) return {index,match:'missing',top:false,stack:false,tools,preview}

  // Preserve the slicer's actual bead widths and round ends. A shared
  // scale on both axes avoids stretching modules for non-square tags.
  const scale = Math.min(1024/longest,Math.max(12,420/width))
  const canvas = ctx.canvas
  const w = Math.ceil(width*scale), h = Math.ceil(height*scale)
  if (canvas.width!==w) canvas.width=w
  if (canvas.height!==h) canvas.height=h
  ctx.resetTransform()
  ctx.fillStyle = '#fff'
  ctx.fillRect(0,0,w,h)
  ctx.setTransform(scale,0,0,-scale,0,h)
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#000'
  const surface = await region.draw(ctx,highest,true) ? decode(ctx,payload) : 'unreadable'
  thumb.imageSmoothingQuality = 'high'
  thumb.drawImage(canvas,0,0,preview.width,preview.height)
  // Drawing the lower layers onto the surface gives their projected union.
  const union = await region.draw(ctx,highest,false) ? decode(ctx,payload) : surface
  const top = surface==='ok', stack = union==='ok'
  const match = surface==='wrong'||union==='wrong' ? 'wrong'
    : top&&stack ? 'ok' : top||stack ? 'fragile' : 'unreadable'
  return {index,match,top,stack,tools,preview}
}

/** Only reads motion data. The public result omits both expected and decoded
 * strings. Layers and tool sets describe paths inside the requested footprints. */
export async function inspectSlice(text:string, targets:Target[], settings:Settings,
  progress?:(done:number,total:number)=>void) {
  if (targets.length>100) throw new RangeError('limit')
  const {base,relief,nozzle} = settings
  if (!targets.length || !(base>=1 && base<=8 && relief>=.2 && relief<=2 && nozzle>=.2 && nozzle<=1))
    throw new RangeError('invalid')
  const regions = targets.map(t=>{
    if (!Number.isSafeInteger(t.index) || t.index<0 ||
        ![t.x,t.y,t.width,t.height].every(Number.isFinite) ||
        t.width<1 || t.height<1 || t.width>256 || t.height>256 ||
        typeof t.payload!=='string' || !t.payload.length || t.payload.length>512)
      throw new RangeError('invalid')
    return new Region({...t})
  })
  const layers = new Set<number>(), tools = new Set<number>(), baseTools = new Set<number>()
  let last:Region|undefined
  await pause()
  const {count,estimatedWidth} = readToolpath(text,nozzle,s=>{
    if (s.z<=0) return
    if (!last?.contains(s)) last = regions.find(r=>r.contains(s))
    if (!last) return
    if (s.z>base+relief+tolerance) {
      last.overshoot = Math.max(last.overshoot,s.z)
      return
    }
    if (s.z<=base+tolerance) {
      last.hasBase = true
      baseTools.add(s.tool)
      return
    }
    last.add(s)
    layers.add(s.z)
    tools.add(s.tool)
  })

  const levels = sorted(layers)
  // Use one highest layer across the plate. A tag missing its top layer
  // must not silently pass by substituting a lower one.
  const highest = levels.at(-1) ?? 0
  const rows:SliceRow[] = []
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  if (!ctx) throw new RangeError('unsupported')
  try {
    for (const region of regions) {
      await pause()
      rows.push(await inspectRegion(region,highest,ctx))
      progress?.(rows.length,regions.length)
    }
  } finally {
    canvas.width = canvas.height = 1
  }
  // Extra model layers can cover a perfectly readable relief. A partial
  // plate can also have a base under some tags but not others.
  const noBase = regions.filter(r=>!r.hasBase).map(r=>r.target.index)
  const above = regions.filter(r=>r.overshoot).map(r=>r.target.index)
  const highestExtra = Math.max(0,...regions.map(r=>r.overshoot))
  return {rows,count,layers:levels,tools:sorted(tools),baseTools:sorted(baseTools),estimatedWidth,noBase,above,highestExtra}
}
