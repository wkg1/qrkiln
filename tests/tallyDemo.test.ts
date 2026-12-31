import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {parseTallyList,tally} from '../src/tallyCore'
import {tallyCsv,tallySheet} from '../src/tallyReport'
import {scanTallyPdf} from '../tools/tallyNode'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {decodeTallyPage} from '../src/tallyRead'

const sample=(f:string)=>readFileSync('examples/tally/'+f)
const sheets=['sheet-a','sheet-b','sheet-c','fixed-b','fixed-c']
const order=parseTallyList(sample('order.csv').toString('utf8'))
const serials=Array.from({length:12},(_,i)=>String(i+481).padStart(6,'0'))
const trial=serials.map((v,i)=>i===6?'000482':i===10?'000493':v)
for(const quality of ['normal','fine'] as const){
  test('Seafold tickets decode the bars rather than the captions at '+quality+' resolution',async()=>{
    assert.deepEqual(order.map(x=>x.code),serials)
    const files=[]
    for(const name of sheets){
      const scan=await scanTallyPdf(sample(name+'.pdf'),'Code128',quality)
      assert.equal(scan.pages,1)
      assert.deepEqual(scan.limited,[])
      assert.equal(scan.hits.length,4)
      for(const [i,h] of scan.hits.entries()){
        const b=h.box
        assert.ok(Math.abs((b.top+b.height/2)*297-(61.9+i*59))<.65)
        assert.ok(Math.abs((b.left+b.width/2)*210-166.5)<.65)
      }
      files.push({scan})
    }
    for(const [set,expected,name] of [
      [files.slice(0,3),trial,'review'],
      [[files[0],files[3],files[4]],serials,'matched']
    ] as const){
      assert.deepEqual(set.flatMap(f=>f.scan.hits.map(h=>h.text)),expected)
      const report=tally(set,order)
      const clean=name==='matched'
      assert.equal(report.ok,clean)
      assert.ok(report.complete)
      assert.deepEqual([report.reads,report.expected,report.missing,report.excess,report.counts.match],
        clean?[12,12,0,0,12]:[12,12,2,2,9])
      if(!clean){
        assert.deepEqual(report.groups[1].locations,[{file:1,page:1,hit:2},{file:2,page:1,hit:3}])
        assert.deepEqual(report.groups.filter(g=>g.status==='missing').map(g=>g.row),[7,11])
        assert.deepEqual(report.groups.find(g=>g.status==='unexpected')?.locations,[{file:3,page:1,hit:3}])
      }
      const repeat=tally(set,null)
      assert.equal(repeat.missing,null)
      assert.equal(repeat.groups.length,clean?12:11)
      assert.equal(repeat.counts.repeat,clean?0:1)
      if(quality==='normal'){
        assert.deepEqual(sample(name+'.csv'),Buffer.from(tallyCsv(report,'Code128',quality)))
        for(const lang of ['en','zh'] as const){
          const html=sample(name+'-'+lang+'.html').toString('utf8').replaceAll('\r\n','\n')
          assert.equal(html,tallySheet(report,'Code128',quality,lang))
          assert.doesNotMatch(html,/sheet-[a-c]\.pdf|00048\d|00049\d|<script/i)
        }
      }
    }
  })
}
test('the three page excerpts show the same machine data as the original ticket artwork',async()=>{
  for(const id of [2,7,11]){
    const im=await loadImage(sample('ticket-'+String(id).padStart(2,'0')+'.png'))
    const ctx=createCanvas(im.width,im.height).getContext('2d')
    ctx.drawImage(im,0,0)
    const result=await decodeTallyPage(ctx.getImageData(0,0,im.width,im.height),'Code128')
    assert.deepEqual(result.map(h=>h.text),[trial[id-1]])
  }
})
