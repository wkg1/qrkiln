import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {compareRevision} from '../src/revisionCompare'
import {revisionCsv,revisionSheet} from '../src/revisionSheet'

// The packaged CSV is a browser export. Restore its measured centers and use
// independent design payloads, then reproduce both printable sheets.
test('Yarofell export matches the design and round trips without any payloads',()=>{
  const load=(name:string)=>readFileSync('examples/revision/'+name,'utf8')
  const csv=load('comparison.csv')
  const [fields,_,...records]=csv.replace(/^\ufeff/,'').trim().split(/\r?\n/).map(line=>line.split(','))
  assert.equal(records.length,6)
  const file=(side:'approved'|'revision')=>{
    const items=records.map(record=>{
      const get=(key:string)=>Number(record[fields.indexOf(side+'_'+key)])
      const index=get('scan'),x=get('x_mm'),y=get('y_mm')
      assert.equal(get('page'),1)
      const nominal=(index%2?86:182)-(side==='revision'&&index===6?6:0)
      assert.ok(Math.abs(x-nominal)<.25&&Math.abs(y-(81+Math.floor((index-1)/2)*93))<.25)
      const id=side==='revision'?[1,5,3,4,2,6][index-1]:index
      const box={left:(x-9)/210,top:(y-9)/297,width:18/210,height:18/297}
      return {index,page:1,text:'https://example.org/tea/0'+id,box}
    }).sort((a,b)=>a.index-b.index)
    assert.deepEqual(items.map(i=>i.index),[1,2,3,4,5,6])
    return {pages:1,sizes:[{width:210,height:297}],limited:[],hits:items}
  }
  const a=file('approved'),b=file('revision')
  const revision=compareRevision(a,b,1)
  assert.equal(revision.ok,false)
  assert.deepEqual(revision.counts,{changed:2,moved:1,same:3,added:0,missing:0,unsupported:0})
  assert.equal(revisionCsv(revision,'normal'),csv)
  for(const lang of ['en','zh'] as const){
    const doc=load('comparison-'+lang+'.html').replaceAll('\r\n','\n')
    assert.equal(revisionSheet(revision,lang,'normal'),doc)
    assert.doesNotMatch(doc+csv,/https?:|Yarofell|Ember Tor|example\.org|\.pdf\b|<script/i)
  }
  assert.equal(compareRevision(a,a,1).ok,true)
})
