/** Regenerate the public, deliberately fictitious, 12-table order. */
import {createCanvas} from './canvas'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {strFromU8,unzipSync} from 'fflate'
import {parseList} from '../src/batch'
import {lettering} from '../src/lettering'
import {makePlan} from '../src/plan'
import {paintPaths} from '../src/art'
import {readBack} from '../src/check'
import {onBed} from '../src/plates'
import {template} from '../src/templates'
import {batchJobs} from '../src/inputs'
import {studioPhoto} from '../src/merchant'
import {proofSheet} from '../src/proof'
import {printSheet} from '../src/pdf'
import {makeSolid} from '../src/mesh'
import {stl} from '../src/print'
import {buildFile} from '../src/output'

const source=readFileSync('public/tables.csv','utf8')
const setup=template('tables')
const jobs=batchJobs(setup.multi)
assert.deepEqual(parseList(source),jobs,'Keep public examples in sync with the table template')
const plans=jobs.map(job=>{
  const p=makePlan(job,setup.settings,lettering)
  assert.ok(readBack(p,job.payload))
  return p
})
const bed=220
const plates=onBed(plans,bed)
assert.equal(plates.length,1)
assert.equal(plans.length,12)
const dir=process.argv[2]||'examples'
mkdirSync(dir,{recursive:true})
function write(name:string,data:Uint8Array){
  writeFileSync(dir+'/'+name,data)
}
write('table-01.stl',stl(makeSolid(plans[0])))
write('actual-size.pdf',printSheet(plans,'a4'))
for(const lang of ['en','zh'] as const){
  write('sample-proof-'+lang+'.pdf',proofSheet(plans,{
    lang,shop:lang==='zh'?'码窑演示工作室':'QRKiln Demo Studio',reference:'SAMPLE-001',
    currency:lang==='zh'?'CNY':'USD',unit:lang==='zh'?11.90:4.50,shipping:lang==='zh'?8:6,showPrice:true
  }))
}
const contents=async(format:'3mf'|'cut',slicer:'prusa'|'core'='core')=>{
  const job=await buildFile(plans,{format,slicer,plate:bed,paper:'a4'})
  const pack=unzipSync(job.data)
  assert.equal(Object.keys(pack).length,2)
  return pack
}
const prusa=await contents('3mf','prusa')
const standard=await contents('3mf')
const laser=await contents('cut')
assert.equal(strFromU8(prusa['placement.csv']),strFromU8(standard['placement.csv']))
assert.equal(strFromU8(prusa['placement.csv']),strFromU8(laser['placement.csv']))
write('12-tables-prusa.3mf',prusa['qrkiln-plate-001-prusa.3mf'])
write('12-tables-standard.3mf',standard['qrkiln-plate-001.3mf'])
write('12-tables-cut.svg',laser['qrkiln-plate-001-cut.svg'])
write('placement.csv',prusa['placement.csv'])
const photo=createCanvas(960,960)
studioPhoto(photo as unknown as HTMLCanvasElement,plans[0],{ring:true,surface:'dark'})
write('table-01.jpg',photo.toBuffer('image/jpeg',94))

const plate=createCanvas(1100,1100)
const c=plate.getContext('2d') as unknown as CanvasRenderingContext2D
c.scale(5,5)
c.fillStyle='#343834'
c.fillRect(0,0,bed,bed)
for(let n=0;n<=bed;n+=10){
  c.strokeStyle=n%50===0?'#50554f':'#40453f'
  c.lineWidth=.16
  c.beginPath()
  c.moveTo(n,0);c.lineTo(n,bed)
  c.moveTo(0,n);c.lineTo(bed,n)
  c.stroke()
}
for(const {x,y,index} of plates[0]){
  const p=plans[index]
  c.save()
  c.translate(x,bed-y-p.height)
  c.fillStyle=p.paper
  paintPaths(c,p.body)
  c.fill('evenodd')
  c.fillStyle=p.ink
  paintPaths(c,p.marks)
  c.fill('evenodd')
  c.restore()
}
write('plate.png',plate.toBuffer('image/png'))
console.log('The 12-row demo passed the print, proof and cutting file consistency checks.')
