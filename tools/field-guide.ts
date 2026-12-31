/** Build a self-contained workshop tour from real QRKiln plans and public fixtures.
 * The pages use plain HTML, CSS radio controls and local assets. No analytics. */
import { createCanvas } from './canvas'
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { strToU8, zipSync } from 'fflate'
import { template } from '../src/templates'
import { batchJobs, singleJob } from '../src/inputs'
import { makePlan, diagnose } from '../src/plan'
import { onBed } from '../src/plates'
import { lettering } from '../src/lettering'
import { paintPaths, cutSheet, svg } from '../src/art'
import { printSheet } from '../src/pdf'
import { readBack } from '../src/check'
import { makeSolid } from '../src/mesh'
import { stl } from '../src/print'
import { studioPhoto } from '../src/merchant'
import { parseList } from '../src/batch'
import { guide } from './guide-page'
import { tallyGuide } from './tally-guide'
import { revisionGuide } from './revision-guide'
import { laserGuide } from './jig-guide'

const version = JSON.parse(readFileSync('package.json','utf8')).version
const dir = 'dist/workshop/'
mkdirSync(dir,{recursive:true})
const archive:Record<string,Uint8Array> = {}
const file = (name:string,data:string|Uint8Array)=>{
  archive['workshop/'+name]=typeof data==='string'?strToU8(data):data
  writeFileSync(dir+name,data)
}
const from = (name:string,source:string)=>file(name,readFileSync(source))
const list = (name:'guest'|'tables'|'inventory', w?:number)=>{
  const s=template(name)
  const jobs=s.many?batchJobs(s.multi):[singleJob(s.single)]
  const plans=jobs.map(job=>{
    const plan=makePlan(job,{...s.settings,width:w??s.settings.width},lettering)
    const d=diagnose(plan)
    assert.ok(readBack(plan,job.payload)&&!d.small&&!d.smallText&&!d.lowContrast)
    return plan
  })
  return {jobs,plans}
}
for(const name of ['guest','inventory'] as const){
  const {jobs,plans}=list(name)
  const p=plans[0]
  const c=createCanvas(960,960)
  studioPhoto(c as unknown as HTMLCanvasElement,p,{surface:'dark',ring:false})
  file(name+'.jpg',c.toBuffer('image/jpeg',94))
  file(name+'.pdf',printSheet(plans,'a4'))
  if(name==='guest'){
    assert.equal(jobs.length,1)
    assert.equal(jobs[0].payload,'WIFI:T:WPA;S:Example Guest;P:example-only;;')
    file('guest.stl',stl(makeSolid(p)))
    file('guest.svg',svg(p))
  }else{
    const plates=onBed(plans,220)
    assert.equal(plates.length,1)
    assert.equal(plans.length,20)
    const csv=['payload,label',...jobs.map(j=>[j.payload,j.label].join(','))].join('\r\n')+'\r\n'
    assert.deepEqual(parseList(csv),jobs)
    file('inventory.csv',csv)
    file('inventory-cut.svg',cutSheet(plans,plates[0],220,220))
  }
}

