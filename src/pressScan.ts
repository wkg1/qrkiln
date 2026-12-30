import jsQR from 'jsqr'
import type {PressCode,PressGrid} from './pressTypes'
import type {PressRead} from './pressBundle'

/** Compare actual produced pixels, including the white margin. A QR may still
 * decode with errors, so inspect every module center before scanning its bytes. */
export function pressPixels(code:PressCode,grid:PressGrid,rgba:Uint8ClampedArray,side:number) {
  const step=side/grid.total
  if(!Number.isSafeInteger(step)||step<1||rgba.length!==side*side*4||code.bits.length!==grid.modules**2) return false
  for(let y=0;y<grid.total;y++){
    const cy=Math.floor((y+.5)*step)*side
    for(let x=0;x<grid.total;x++){
      const offset=(cy+Math.floor((x+.5)*step))*4
      const within=Math.min(x,y)>=4&&Math.max(x,y)<grid.total-4
      const ink=within&&code.bits[(y-4)*grid.modules+(x-4)]
      const expected=ink?0:255
      if(rgba[offset+3]!==255||rgba[offset]!==expected||rgba[offset+1]!==expected||rgba[offset+2]!==expected)return false
    }
  }
  const read=jsQR(rgba,side,side,{inversionAttempts:'dontInvert'})
  if(!read)return false
  const target=new TextEncoder().encode(code.item.url)
  return read.binaryData.length===target.length&&read.binaryData.every((b,i)=>b===target[i])
}

export function browserPressScan():PressRead{
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)throw new Error('canvas')
  return async(code,grid,kind,bytes)=>{
    const blob=new Blob([bytes],{type:kind==='png'?'image/png':'image/svg+xml'})
    const url=URL.createObjectURL(blob)
    try{
      const img=new Image()
      img.src=url
      await img.decode()
      const side=kind==='png'?grid.pixels:grid.total*8
      if(kind==='png'&&(img.naturalWidth!==side||img.naturalHeight!==side))return false
      canvas.width=canvas.height=side
      ctx.imageSmoothingEnabled=false
      ctx.drawImage(img,0,0,side,side)
      const result=pressPixels(code,grid,ctx.getImageData(0,0,side,side).data,side)
      // Yield to the browser between scans for cancellation and accessible progress.
      await new Promise(resolve=>setTimeout(resolve,0))
      return result
    }finally{ URL.revokeObjectURL(url) }
  }
}
