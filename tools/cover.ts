import {createCanvas} from './canvas'
import {GlobalFonts} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
import {defaults,makePlan} from '../src/plan'
import {drawModel,home} from '../src/render'
import {lettering} from '../src/lettering'
import {appUrl} from '../src/locale'

GlobalFonts.registerFromPath('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2','Plex Mono')
const canvas=createCanvas(1200,630),c=canvas.getContext('2d')
c.fillStyle='#eff0ec'
c.fillRect(0,0,1200,630)
c.fillStyle='#d1d3ca'
for(let y=12;y<630;y+=22)for(let x=650;x<1200;x+=22){c.beginPath();c.arc(x,y,1,0,Math.PI*2);c.fill()}
const dark='#20211e'
c.fillStyle='#ffce35'
c.beginPath();c.roundRect(69,78,58,58,15);c.fill()
c.fillStyle=dark
for(const [x,y] of [[80,89],[99,89],[80,108]]){
  c.fillRect(x,y,16,16);c.fillStyle='#ffce35';c.fillRect(x+5,y+5,6,6);c.fillStyle=dark
}
c.fillRect(100,108,6,6);c.fillRect(109,108,6,16);c.fillRect(100,118,12,6)
c.font='800 45px Manrope'
c.letterSpacing='-2px'
c.fillText('QRKiln',141,123)
c.font='800 70px Manrope'
c.letterSpacing='-3px'
c.fillText('Turn a CSV into',65,263)
c.fillText('printable QR tags.',65,346)
c.fillStyle='#51544d'
c.letterSpacing='-.4px'
c.font='600 28px Manrope'
c.fillText('Design a tag and test every code.',69,413)
c.fillText('All in your browser.',69,450)
c.font='500 21px "Plex Mono"'
c.fillStyle=dark
c.letterSpacing='1px'
c.fillText('3MF   /   STL   /   SVG   /   PNG   /   PDF',70,548)
const art=createCanvas(670,624)
drawModel(art.getContext('2d') as unknown as CanvasRenderingContext2D,
  makePlan({payload:appUrl,label:'STUDIO 08'},defaults,lettering),{...home,angle:-.29,zoom:1.08})
c.drawImage(art,551,-5)
writeFileSync('public/share.png',canvas.toBuffer('image/png'))
