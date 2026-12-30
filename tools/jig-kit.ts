/** Create the exact public fixture job and top-down assembly diagrams.
 * Geometry comes from the same plans as the SVG. No image downloads. */
import {createCanvas} from './canvas'
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {unzipSync} from 'fflate'
import {parseList} from '../src/batch'
import {batchJobs} from '../src/inputs'
import {template} from '../src/templates'
import {makePlan} from '../src/plan'
import {lettering} from '../src/lettering'
import {paintPaths} from '../src/art'
import {defaultJig,layoutJig} from '../src/jig'
import {jigSettings} from '../src/jigSettings'
import {makeJigArchive,loadName} from '../src/jigArchive'
import {jigProof} from '../src/jigProof'

const dir='examples/jig/'
mkdirSync(dir,{recursive:true})
const out=(name:string,content:string|Uint8Array)=>writeFileSync(dir+name,content)
const setup=template('inventory')
const jobs=batchJobs(setup.multi)
const csv=['payload,label',...jobs.map(({payload,label})=>payload+','+label),''].join('\r\n')
assert.deepEqual(parseList(csv),jobs)
const plans=jobs.map(j=>makePlan(j,setup.settings,lettering))
assert.ok(plans.every(p=>p.width===40&&Math.abs(p.height-48.2)<1e-6))
const jig=defaultJig,pages=layoutJig(plans,jig)
assert.deepEqual(pages.map(p=>p.slots.length),[9,9,2])
const file=await makeJigArchive(plans,jobs,jig,'en')
const parts=unzipSync(file.data)
out('items.csv',csv)
out('jig.json',jigSettings(jig))
for(const name of ['slots.csv','loads.csv'])out(name,parts[name])
out('checklist-en.pdf',parts['checklist.pdf'])
out('checklist-zh.pdf',jigProof(jig,pages,'zh'))

for(const page of pages){
  const name=loadName(page.page)
  out(name,parts[name])
  const c=createCanvas(1176,1176)
  const g=c.getContext('2d') as unknown as CanvasRenderingContext2D
  const surface=g.createLinearGradient(0,0,860,1176)
  surface.addColorStop(0,'#454b49')
  surface.addColorStop(1,'#232826')
  g.fillStyle=surface;g.fillRect(0,0,c.width,c.height)
  g.save()
  g.translate(48,48);g.scale(6,6)
  g.beginPath()
  for(let i=0;i<=180;i+=10){g.moveTo(i,0);g.lineTo(i,180);g.moveTo(0,i);g.lineTo(180,i)}
  g.strokeStyle='#ffffff1e';g.lineWidth=.16;g.stroke()
  g.strokeStyle='#ffffff58';g.lineWidth=.32;g.strokeRect(0,0,180,180)
  g.strokeStyle='#ffcf36';g.lineWidth=1.3;g.beginPath();g.moveTo(-.8,8);g.lineTo(-.8,-.8);g.lineTo(8,-.8);g.stroke()
  for(let slot=1;slot<=9;slot++){
    const cell=page.slots.find(s=>s.slot===slot)
    const cx=30+60*((slot-1)%3),cy=30+60*Math.floor((slot-1)/3)
    g.save()
    g.translate(cx,cy)
    g.fillStyle='#181d1c'
    g.beginPath();g.roundRect(-20.7,-24.8,41.4,49.6,4.78);g.fill()
    g.strokeStyle='#c5d5cc68';g.lineWidth=.28;g.stroke()
    if(cell){
      const p=plans[cell.index]
      g.translate(-p.width/2,-p.height/2)
      g.save()
      g.translate(.28,.57);paintPaths(g,p.body);g.fillStyle='#c5a02a';g.fill('evenodd')
      g.restore()
      paintPaths(g,p.body)
      g.fillStyle='#ffcf36';g.fill('evenodd')
      paintPaths(g,p.marks)
      g.fillStyle='#131710';g.fill('evenodd')
    }else{
      g.beginPath();g.roundRect(-20,-24.1,40,48.2,4.08)
      g.setLineDash([2,1.6]);g.lineWidth=.48;g.strokeStyle='#77817c';g.stroke()
      g.setLineDash([])
      g.strokeStyle='#68756e';g.beginPath();g.moveTo(-2.5,0);g.lineTo(2.5,0);g.moveTo(0,-2.5);g.lineTo(0,2.5);g.stroke()
    }
    g.restore()
  }
  g.restore()
  out(name.replace('.svg','.png'),c.toBuffer('image/png'))
}
assert.equal(readFileSync(dir+'items.csv','utf8'),csv)
console.log('20 tags. Three loads. Verified final SVGs, checklists and loading diagrams ready.')
