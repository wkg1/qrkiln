import test from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {readPrintFile} from '../tools/press-reader'
import {PRESS_DEFAULTS,pressItems,csvTable} from '../src/pressInput'
import {planPress} from '../src/pressArt'
import {pressBundle,PressReadError} from '../src/pressBundle'
import {pressPixels} from '../src/pressScan'
import {compareCodes,parseExpected,reportCsv} from '../src/proofCompare'

function fixture(){
  const address='https://example.org/A/B?a=1&b=2#item'
  const csv=csvTable([['url','label'],[address,'Part A'],['https://例子.测试/听书/é','章节二'],[address,'Part C']])
  return planPress(pressItems(csv,PRESS_DEFAULTS),PRESS_DEFAULTS)
}

test('Press builds one pair per row, retains duplicate URLs and never claims a destination check',async()=>{
  const plan=fixture()
  const messages:number[]=[]
  const bytes=await pressBundle(plan,'letter','en',readPrintFile,n=>messages.push(n))
  assert.deepEqual(messages,[1,2,3,4,5,6])
  const files=unzipSync(bytes)
  assert.equal(Object.keys(files).length,11)
  const index=strFromU8(files['index.csv']!)
  assert.match(index,/章节二,https:\/\/例子.测试\/听书\/é/)
  assert.match(index,/PNG\/chapter-001\.png,SVG\/chapter-001\.svg/)
  const report=strFromU8(files['report.csv']!)
  assert.equal(report.match(/MATCH,MATCH/g)?.length,3)
  assert.equal(report.match(/NOT_VISITED/g)?.length,3)
  assert.ok(report.includes('MATCH,MATCH,1,NOT_VISITED'))
  assert.ok(strFromU8(files['manual-review.csv']!).includes('3,chapter-003,,,,'))
  for(const [name,file] of Object.entries(files)){
    if(name==='index.csv')continue
    const body=Buffer.from(file)
    for(const {item} of plan.codes){
      assert.ok(!body.includes(item.url))
      assert.ok(!body.includes(item.label))
    }
  }
  assert.deepEqual(files['PNG/chapter-001.png'],files['PNG/chapter-003.png'])
  assert.deepEqual(files['SVG/chapter-001.svg'],files['SVG/chapter-003.svg'])
})
test('a real Press index with a share link and RTL caption works in Proof without private CSV leakage',async()=>{
  const url='https://example.org/share?text=first%0Asecond'
  const label='Part \u200fواحد'
  const csv=csvTable([['url','label'],[url,label]])
  const plan=planPress(pressItems(csv,PRESS_DEFAULTS),PRESS_DEFAULTS)
  const zip=await pressBundle(plan,'a4','en',readPrintFile)
  const rows=parseExpected(strFromU8(unzipSync(zip)['index.csv']!))
  assert.deepEqual(rows,[{row:1,url,label,page:null}])
  const result=compareCodes(rows,[{page:1,text:url}],1)
  assert.equal(result.ok,true)
  assert.equal(compareCodes(rows,[{page:1,text:url.replace('%0A','%0a')}],1).ok,false)
  for(const include of [false,true])assert.doesNotMatch(reportCsv(result,include),/example\.org|Part|first/)
  assert.throws(()=>pressItems(csv.replace('Part','\ufffd'),PRESS_DEFAULTS),{code:'caption'})
})

test('A failed scan, a thrown reader or a cancellation cannot produce a partial report',async()=>{
  const p=fixture()
  await assert.rejects(pressBundle(p,'a4','en',async(_,__,kind)=>kind!=='png'),(e:Error)=>e instanceof PressReadError&&e.row===1&&e.format==='png')
  await assert.rejects(pressBundle(p,'a4','zh',async()=>{throw new Error('sensitive')}), (e:Error)=>e instanceof PressReadError&&!e.message.includes('sensitive'))
  const controller=new AbortController()
  let last=0
  await assert.rejects(pressBundle(p,'a4','en',async()=>true,n=>{last=n;controller.abort()},controller.signal),{name:'AbortError'})
  assert.equal(last,1)
})
test('Renderer rejects a swapped item or a damaged white margin even if a QR is recoverable',async()=>{
  const p=fixture(), code=p.codes[0]!
  const {total,modules}=p.grid
  const side=total*8
  const pixels=new Uint8ClampedArray(side*side*4).fill(255)
  for(let y=0;y<modules*8;y++)for(let x=0;x<modules*8;x++){
    if(code.bits[Math.floor(y/8)*modules+Math.floor(x/8)]) {
      const offset=((y+32)*side+x+32)*4
      pixels.fill(0,offset,offset+3)
    }
  }
  assert.ok(pressPixels(code,p.grid,pixels,side))
  assert.ok(!pressPixels({...code,item:p.codes[1]!.item},p.grid,pixels,side))
  pixels[(side*4+4)*4]=1
  assert.ok(!pressPixels(code,p.grid,pixels,side))
})
