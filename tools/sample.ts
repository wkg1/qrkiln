import {createCanvas} from './canvas'
import {writeFileSync,mkdirSync} from 'node:fs'
import {lettering} from '../src/lettering'
import {readBack} from '../src/check'
import {drawFlat,svg} from '../src/art'
import {defaults,makePlan} from '../src/plan'
import {drawModel,home} from '../src/render'
import {stl,threeMF} from '../src/print'
import {makeSolid} from '../src/mesh'
import {printSheet} from '../src/pdf'

const folder=process.argv[2]||'release/samples'
mkdirSync(folder,{recursive:true})
let i=0
const rows=[
  ['https://github.com/wkg1/qrkiln','STUDIO 08'],
  ['WIFI:T:WPA;S:Cafe;P:example123;;','Guest Wi-Fi'],
  ['https://example.org/tea/17','茶室 17'],
  ['Box 018','BOX 018']
]
const models=rows.map(([payload,label])=>{
  const shape=(['keytag','tile','arch','disc'] as const)[i++]
  const p=makePlan({payload,label},{...defaults,shape,width:shape==='keytag'?48:56},lettering)
  console.log(shape,readBack(p,payload),p.width,p.height,p.labelHeight,p.marks.length)
  const canvas=createCanvas(760,650),ctx=canvas.getContext('2d') as unknown as CanvasRenderingContext2D
  drawModel(ctx,p,home)
  ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#eeefeb';ctx.fillRect(0,0,760,650)
  writeFileSync(folder+'/'+shape+'-view.png',canvas.toBuffer('image/png'))
  const c=createCanvas(Math.ceil(p.width*18),Math.ceil(p.height*18))
  drawFlat(c.getContext('2d') as unknown as CanvasRenderingContext2D,p,18,0,true)
  writeFileSync(folder+'/'+shape+'.png',c.toBuffer('image/png'))
  writeFileSync(folder+'/'+shape+'.svg',svg(p))
  writeFileSync(folder+'/'+shape+'.stl',stl(makeSolid(p)))
  writeFileSync(folder+'/'+shape+'.3mf',threeMF([{plan:p,x:6,y:6,name:shape}]))
  return p
})
writeFileSync(folder+'/proof.pdf',printSheet(models,'a4'))
