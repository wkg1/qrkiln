import jsQR from 'jsqr'
import {drawFlat} from './art'
import type {Plan} from './types'

/** Run a separate scanner on a render of the actual traced contours. */
export function readBack(p:Plan,payload:string) {
  const canvas=document.createElement('canvas')
  const scale=Math.max(380/Math.max(p.width,p.height),6/p.qr.pitch)
  const pad=14
  canvas.width=Math.ceil(p.width*scale)+pad*2
  canvas.height=Math.ceil(p.height*scale)+pad*2
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx) return false
  drawFlat(ctx,p,scale,pad,true)
  const raw=ctx.getImageData(0,0,canvas.width,canvas.height)
  const result=jsQR(raw.data,canvas.width,canvas.height,{inversionAttempts:'dontInvert'})
  if (!result) return false
  // jsQR may omit malformed byte segments from its display text. Compare every byte.
  const bytes=new TextEncoder().encode(payload)
  return result.binaryData.length===bytes.length && result.binaryData.every((x,i)=>x===bytes[i])
}
