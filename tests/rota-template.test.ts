import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {readRotaWorkbook} from '../src/rota/xlsx'
import {fromCSV,minutes} from '../src/rota/model'
import {matchCSV,before,changes} from '../src/rota/share'
if(typeof DOMParser==='undefined'&&process.env.QRKILN_XML_DOM){
  globalThis.DOMParser=createRequire(import.meta.url)(process.env.QRKILN_XML_DOM).DOMParser
}
for(const lang of ['en','zh']){
  test('Published '+lang+' Excel input matches CSV and revises only two cards',{skip:typeof DOMParser==='undefined'},async()=>{
    const dir='examples/rota/',week='2027-01-04'
    const csv=await readRotaWorkbook(readFileSync(dir+'QRKiln-Rota-Weekly-'+lang.toUpperCase()+'.xlsx'))
    const start=fromCSV(csv,week,1)
    assert.deepEqual(start,fromCSV(readFileSync(dir+lang+'-first.csv','utf8'),week,1))
    const total=(data:typeof start)=>data.staff.flatMap(p=>p.days).reduce((v,s)=>v+minutes(s),0)
    assert.equal(total(start),172*60)
    const current=matchCSV(start,{plan:start,base:null},'start')
    const revised=matchCSV(fromCSV(readFileSync(dir+lang+'-second.csv','utf8'),week,1),current,'compare')
    assert.equal(total(revised.plan),180*60)
    assert.deepEqual(revised.plan.staff.map(p=>changes(p,before(revised.base,p.id))),[2,1,0,0,0])
  })
}
