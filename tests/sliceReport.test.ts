import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {assess,sliceCsv,expectedSheets,offsetSheet,type Inspection} from '../src/sliceReport'
import {defaults} from '../src/plan'
import {series} from '../src/batch'

const settings={...defaults,width:47}
const jobs=series('https://example.com/sensitive?id={n}','TABLE {n}',1,12,2)
const fixture:Inspection={
  tools:[1],baseTools:[0],count:12231,estimatedWidth:false,noBase:[],above:[],highestExtra:0,layers:[2.6,2.8,3],
  rows:[{index:2,top:true,stack:true,match:'ok',tools:[1],preview:{} as HTMLCanvasElement}]
}

test('compare against the same positioned, ordered 3MF at its original or centered location',()=>{
  const sheets=expectedSheets(jobs,settings,220)
  assert.equal(sheets.length,1)
  const sheet=sheets[0]
  assert.equal(sheet.length,12)
  assert.equal(sheet[0].x,4)
  assert.equal(sheet[0].y,4)
  assert.ok(Math.abs(sheet[11].y-144.89)<1e-6)
  const moved=offsetSheet(sheet,220,true)
  assert.equal(moved[0].x,11.5)
  assert.ok(Math.abs(moved[0].y+moved[11].y+sheet[11].height-220)<1e-6)
  assert.equal(moved[1].x-moved[0].x,50)
  assert.deepEqual(moved.map(t=>t.payload),jobs.map(j=>j.payload))
  assert.deepEqual(offsetSheet(sheet,220,false),sheet)
  assert.equal(expectedSheets(jobs,defaults,220).length,2)
  const [one]=expectedSheets(jobs.slice(0,1),settings,220)
  assert.equal(one[0].x,0)
  assert.equal(offsetSheet(one,220,true)[0].x,86.5)
})
test('a readable QR cannot hide a dropped layer or a potential material conflict',()=>{
  assert.equal(assess(fixture,settings).review,false)
  for(const defect of [{tools:[0]},{tools:[]},{baseTools:[]},{baseTools:[0,1]},{layers:[2.6,2.8]},
    {estimatedWidth:true},{above:[2]},{noBase:[2]},{layers:[]},{rows:[]}]){
    assert.equal(assess({...fixture,...defect},settings).review,true)
  }
  for(const match of ['wrong','unreadable','fragile','missing'] as const){
    const result={...fixture,rows:[{...fixture.rows[0],match}]}
    assert.equal(assess(result,settings).issues,1)
  }
})
test('CSV identifies original rows without payloads or images, even for a missing design',()=>{
  const result={...fixture,rows:[{...fixture.rows[0],value:'secret',payload:'secret',label:'secret'}]}
  const file=new TextDecoder().decode(sliceCsv(result,settings,1))
  assert.ok(!file.includes('secret'))
  assert.equal(file.trim().split('\r\n')[1],'2,3,ok,1,1,T0,T1,3,3,3,0,1,0')
  assert.deepEqual(new TextDecoder().decode(sliceCsv({...result,layers:[]},settings,1)).trim().split(',').slice(-4),['','0','1','0'])
})
