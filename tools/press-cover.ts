/** Render original two-ink book art with the exact first sample QR. */
import {createCanvas} from './canvas'
import {Image,GlobalFonts} from '@napi-rs/canvas'
import {writeFileSync,readFileSync} from 'node:fs'
import {h} from 'preact'
import render from 'preact-render-to-string'
import {Lighthouse} from '../src/pressBook'
import {pressItems,PRESS_DEFAULTS} from '../src/pressInput'
import {bookCsv} from '../src/pressExamples'
import {planPress} from '../src/pressArt'
import jsQR from 'jsqr'
import assert from 'node:assert/strict'

const {grid,codes}=planPress(pressItems(bookCsv('en'),PRESS_DEFAULTS),PRESS_DEFAULTS)
const ink='#152f42',paper='#fffdf7'
GlobalFonts.registerFromPath('node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2','Newsreader')
GlobalFonts.registerFromPath('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2','Plex')
const lighthouse=new Image(960,1334)
const source=render(h(Lighthouse,{})).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1334" ')
lighthouse.src=Buffer.from(source)
await lighthouse.decode()
const logo=new Image(54,54)
logo.src=readFileSync('public/icon.svg')
await logo.decode()
const page=createCanvas(1600,1112)
const p=page.getContext('2d')
p.fillStyle=paper;p.fillRect(0,0,1600,1112)
p.drawImage(lighthouse,0,0,800,1112)
p.fillStyle=ink
p.font='500 23px Plex';p.letterSpacing='4px'
p.fillText('SOUNDINGS',892,101)
p.fillText('01',1465,101)
p.fillRect(892,128,610,2)
p.fillStyle='#eca725'
p.fillRect(892,241,74,9)
p.letterSpacing='3px';p.fillStyle=ink
p.font='500 26px Plex'
p.fillText('CHAPTER 01',892,305)
p.letterSpacing='-2px';p.font='500 103px Newsreader'
p.fillText('The tide line',887,429,611)
const size=grid.total*8
p.fillStyle='#d2cec3';p.fillRect(1200-size/2-1,556-1,size+2,size+2)
p.fillStyle='white';p.fillRect(1200-size/2,556,size,size)
p.save()
p.translate(1200-size/2+32,556+32)
p.fillStyle='#000'
for(const [k,bit] of codes[0]!.bits.entries()) if(bit) p.fillRect((k%grid.modules)*8,Math.floor(k/grid.modules)*8,8,8)
p.restore()
p.letterSpacing='0px'
p.fillStyle=ink;p.font='480 35px Newsreader';p.textAlign='center'
p.fillText('Listen to this chapter',1200,914)
p.font='500 23px Plex';p.fillText('01',1200,1033)
p.fillRect(1115,1026,42,2);p.fillRect(1241,1026,42,2)
let shade=p.createLinearGradient(0,0,1600,0)
for(const [x,c] of [[0,'#fff1'],[.075,'#422d0d06'],[.4,'#fff1'],[.48,'#5147351a'],[.5,'#2316036d'],[.52,'#23160325'],[.59,'#e6e0d512'],[.83,'#fff1'],[1,'#2316030b']] as const)shade.addColorStop(x,c)
p.fillStyle=shade;p.fillRect(0,0,1600,1112)

function bound(w:number,h:number,x:number,y:number,scale:number,angle:number,poster:boolean){
  const canvas=createCanvas(w,h)
  const c=canvas.getContext('2d')
  const bg=c.createRadialGradient(x,y,0,x,y,w*.63)
  bg.addColorStop(0,'#f0eee6');bg.addColorStop(1,'#d4d9d3')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  if(poster){
    const white=c.createLinearGradient(0,0,674,0)
    white.addColorStop(0,'#fcfaf3');white.addColorStop(.50,'#fcfaf3');white.addColorStop(1,'#fcfaf300')
    c.fillStyle=white;c.fillRect(0,0,674,h)
  }
  c.save()
  c.translate(x,y);c.rotate(angle);c.scale(scale,scale)
  c.shadowColor='#11203158';c.shadowBlur=w*.044;c.shadowOffsetY=h*.039;c.shadowOffsetX=-11
  c.fillStyle=ink;c.beginPath();c.roundRect(-811,-550,1622,1142,10);c.fill()
  c.shadowColor='transparent'
  c.fillStyle='#c2bba9';c.fillRect(-801,-534,1602,1116)
  c.fillStyle='#e1daca';c.fillRect(-801,-534,1602,1106)
  c.drawImage(page,-800,-556);c.restore()
  if(poster){
    c.drawImage(logo,62,75,52,52);c.fillStyle='#20272b';c.font='800 36px Manrope';c.letterSpacing='-1.4px'
    c.fillText('QRKiln',127,114)
    c.font='500 42px Newsreader';c.fillText('/  Press',253,114)
    c.font='520 84px Newsreader';c.letterSpacing='-3px'
    c.fillText('QR codes',58,264);c.fillText('for books.',58,349)
    c.fillStyle='#3d545d';c.letterSpacing='0px';c.font='660 25px Manrope'
    c.fillText('One CSV. 60 chapters.',62,426)
    c.fillText('Every graphic checked.',62,463)
    c.font='500 18px Plex';c.letterSpacing='.65px';c.fillText('SVG  /  PNG  /  PDF  /  ZIP',62,554)
  }
  const decoded=jsQR(c.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'})
  assert.equal(decoded?.data,codes[0]!.item.url)
  return canvas.toBuffer('image/jpeg',92)
}
writeFileSync('examples/press/book.jpg',bound(1280,1032,640,495,.662,-.085,false))
writeFileSync('examples/press/cover.jpg',bound(1200,630,825,304,.411,-.107,true))
