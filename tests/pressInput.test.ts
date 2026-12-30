import test from 'node:test'
import assert from 'node:assert/strict'
import {PRESS_DEFAULTS as defaults,pressItems,PressInputError,readPressFile,csvTable} from '../src/pressInput'
import {BatchError} from '../src/batch'
import {bookCsv} from '../src/pressExamples'

test('Press fictional listening samples keep stable sequential names and no real destinations',()=>{
  for(const lang of ['en','zh'] as const){
    const list=pressItems(bookCsv(lang),defaults)
    assert.equal(list.length,60)
    assert.equal(new Set(list.map(o=>o.label)).size,list.length)
    for(const el of list){
      const id=String(el.row).padStart(3,'0')
      assert.equal(el.stem,'chapter-'+id)
      assert.equal(el.url,'https://example.org/audio/'+id)
      assert.equal(el.firstRow,undefined)
    }
  }
})
test('Press keeps the exact URL and Chinese/English labels across quoted CSV, repeated input and TSV',()=>{
  const u='https://example.org/%e4%B8%AD，✈️?v=1,2&k=a+b#大写'
  const label='1. "Proof", 明天'
  const text=csvTable([['标签','网址'],[label,u],['2',u],['3',u]])
  const list=pressItems(text,{...defaults,start:998,prefix:'P_1'})
  assert.equal(list[0]?.label,label)
  assert.deepEqual(list.map(i=>i.url),[u,u,u])
  assert.deepEqual(list.map(i=>i.firstRow),[undefined,1,1])
  assert.deepEqual(list.map(i=>i.stem),['P_1-0998','P_1-0999','P_1-1000'])
  assert.equal(pressItems('url\tlabel\n'+u+'\tunit',defaults)[0].url,u)
  assert.equal(pressItems('https://example.org/path',defaults)[0].label,'')
})
test('Press rejects invisible characters, unsafe filenames and spreadsheet formulas without logging the address',()=>{
  for (const url of ['file:///place','javascript:alert(1)','https:///bad','https://user:pw@host.com','https://@host.com','https://a,b,c','https://a/path\nline','https://a/with space','https://a/%23%','https://a/\udfff','https://a/\u200bsecret','https://a/\u0001','https://a/\u202efoo','https://a/😀'.padEnd(540,'a')]){
    const bad=url==='https://a,b,c'?url:csvTable([['url'],[url]])
    assert.throws(()=>pressItems(bad,defaults),(e:Error)=> (e instanceof PressInputError||e instanceof BatchError)&&!e.message.includes(url))
  }
  for(const name of ['=SUM(G2:G5)',' @CMD','\u2060－0','+00','-02','＝sum(1)', 'line\n2','a'.repeat(97)]){
    assert.throws(()=>pressItems(csvTable([['url','label'],['https://a.co',name]]),defaults),PressInputError)
  }
  for(const prefix of ['../out','a.b','a\\b','/','汉','a'.repeat(17),'0']){
    assert.throws(()=>pressItems('https://a.co',{...defaults,prefix}),PressInputError)
  }
})
test('Press has strict limits for numbers, artwork size and UTF-8 import',()=>{
  const list=bookCsv('zh',3)
  for(const opt of [{start:0},{start:9998},{start:1.4},{mm:10},{mm:12.05},{mm:62},{mm:NaN}]){
    assert.throws(()=>pressItems(list,{...defaults,...opt}),PressInputError)
  }
  const bytes=new TextEncoder().encode(list)
  assert.equal(pressItems(readPressFile(bytes),defaults).length,3)
  for(const bad of [Uint8Array.of(0xc0,0x87),new Uint8Array(3),new Uint8Array(300000)])
    assert.throws(()=>readPressFile(bad),PressInputError)
  assert.throws(()=>pressItems('https://a.co\n'.repeat(101),defaults),BatchError)
  assert.equal(pressItems('https://a.co\n'.repeat(100),{...defaults,start:9900}).at(-1)?.stem,'chapter-9999')
})
