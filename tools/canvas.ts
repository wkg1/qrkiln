/** Small adapter for deterministic reference exports with the same contour code as the app. */
import {createCanvas, GlobalFonts, Path2D} from '@napi-rs/canvas'
import {fileURLToPath} from 'node:url'
const font=fileURLToPath(new URL('../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',import.meta.url))
GlobalFonts.registerFromPath(font,'Manrope')
Object.assign(globalThis,{
  Path2D,
  document:{createElement:(tag:string)=>{
    if(tag!=='canvas')throw new Error('Canvas adapter does not implement '+tag)
    return createCanvas(1,1)
  }}
})
export {createCanvas}
