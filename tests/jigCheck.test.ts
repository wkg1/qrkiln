import '../tools/canvas'
import assert from 'node:assert/strict'
import test from 'node:test'
import {defaultJig,jigSvg,layoutJig,type JigPage} from '../src/jig'
import {checkJigPage,JigCheckError} from '../src/jigCheck'
import {initialJig,parseJig,jigSettings,repeats} from '../src/jigSettings'
import {defaults,makePlan} from '../src/plan'
import {lettering} from '../src/lettering'
import {batchJobs} from '../src/inputs'
import {template} from '../src/templates'

const sample=template('inventory'),jobs=batchJobs(sample.multi)
const plans=jobs.map(j=>makePlan(j,sample.settings,lettering))
const pages=layoutJig(plans)
const verify=(svg:string,p:JigPage=pages[0])=>checkJigPage(svg,defaultJig,p,plans,jobs)
const bad=(code:JigCheckError['code'])=>(e:unknown)=>e instanceof JigCheckError&&e.code===code

test('all 20 final SVG marks decode in input order, including an incomplete third fixture',async()=>{
  const seen:number[]=[]
  for(const page of pages)await checkJigPage(jigSvg(plans,page),defaultJig,page,plans,jobs,async i=>{seen.push(i)})
  assert.deepEqual(seen,Array.from({length:20},(_,i)=>i+1))
  assert.deepEqual(initialJig(plans),defaultJig)
})

test('SVG check blocks shifted groups, swapped groups, wrong labels, cut lines and ignored last slots',async()=>{
  const svg=jigSvg(plans,pages[0]),lines=svg.split('\n')
  await assert.rejects(verify(svg.replace('translate(10 ','translate(10.01 ')),bad('placement'))
  const swap=lines.slice()
  swap[1]=lines[2]
  swap[2]=lines[1]
  await assert.rejects(verify(swap.join('\n')),bad('placement'))
  const changed=plans.slice()
  changed[0]=makePlan({...jobs[0],label:'WRONG'},sample.settings,lettering)
  await assert.rejects(verify(jigSvg(changed,layoutJig(changed)[0])),bad('design'))
  await assert.rejects(verify(svg.replace('</svg>','<path stroke="red"/>\n</svg>')),bad('structure'))
  await assert.rejects(verify(svg.replace('width="180mm"','width="18cm"')),bad('structure'))
  const last=jigSvg(plans,pages[2])
  await assert.rejects(verify(last.replace('</svg>',lines[3]+'\n</svg>'),pages[2]),bad('structure'))
  await assert.rejects(verify(last,{...pages[2],slots:pages[2].slots.slice(0,1)}),bad('structure'))
})

test('wrong QR bytes fail even if positions, geometry and captions agree',async()=>{
  const edited=jobs.slice()
  edited[0]={...edited[0],payload:'wrong'}
  await assert.rejects(checkJigPage(jigSvg(plans,pages[0]),defaultJig,pages[0],plans,edited),bad('scan'))
  const page=structuredClone(pages[0])
  page.slots[0].column=2
  await assert.rejects(verify(jigSvg(plans,pages[0]),page),bad('placement'))
})

test('UTF-8, repeated payloads, mixed shapes, non-integer pitch and a skipped position round trip',async()=>{
  const a=[{payload:'标识-007',label:'A'},{payload:'标识-007',label:'B'},{payload:'alpha',label:''},{payload:'β',label:'A'}]
  const b=a.map((j,i)=>makePlan(j,{...defaults,width:43.75,shape:(['keytag','tile','disc','arch'] as const)[i]},lettering))
  assert.throws(()=>layoutJig(b,{...initialJig(b),pitchY:66.002}),/overlapY/)
  const jig={...initialJig(b),pitchX:57.314,pitchY:70.002,skip:8}
  const result=layoutJig(b,jig)
  for(const page of result)await checkJigPage(jigSvg(b,page),jig,page,b,a)
  assert.deepEqual(result.map(p=>p.slots.map(x=>x.slot)),[[9],[1,2,3]])
  assert.deepEqual(repeats(a),[[1,2]])
  assert.deepEqual(repeats(jobs),[])
})

test('a fixture JSON template accepts only 9 unique numeric fields, with no hidden or rounded input',()=>{
  const normal=jigSettings(defaultJig)
  assert.deepEqual(parseJig(normal),defaultJig)
  assert.equal(parseJig(normal.replace('180','180.021')).width,180.021)
  for(const text of ['', '{}', 'null','[]',' '.repeat(4100)+normal,normal.replace('180','1e2'),
    normal.replace('180','"180"'),normal.replace('180','180.0001'),normal.replace('180','1.80e2'),
    normal.replace('"skip"','"skip": 1, "skip"'),normal.replace('"width"','"w\\u0069dth"'),
    normal.replace('"skip"','"extra": 3, "skip"'),normal.replace('"skip"','"__proto__"'),
    normal.replace('180','0'),normal.replace('"skip": 0','"skip": 9')])assert.throws(()=>parseJig(text))
  assert.equal(jigSettings({...defaultJig,private:'Never'} as typeof defaultJig),normal)
})
