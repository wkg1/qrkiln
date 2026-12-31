import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {pageBox,readText,renderPlan,ProofFailure} from '../src/proofCore'
import {parseExpected,compareCodes,reportCsv} from '../src/proofCompare'
import {proofSheet} from '../src/proofSheet'

test('PDF render limits preserve the aspect ratio and disclose resolution caps',()=>{
  assert.deepEqual(renderPlan(420,595,'normal'),{dpi:144,scale:2,limited:false})
  assert.deepEqual(renderPlan(612,792,'fine'),{dpi:216,scale:3,limited:false})
  for(const [w,h] of [[3000,4000],[700,10000],[14400,14400],[3000,3000],[8000,1000]]){
    const plan=renderPlan(w,h,'fine')
    assert.ok(plan.limited&&plan.scale>0)
    assert.ok(plan.scale*Math.max(w,h)<=6000.001)
    assert.ok(w*h*plan.scale**2<=7500001)
  }
  for(const bad of [NaN,-1,0,2,Infinity,14401])assert.throws(()=>renderPlan(600,bad,'fine'),ProofFailure)
})

test('rotated reads stay anchored to their visible page',()=>{
  const corners=[{x:10,y:180},{x:10,y:120},{x:40,y:120},{x:40,y:180}]
  const box=pageBox(corners,100,200)
  assert.equal(box.left,.1);assert.equal(box.top,.6)
  assert.ok(Math.abs(box.width-.3)<1e-6&&Math.abs(box.height-.3)<1e-6)
  assert.deepEqual(pageBox(corners.slice().reverse(),100,200),box)
  assert.throws(()=>pageBox(corners.slice(1),100,200),ProofFailure)
  assert.throws(()=>pageBox(corners.map(p=>({...p,x:0})),100,200),ProofFailure)
})

test('the scanner never silently fixes ambiguous or invalid text',()=>{
  const link='https://example.org/航线?ref=1&k=%3A'
  const utf8=(s:string)=>new TextEncoder().encode(s)
  assert.equal(readText(utf8(link)),link)
  assert.equal(readText(utf8('\ufeff'+link)),'\ufeff'+link)
  assert.equal(readText(utf8('x'.repeat(512))).length,512)
  assert.equal(readText(utf8('x'.repeat(513))),'')
  assert.equal(readText(Uint8Array.of(192,175)),'')
})

test('both printable sheets and the anonymous CSV reproduce the published eight-page review',()=>{
  const read=(part:string)=>readFileSync('examples/proof/'+part,'utf8').replaceAll('\r\n','\n')
  const rows=parseExpected(read('expected.csv'))
  const found=[1,3,2,4,0,6,6,8].flatMap((n,i)=>n?[{page:i+1,text:rows[n-1].url}]:[])
  const check=compareCodes(rows,found,8)
  assert.equal(reportCsv(check,false).replaceAll('\r\n','\n'),read('review.csv'))
  for(const lang of ['en','zh'] as const)assert.equal(proofSheet(check,lang,{quality:'normal',limited:[]}),read('review-'+lang+'.html'))
  const corrected=rows.map(e=>({page:e.page!,text:e.url}))
  assert.equal(compareCodes(rows,corrected,8).ok,true)
})

const version=JSON.parse(readFileSync('package.json','utf8')).version
const standalone='release/QRKiln-'+version+'-proof.html'
test('portable checker has local workers, a hash-bound script, two real galleys and readable license notices',{skip:!existsSync(standalone)},()=>{
  const contents=readFileSync(standalone,'utf8')
  assert.equal(contents,readFileSync('dist/proof.html','utf8'))
  const scripts=Array.from(contents.matchAll(/<script type="module">([\s\S]*?)<\/script>/g),m=>m[1])
  assert.equal(scripts.length,1)
  assert.doesNotMatch(scripts[0],/<\/?(?:!doctype|head|body|html|title|script|meta|style)\b/i)
  const digest=createHash('sha256').update(scripts[0]).digest('base64')
  for(const clause of ["default-src 'none'","connect-src 'none'","script-src 'sha256-"+digest+"' 'wasm-unsafe-eval'","worker-src blob:","form-action 'none'","base-uri 'none'"])assert.ok(contents.includes(clause))
  assert.doesNotMatch(contents,/<(?:script|iframe)\b[^>]*\ssrc=|<link[^>]*\brel="(?:stylesheet|preload)"/i)
  for(const f of ['galley.pdf','fixed.pdf'])assert.ok(scripts[0].includes(readFileSync('examples/proof/'+f,'base64')))
  for(const f of ['approved','reprint','corrected'])assert.ok(scripts[0].includes(readFileSync('examples/revision/'+f+'.pdf','base64')))
  for(const notice of ['Apache License','SIL OPEN FONT LICENSE','zxing-wasm ','pdfjs-dist ','LICENSE_JBIG2','LICENSE_OPENJPEG','Adobe Systems'])assert.ok(contents.includes(notice),notice)
  assert.ok(contents.includes('https://app.royalty.dev/wkg1/qrkiln'))
  assert.ok(Buffer.byteLength(contents)<4_000_000)
})
