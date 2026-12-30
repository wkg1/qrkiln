import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {unzipSync,strFromU8} from 'fflate'
import {createCanvas} from '../tools/canvas'
import {batchJobs,singleJob} from '../src/inputs'
import {template} from '../src/templates'
import {makePlan,diagnose} from '../src/plan'
import {parseList} from '../src/batch'
import {lettering} from '../src/lettering'
import {readBack} from '../src/check'
import {onBed} from '../src/plates'
import {buildFile} from '../src/output'
import {studioPhoto,toQuote,type ProofForm} from '../src/merchant'

const tables=template('tables')
const jobs=batchJobs(tables.multi)
const plans=jobs.map(j=>makePlan(j,tables.settings,lettering))
test('a template selects reviewed examples only, with no freeform input from the address',()=>{
  assert.deepEqual(template('https://example.invalid/other'),template(null))
  assert.deepEqual(template('__proto__'),template(null))
  assert.equal(tables.many,true)
  assert.deepEqual(jobs,parseList(readFileSync('public/tables.csv','utf8')))
  assert.equal(onBed(plans,220).length,1)
  assert.equal(plans.length,12)
  for(const name of ['tables','inventory','guest',null]){
    const preset=template(name)
    const series=preset.many?batchJobs(preset.multi):[singleJob(preset.single)]
    for (const job of series){
      const plan=makePlan(job,preset.settings,lettering)
      const d=diagnose(plan)
      assert.equal(d.small||d.lowContrast||d.smallText,false,name+' '+job.label)
      assert.ok(readBack(plan,job.payload))
    }
  }
})
test('shop pricing rejects negative, invalid or fractional-cent amounts before making a proof',()=>{
  const form:ProofForm={reference:'SAMPLE',shop:'Shop',showPrice:true,unit:'11.90',shipping:'8',currency:'CNY'}
  const quote=toQuote(form,'zh')
  assert.equal(quote.unit,11.9)
  assert.equal(quote.shipping,8)
  assert.equal(quote.lang,'zh')
  for(const unit of ['','1e4','0.001','0x10','-1','NaN','10000000','1,20']){
    assert.throws(()=>toQuote({...form,unit},'en'),/price/)
    assert.equal(toQuote({...form,unit,showPrice:false},'en').unit,0)
  }
  assert.equal(toQuote({...form,shipping:' '},'en').shipping,0)
  assert.throws(()=>toQuote({...form,shipping:'-8'},'en'),/price/)
})
test('studio picture resets the surface and preserves the real tag when hardware is hidden',()=>{
  const native=createCanvas(270,270)
  const image=native as unknown as HTMLCanvasElement
  const pixel=(x:number,y:number)=>[...native.getContext('2d').getImageData(x,y,1,1).data]
  studioPhoto(image,plans[0],{surface:'dark',ring:true})
  assert.ok(pixel(0,0)[0]<90)
  studioPhoto(image,plans[0],{surface:'light',ring:true})
  assert.ok(pixel(0,0)[0]>230)
  studioPhoto(image,plans[0],{surface:'none',ring:false})
  assert.equal(pixel(0,0)[3],0)
  assert.equal(pixel(135,135)[3],255)
  assert.ok(plans[0].hole)
})
test('PrusaSlicer format keeps a single bed-space object per tag and two disjoint volume ranges',async()=>{
  const output=await buildFile(plans.slice(0,2),{format:'3mf',slicer:'prusa',plate:220,paper:'a4'})
  const pack=unzipSync(output.data)
  const positions=strFromU8(pack['placement.csv']).trim().split('\r\n').slice(1).map(line=>line.split(',').map(Number))
  const bag=unzipSync(pack['qrkiln-plate-001-prusa.3mf'])
  const xml=strFromU8(bag['3D/3dmodel.model'])
  const cfg=strFromU8(bag['Metadata/Slic3r_PE_model.config'])
  assert.doesNotMatch(xml,/transform=|example\.com|<component/)
  assert.doesNotMatch(cfg,/https:|example\.com/)
  const volumes=[...cfg.matchAll(/<object id="(\d+)"[^>]*>(.*?)<\/object>/g)]
  const objects=[...xml.matchAll(/<object id="(\d+)"[^>]*>(.*?)<\/object>/g)]
  assert.equal(objects.length,2)
  assert.equal(volumes.length,2)
  for (const [i,[,id,mesh]] of objects.entries()){
    const pos=positions[i]
    assert.equal(id,volumes[i][1])
    assert.ok(xml.includes('<item objectid="'+id+'"/>'))
    const coords=[...mesh.matchAll(/<vertex x="(.*?)" y="(.*?)" z="(.*?)"\/>/g)].map(m=>m.slice(1).map(Number))
    const tris=[...mesh.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)" pid="1" p1="(\d+)"\/>/g)].map(m=>m.slice(1).map(Number))
    const parts=[...volumes[i][2].matchAll(/<volume firstid="(\d+)" lastid="(\d+)">(.*?)<\/volume>/g)]
    assert.equal(parts.length,2)
    let start=0
    for(const [slot,[,first,last,info]] of parts.entries()){
      assert.equal(+first,start)
      assert.ok(info.includes('key="extruder" value="'+(slot+1)+'"'))
      const points=tris.slice(+first, +last+1).flatMap(([a,b,c,mat])=>{
        assert.equal(mat,slot)
        return [coords[a],coords[b],coords[c]]
      })
      assert.ok(points.length>0)
      const minZ=slot?2.4:0, maxZ=slot?3:2.4
      assert.ok(points.every(([x,y,z])=>x>=pos[2]-1e-4&&x<=pos[2]+47.0001&&y>=pos[3]-1e-4&&y<=pos[3]+67.446&&
        (Math.abs(z-minZ)<1e-5||Math.abs(z-maxZ)<1e-5)))
      assert.ok(points.some(p=>Math.abs(p[2]-minZ)<1e-5))
      assert.ok(points.some(p=>Math.abs(p[2]-maxZ)<1e-5))
      start=+last+1
    }
    assert.equal(start,tris.length)
  }
})
