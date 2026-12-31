import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {prepareZXingModule as writer,writeBarcode} from 'zxing-wasm/writer'
import {prepareZXingModule as reader} from 'zxing-wasm/reader'
import {decodeTallyPage} from '../src/tallyRead'
import {ProofFailure} from '../src/proofCore'
import type {TallyFormat} from '../src/tallyTypes'

function setup(file:string){
  const resource=new URL(import.meta.resolve('zxing-wasm/'+file+'/zxing_'+file+'.wasm'))
  return {overrides:{wasmBinary:new Uint8Array(readFileSync(resource)).buffer,locateFile:()=> 'embedded/zxing_'+file+'.wasm'}}
}
writer(setup('writer'))
reader(setup('reader'))
type Layout={angle?:number;gap?:number;format?:TallyFormat;height?:number}

async function labels(rows:string[][],{angle=0,gap=34,format='Code128',height=48}:Layout={}){
  const linear=format==='Code128'||format==='EAN13'
  const w=linear?290:100,h=linear?height:100,pad=48,xgap=24
  const width=pad*2+w*rows[0].length+xgap*(rows[0].length-1)
  const total=pad*2+rows.length*h+gap*(rows.length-1)
  const rotate=angle%180!==0
  const c=createCanvas(rotate?total:width,rotate?width:total),ctx=c.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,c.width,c.height)
  ctx.translate(c.width/2,c.height/2)
  ctx.rotate(Math.PI*angle/180)
  ctx.translate(-width/2,-total/2)
  const pieces=new Map<string,Awaited<ReturnType<typeof loadImage>>>()
  for(const [i,row] of rows.entries())for(const [j,code] of row.entries()){
    if(!pieces.has(code)){
      const v=await writeBarcode(code,{format,scale:6})
      assert.ok(v.image,v.error)
      pieces.set(code,await loadImage(Buffer.from(await v.image.arrayBuffer())))
    }
    ctx.drawImage(pieces.get(code)!,pad+(w+xgap)*j,pad+(h+gap)*i,w,h)
  }
  return ctx.getImageData(0,0,c.width,c.height)
}

const A='0000125',B='0000126',C='0000127'
test('stacked Code 128 copies count individually in all four directions, including sequences of different IDs',async()=>{
  for(const angle of [0,90,180,270]){
    for(const rows of [[[A,A,A],[A,A,A],[A,A,A]],[[A,B,C],[A,C,B],[B,C,A]],[[A,A],[B,C],[A,A],[A,A]]]){
      const pixels=await labels(rows,{angle})
      const found=await decodeTallyPage(pixels,'Code128')
      assert.deepEqual(found.map(r=>r.text).sort(),rows.flat().sort())
      assert.equal(new Set(found.map(r=>JSON.stringify(r.box))).size,rows.flat().length)
      for(const {box} of found){
        assert.ok(box.width>0&&box.height>0&&box.left>=0&&box.top>=0)
        assert.ok(box.left+box.width<=1.001&&box.top+box.height<=1.001)
        assert.ok((angle%180?box.width*pixels.width:box.height*pixels.height)<=49)
      }
    }
  }
})
test('narrow breaks are ambiguous, and a single tall barcode stays one',async()=>{
  for(const gap of [1,2]){
    const found=await decodeTallyPage(await labels([[A],[A]],{gap}),'Code128')
    assert.deepEqual(found.map(h=>h.text),[''])
  }
  for(const gap of [4,24,150,320]){
    const found=await decodeTallyPage(await labels([[A],[A]],{gap}),'Code128')
    assert.deepEqual(found.map(h=>h.text),[A,A])
  }
  assert.deepEqual((await decodeTallyPage(await labels([[A]],{height:230}),'Code128')).map(h=>h.text),[A])
})
test('EAN-13 retains a leading zero and rejects other formats on the same run',async()=>{
  const x='0123456789012',y='5901234123457'
  for(const angle of [0,90,180,270]){
    const pixels=await labels([[x,y],[x,y]],{format:'EAN13',angle})
    assert.deepEqual((await decodeTallyPage(pixels,'EAN13')).map(h=>h.text).sort(),[x,x,y,y])
    assert.deepEqual(await decodeTallyPage(pixels,'Code128'),[])
  }
})
test('QR and Data Matrix duplicates stay distinct, with exact text only',async()=>{
  const rows=[['0019','0019'],['abc','ABC']]
  for(const format of ['QRCode','DataMatrix'] as const){
    const pixels=await labels(rows,{format})
    assert.deepEqual((await decodeTallyPage(pixels,format)).map(h=>h.text).sort(),rows.flat().sort())
    assert.deepEqual(await decodeTallyPage(pixels,'Code128'),[])
  }
})
test('bad pixels or a missing selection fail before decoding',async()=>{
  const image={width:5,height:6,data:new Uint8ClampedArray(120)}
  for(const bad of [{...image,width:NaN},{...image,height:200},{...image,width:6100}]){
    await assert.rejects(decodeTallyPage(bad,'QRCode'),ProofFailure)
  }
  await assert.rejects(decodeTallyPage(image,'All' as TallyFormat),ProofFailure)
})