const twelve=list('tables',47)
assert.deepEqual(parseList(readFileSync('public/tables.csv','utf8')),twelve.jobs)
assert.equal(onBed(twelve.plans,220).length,1)
const wide=list('tables',48)
const plates=onBed(wide.plans,220)
assert.deepEqual(plates.map(p=>p.length),[8,4])
for(const [i,items] of plates.entries()){
  const c=createCanvas(880,880)
  const ctx=c.getContext('2d') as unknown as CanvasRenderingContext2D
  ctx.scale(4,4)
  ctx.fillStyle='#343834'
  ctx.fillRect(0,0,220,220)
  for(let n=0;n<=220;n+=10){
    ctx.strokeStyle=n%50===0?'#50554f':'#40453f'
    ctx.lineWidth=.16
    ctx.beginPath();ctx.moveTo(n,0);ctx.lineTo(n,220);ctx.moveTo(0,n);ctx.lineTo(220,n);ctx.stroke()
  }
  for(const {index,x,y} of items){
    const p=wide.plans[index]
    ctx.save()
    ctx.translate(x,220-y-p.height)
    for(const [color,rings] of [[p.paper,p.body],[p.ink,p.marks]] as const){
      ctx.fillStyle=color
      paintPaths(ctx,rings);ctx.fill('evenodd')
    }
    ctx.restore()
  }
  file('wide-'+(i+1)+'.png',c.toBuffer('image/png'))
}
for(const f of ['plate.png','sample-proof-zh.pdf','sample-proof-en.pdf','table-01.jpg','actual-size.pdf',
  '12-tables-prusa.3mf','12-tables-standard.3mf','table-01.stl','12-tables-cut.svg','placement.csv']){
  from(f,'examples/'+f)
}
from('tables.csv','public/tables.csv')
from('slice-check.png','docs/slice-check.png')
from('icon.svg','public/icon.svg')
from('workshop.css','tools/guide.css')
from('compare.css','tools/revision-guide.css')
from('tally.css','tools/tally-guide.css')
for(const lang of ['en','zh'] as const)file(lang==='en'?'tally.html':'tally-zh.html',tallyGuide(lang,version))
const tickets=['order.csv','sheet-a.pdf','sheet-b.pdf','sheet-c.pdf','fixed-b.pdf','fixed-c.pdf',
  'review.csv','review-en.html','review-zh.html','matched.csv','matched-zh.html','matched-en.html',
  'ticket-02.png','ticket-07.png','ticket-11.png','tickets.png']
const labels=['order.csv','sheet-a.pdf','sheet-b.pdf','fixed-b.pdf','first.csv','fixed.csv',
  'first.en.html','first.zh-CN.html','fixed.en.html','fixed.zh-CN.html','stock.png']
for(const f of tickets)from('tally-'+f,'examples/tally/'+f)
for(const f of labels)from(f==='stock.png'?'stock-labels.png':'stock-'+f,'examples/stock/'+f)
for(const lang of ['en','zh'] as const)file(lang==='en'?'compare.html':'compare-zh.html',revisionGuide(lang,version))
for(const f of ['approved.pdf','reprint.pdf','corrected.pdf','labels.png','reprint.png','comparison.csv','comparison-en.html','comparison-zh.html']){
  from('revision-'+f,'examples/revision/'+f)
}
from('manrope.woff2','node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')
from('mono.woff2','node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')
from('notices.txt','dist/notices.txt')
for(const lang of ['en','zh'] as const)file(lang==='en'?'index.html':'zh.html',guide(lang,version))

// The fixed-slots example is a curated folder. Never walk a working directory
// when packaging a release, even under examples.
const jigKit:Record<string,Uint8Array>={}
mkdirSync(dir+'jig/tray',{recursive:true})
for(const f of ['README.md','items.csv','jig.json','slots.csv','loads.csv','checklist-en.pdf','checklist-zh.pdf',
  'load-001.svg','load-002.svg','load-003.svg','load-001.png','load-002.png','load-003.png',
  'tray/tray.scad','tray/tray.stl','tray/tray.png','tray/README.md']){
  const payload=readFileSync('examples/jig/'+f)
  jigKit[f]=payload
  file('jig/'+f,payload)
}
jigKit['LICENSE.txt']=readFileSync('LICENSE')
writeFileSync('release/QRKiln-'+version+'-laser-jig.zip',zipSync(jigKit,{level:6,mtime:new Date(2026,0,1)}))
const bounds=readFileSync('examples/jig/loads.csv','utf8').trim().split('\n').at(-1)!.split(',').slice(4).map(Number)
assert.equal(bounds.length,4)
assert.ok(bounds.every(n=>Number.isFinite(n)&&n>=0))
for(const lang of ['en','zh'] as const)file(lang==='en'?'jig.html':'jig-zh.html',laserGuide(lang,version,bounds))

