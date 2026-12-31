import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSheet,matchCSV,personalLink,readLink,sample,changes,before} from '../src/rota/share'
import {validate} from '../src/rota/model'

test('phone snapshot has only one person and no name, including on the first version',()=>{
  for(const zh of [true,false]){
    const {base,plan}=sample(zh,'2026-12-28')
    assert.deepEqual(checkSheet({base,plan}),{base,plan})
    assert.throws(()=>checkSheet({base:null,plan}))
    for(const p of plan.staff){
      const url=new URL(personalLink(plan,p,base,zh))
      assert.equal(url.search,'')
      assert.ok(plan.staff.every(x=>!url.href.includes(x.name)))
      assert.ok(plan.staff.filter(x=>x!==p).every(x=>!url.href.includes(x.id)))
      const phone=readLink(url.hash)
      assert.equal(phone.plan.staff.length,1)
      assert.equal(phone.zh,zh)
      assert.deepEqual(phone.plan.staff[0].days,p.days)
      assert.equal(changes(p,before(base,p.id)),changes(p,before(phone.base,p.id)))
      assert.equal(readLink(new URL(personalLink(base!,p,null,zh)).hash).base,null)
    }
  }
})
test('new versions retain per-person calendar keys and block unintended removals',()=>{
  const sheet=sample(false)
  const plan=sheet.plan
  const raw=validate({...plan,staff:[...plan.staff].reverse().map((p,i)=>({...p,id:'p'+i}))})
  const next=matchCSV(raw,sheet,'compare')
  assert.deepEqual(next.plan.staff,plan.staff)
  assert.equal(next.plan.revision,3)
  assert.deepEqual(next.base,plan)
  raw.staff.pop()
  assert.throws(()=>matchCSV(raw,sheet,'compare'))
  const fresh=matchCSV(raw,sheet,'start')
  assert.equal(fresh.plan.revision,1)
  assert.equal(fresh.base,null)
  assert.notEqual(fresh.plan.staff[0].id,next.plan.staff[0].id)
  assert.throws(()=>checkSheet({...sheet,base:{...plan}}))
})
test('malformed time strings never become valid calendar downloads',()=>{
  const {plan}=sample(false)
  const hash=new URL(personalLink(plan,plan.staff[0],null,false)).hash
  assert.ok(hash.includes('07001500'))
  for(const s of ['29001500','07000700','--------7','-7001500','0700150a','0'.repeat(2000)]){
    assert.throws(()=>readLink(hash.replace('07001500',s)))
  }
  assert.throws(()=>readLink(hash+'.x'))
  assert.throws(()=>readLink(hash.replace('.2.','.0.')))
})
