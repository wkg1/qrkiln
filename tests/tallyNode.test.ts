import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Socket} from 'node:net'
import {test} from 'node:test'
import QRCode from 'qrcode'
import {MAX_PAGES,MAX_PDF,ProofFailure} from '../src/proofCore'
import type {ProofFault} from '../src/proofCore'
import {TALLY_LIMITS} from '../src/tallyTypes'
import {scanTallyPdf} from '../tools/tallyNode'

const sample=(file:string)=>readFileSync(new URL('../examples/'+file,import.meta.url))
const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<0.01)
const failure=(code:ProofFault,page=0)=>(error:unknown)=>{
  assert.ok(error instanceof ProofFailure)
  assert.equal(error.code,code)
  assert.equal(error.page,page)
  assert.equal(error.message,code)
  assert.ok(!String(error.stack).includes('private-test-marker'))
  return true
}

// Small, valid in-memory pages. A single PDF form can be placed hundreds
// of times so these tests exercise the raster and reader, not mocked hits.
function fixture(counts:number[],width=100,height=100,attrs=''){
  const modules=QRCode.create('A').modules
  const path:string[]=[]
  for(let y=0;y<modules.size;y++)for(let x=0;x<modules.size;x++){
    if(modules.get(y,x))path.push(`${4+x} ${24-y} 1 1 re`)
  }
  const stream=(data:string,props='')=>
    `<< ${props} /Length ${data.length} >>\nstream\n${data}\nendstream`
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','',
    stream(path.join('\n')+' f','/Type /XObject /Subtype /Form /BBox [0 0 29 29] /Resources << >>')]
  const kids:string[]=[]
  for(const count of counts){
    const data=Array.from({length:count},(_,i)=>
      `q 1.5 0 0 1.5 ${48*(i%25)} ${48*Math.floor(i/25)} cm /Q Do Q`).join('\n')
    const page=objects.length+1
    kids.push(page+' 0 R')
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] `+
      `/Resources << /XObject << /Q 3 0 R >> >> /Contents ${page+1} 0 R ${attrs} >>`,stream(data))
  }
  objects[1]=`<< /Type /Pages /Count ${counts.length} /Kids [${kids.join(' ')}] >>`
  let pdf='%PDF-1.7\n'
  const offsets=['0000000000 65535 f ']
  for(const [i,body] of objects.entries()){
    offsets.push(String(pdf.length).padStart(10,'0')+' 00000 n ')
    pdf+=`${i+1} 0 obj\n${body}\nendobj\n`
  }
  return Buffer.from(pdf+`xref\n0 ${offsets.length}\n${offsets.join('\n')}\n`+
    `trailer << /Root 1 0 R /Size ${offsets.length} >>\nstartxref\n${pdf.length}\n%%EOF\n`,'latin1')
}

test('Node reads the approved press sheet offline and leaves a pooled stdin view intact',async t=>{
  const block=()=>{throw new Error('offline')}
  const fetch=t.mock.method(globalThis,'fetch',block)
  const connect=t.mock.method(Socket.prototype,'connect',block)
  const raw=sample('revision/approved.pdf')
  const padded=Buffer.concat([Buffer.alloc(20),raw,Buffer.alloc(12)])
  const bytes=padded.subarray(20,20+raw.length)
  const result=await scanTallyPdf(bytes,'QRCode','normal')
  assert.deepEqual(bytes,raw)
  assert.equal(result.pages,1)
  assert.deepEqual(result.limited,[])
  assert.equal(result.sizes.length,1)
  near(result.sizes[0].width,210)
  near(result.sizes[0].height,297)
  const texts=result.hits.map(h=>h.text).sort()
  assert.deepEqual(texts,[1,2,3,4,5,6].map(n=>'https://example.org/tea/0'+n))
  for(const {page,box} of result.hits){
    assert.equal(page,1)
    assert.ok(box.left>=0&&box.top>=0&&box.width>0&&box.height>0)
    assert.ok(box.left+box.width<=1&&box.top+box.height<=1)
  }
  assert.equal(fetch.mock.callCount(),0)
  assert.equal(connect.mock.callCount(),0)
})

test('the eight-page galley preserves swaps, duplicates, blanks and one-based progress',async()=>{
  const progress:number[][]=[]
  const bytes=new Uint8Array(sample('proof/galley.pdf'))
  const result=await scanTallyPdf(bytes,'QRCode','fine',(n,total)=>progress.push([n,total]))
  assert.deepEqual(progress,Array.from({length:8},(_,i)=>[i+1,8]))
  assert.equal(result.pages,8)
  assert.equal(result.sizes.length,8)
  assert.deepEqual(result.limited,[])
  assert.deepEqual(result.hits.map(h=>[h.page,h.text]),
    [[1,1],[2,3],[3,2],[4,4],[6,6],[7,6],[8,8]].map(([page,id])=>[page,'https://example.org/audio/00'+id]))
  assert.ok(bytes.byteLength>0)
})

test('print intent skips screen-only stamps and preserves printable annotations',async()=>{
  for(const flag of [0,4]){
    const stamp=`/Annots [<< /Type /Annot /Subtype /Stamp /Rect [50 50 98 98] /F ${flag} /AP << /N 3 0 R >> >>]`
    const result=await scanTallyPdf(fixture([1],100,100,stamp),'QRCode','normal')
    assert.deepEqual(result.hits.map(h=>h.text),flag?['A','A']:['A'])
  }
})

test('uses physical rotated page extent, reports resolution caps and selects one format',async()=>{
  const bytes=fixture([1],240,144,'/Rotate 90 /UserUnit 2')
  const result=await scanTallyPdf(bytes,'QRCode','normal')
  near(result.sizes[0].width,288*25.4/72)
  near(result.sizes[0].height,480*25.4/72)
  assert.equal(result.hits[0].text,'A')
  near(result.hits[0].box.left,6/144)
  near(result.hits[0].box.top,6/240)
  for(const format of ['DataMatrix','Code128','EAN13'] as const){
    assert.deepEqual((await scanTallyPdf(bytes,format,'normal')).hits,[])
  }
  const capped=await scanTallyPdf(fixture([0],1500,1500),'QRCode','normal')
  assert.deepEqual(capped.limited,[1])
  assert.deepEqual(capped.hits,[])
  for(const [width,height] of [[4252,213],[213,4252]]){
    const long=await scanTallyPdf(fixture([1],width,height),'QRCode','normal')
    assert.deepEqual(long.limited,[1])
    assert.equal(long.hits[0].text,'A')
  }
})

test('size, signature, PDF loading, geometry, options and callback faults are generic',async()=>{
  const scan=(bytes:Uint8Array)=>scanTallyPdf(bytes,'QRCode','normal')
  await assert.rejects(scan(new Uint8Array()),failure('pdfSize'))
  await assert.rejects(scan(new Uint8Array(MAX_PDF+1)),failure('pdfSize'))
  await assert.rejects(scan(new Uint8Array(MAX_PDF)),failure('badPdf'))
  await assert.rejects(scan(Buffer.from('%PDF-1.7\nprivate-test-marker\n')),failure('badPdf'))
  await assert.rejects(scan(fixture([0],480,10)),failure('geometry',1))
  const good=fixture([1,1])
  await assert.rejects(scanTallyPdf(good,'other' as 'QRCode','normal'),failure('unsupported'))
  await assert.rejects(scanTallyPdf(good,'QRCode','preview' as 'fine'),failure('unsupported'))
  await assert.rejects(scanTallyPdf(good,'QRCode','normal',n=>{
    if(n===2)throw new Error('private-test-marker')
  }),failure('aborted',2))
  assert.equal((await scan(good)).hits.length,2)
})

test('500 tiny pages can finish, but an extra page fails before rendering',async()=>{
  const counts=Array<number>(MAX_PAGES).fill(0)
  const result=await scanTallyPdf(fixture(counts,10,10),'QRCode','normal')
  assert.equal(result.sizes.length,MAX_PAGES)
  assert.deepEqual(result.hits,[])
  let called=false
  await assert.rejects(scanTallyPdf(fixture([...counts,0],10,10),'QRCode','normal',()=>{called=true}),
    failure('tooManyPages'))
  assert.equal(called,false)
})

test('dense pages cross the 256-symbol reader boundary without silently truncating',async()=>{
  const counts=[255,256,257,500,500,232]
  const result=await scanTallyPdf(fixture(counts,1200,1008),'QRCode','normal')
  assert.equal(result.hits.length,TALLY_LIMITS.perFile)
  assert.deepEqual(counts.map((_,i)=>result.hits.filter(h=>h.page===i+1).length),counts)
  assert.ok(result.hits.every(h=>h.text==='A'))
  assert.equal(new Set(result.hits.map(({page,box})=>[page,box.left,box.top].join())).size,2000)
  await assert.rejects(scanTallyPdf(fixture([501],1200,1008),'QRCode','normal'),failure('tooManyCodes',1))
  await assert.rejects(scanTallyPdf(fixture([500,500,500,500,1],1200,1008),'QRCode','normal'),
    failure('tooManyCodes',5))
})
