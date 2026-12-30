import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {defaults,makePlan} from '../src/plan'
import {dimensionsFor,onBed,saveRun} from '../src/plates'
import {series} from '../src/batch'
import type {Labeler} from '../src/plan'

const labeler:Labeler=()=>({rings:[[[0,0],[5,0],[5,1],[0,1]]],width:5,height:1})

test('twelve table links fit on one 220 mm plate after a 1 mm reduction',()=>{
  const jobs=series('https://example.com/menu?t={n}','TABLE {n}',1,12,2)
  const original=onBed(dimensionsFor(jobs,defaults),220)
  assert.deepEqual(original.map(p=>p.length),[8,4])
  const fix=saveRun(jobs,defaults,220,original.length,labeler)
  assert.deepEqual(fix,{width:47,sheets:1,saved:1})
  const next={...defaults,width:fix!.width}
  assert.equal(onBed(jobs.map(j=>makePlan(j,next,labeler)),220).length,1)
  assert.equal(saveRun(jobs,next,220,1,labeler),null)
})
test('one hard-to-print row prevents shrinking the entire batch',()=>{
  const jobs=series('url/{n}','TABLE {n}',1,12,2)
  jobs[11].payload='x'.repeat(400)
  assert.equal(saveRun(jobs,defaults,220,2,labeler),null)
})
test('the displayed plate geometry matches actual exported dimensions',()=>{
  const jobs=series('unit-{n}','',1,100,3)
  jobs.forEach((j,i)=>{if(i%3===0)j.label='short'})
  for(const shape of ['keytag','tile','arch','disc'] as const){
    const settings={...defaults,shape,width:61}
    assert.deepEqual(onBed(dimensionsFor(jobs,settings),256),onBed(jobs.map(j=>makePlan(j,settings,labeler)),256))
  }
})
