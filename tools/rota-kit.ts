import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {zipSync,strToU8} from 'fflate'
import {GlobalFonts} from '@napi-rs/canvas'
import {createCanvas} from './canvas'
import {drawCard} from '../src/rota/cards'
import {sample,personalLink,before,checkSheet} from '../src/rota/share'
import {toCSV,toCalendar} from '../src/rota/model'
import assert from 'node:assert/strict'
import jsQR from 'jsqr'

GlobalFonts.registerFromPath('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2','IBM Plex Mono')
const dir='examples/rota',out='release'
const week='2027-01-04',edition='QRKiln-Rota-1.1.0'
mkdirSync(dir,{recursive:true})
const kit:Record<string,Uint8Array>={}
for(const zh of [false,true]){
  const {plan,base}=sample(zh,week)
  assert.ok(base)
  const lang=zh?'zh':'en'
  plan.staff.forEach((p,i)=>{
    p.id=base.staff[i].id='0a4b2027cafe000'+(i+1)
  })
  const sheet=checkSheet({plan,base})
  const put=(name:string,data:Uint8Array|string)=>{
    const file=lang+'-'+name
    kit[file]=typeof data==='string'?strToU8(data):data
    writeFileSync(join(dir,file),kit[file])
  }
  put('first.csv',toCSV(base))
  put('second.csv',toCSV(plan))
  put('cafe.json',JSON.stringify(sheet,null,2)+'\n')
  const person=plan.staff[0]
  const card=createCanvas(1080,1800)
  const link=personalLink(plan,person,base,zh)
  drawCard(plan,person,before(base,person.id),zh,link,card as unknown as HTMLCanvasElement)
  assert.equal(jsQR(card.getContext('2d').getImageData(0,0,1080,1800).data,1080,1800)?.data,link)
  put('card.png',card.toBuffer('image/png'))
  put('card.ics',toCalendar(plan,person,zh,new Date('2026-12-31T00:00:00Z')))
}
for (const locale of ['EN','ZH']){
  const name='QRKiln-Rota-Weekly-'+locale+'.xlsx'
  kit[name]=readFileSync(join(dir,name))
  writeFileSync(join(out,name),kit[name])
}
kit['README.md']=readFileSync(join(dir,'README.md'))
kit['rota.html']=readFileSync(join(out,edition+'.html'))
const zip=edition+'-cafe.zip'
writeFileSync(join(out,zip),zipSync(kit,{level:6,mtime:new Date(2026,0,1)}))
const hashes=[edition+'.html',zip,...Object.keys(kit).filter(f=>f.endsWith('.xlsx'))].map(name=>createHash('sha256').update(readFileSync(join(out,name))).digest('hex')+'  '+name)
writeFileSync(join(out,'Rota-SHA256SUMS.txt'),hashes.join('\n')+'\n')
console.log(hashes.join('\n'))