const offline='release/QRKiln-'+version+'-offline.html'
archive['studio.html']=readFileSync(offline)
archive['press.html']=readFileSync('dist/press.html')
archive['proof.html']=readFileSync('dist/proof.html')
for(const f of ['galley.pdf','fixed.pdf','expected.csv','pages.png','review-en.html','review-zh.html','review.csv']){
  from('proof-'+f,'examples/proof/'+f)
}
from('press-proof-zh.pdf','examples/press/proof-zh.pdf')
from('press-book.jpg','examples/press/book.jpg')
from('press-proof.pdf','examples/press/proof.pdf')
from('chapters.csv','examples/press/chapters.csv')
from('chapters-zh.csv','examples/press/chapters-zh.csv')
copyFileSync(offline,'dist/studio.html')
archive['START.txt']=strToU8([
  'QRKiln '+version+'  /  MIT','',
  'Unzip the complete folder. Open workshop/index.html for the guided samples, or studio.html for the editor.',
  'For publishing, open press.html. Sample chapters link to fictional recordings. Check real destinations manually.',
  'For a finished PDF, open proof.html. The sample galley has swapped, missing and repeated QR codes.',
  'For barcodes, open workshop/tally.html. Check 12 tickets or 100 stock labels across several PDFs.',
  'For reprints, open workshop/compare.html. Compare six QR labels on a sheet and find the three changes.',
  'For fixed slots, open workshop/jig.html. The optional 3D printed tray is for desktop sorting only.',
  'Everything needed to make a tag is included. The GitHub and support links need an internet connection.',
  'The sample data and quotes are fictional. Use the PrusaSlicer variant with PrusaSlicer and inspect each part.',
  'Check the 20 mm paper scale. Print one sample and scan it before making the rest.','',
  '请完整解压，再用浏览器打开 workshop/zh.html 查看中文样品册，或打开 studio.html 开始制作。',
  '图书二维码请打开 press.html。示例章节网址为虚构内容。正式链接须人工核对实际目的页。',
  '印前查错请打开 proof.html。八页样书里故意放了错页、缺码和重复码。请用清单核对，再换修正版。',
  '批量核对条码请打开 workshop/tally-zh.html。用订量表查 12 张票，或查两份稿中的 100 枚仓储标签。',
  '包装再版请打开 workshop/compare-zh.html。两份茶标都能读出六个码，但有三处差异。',
  '固定夹具示例请打开 workshop/jig-zh.html。随附的分拣盘仅供桌面包装，不可放入激光设备。',
  '制作与导出可以离线使用。访问项目仓库和自愿赞助页面需要联网。示例内容与报价均为虚构。',
  '使用 PrusaSlicer 请选择专用 3MF 并检查分色。纸样按 100% 打印，测量 20 毫米标尺。先试打一件并扫码。',
  '','https://github.com/wkg1/qrkiln',''
].join('\r\n'))
const small:Record<string,Uint8Array>={
  'proof.html':archive['proof.html'],'START.txt':strToU8(readFileSync('docs/tally-start.txt','utf8').replace(/\r?\n/g,'\r\n')),
  'LICENSE.txt':readFileSync('LICENSE'),'notices.txt':archive['workshop/notices.txt']
}
for(const f of tickets)small['tickets/'+f]=archive['workshop/tally-'+f]
for(const f of labels)small['stock/'+f]=archive[f==='stock.png'?'workshop/stock-labels.png':'workshop/stock-'+f]
writeFileSync('release/QRKiln-'+version+'-tally.zip',zipSync(small,{level:6,mtime:new Date(2026,0,1)}))
const name='QRKiln-'+version+'-workshop.zip'
writeFileSync('release/'+name,zipSync(archive,{level:6,mtime:new Date(2026,0,1)}))
console.log(name+' · '+Object.keys(archive).length+' local files, with barcode fixtures and laser guide.')
