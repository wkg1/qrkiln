import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import QRCode from 'qrcode'
import '../tools/canvas'
import {defaults} from '../src/plan'
import {inspectSlice, type Target} from '../src/sliceScan'

const start = 'G21\nG90\nM83\n;TYPE:Solid infill\n'
const tag = (index:number, payload:string, x=4, y=5):Target =>
  ({index, payload, x, y, width:47, height:67.445})

function stroke(x:number,y:number,end:number) {
  return `G0 X${x.toFixed(4)} Y${y.toFixed(4)}\nG1 X${end.toFixed(4)} E0.1\n`
}
function layer(z:number,tool:number,width=.44) {
  return `T${tool}\nG0 Z${z}\n;WIDTH:${width}\n`
}

// Synthetic raster fill, independent of the application's render/mesh code.
// Send three extrusion lines per dark module row, traveling over the white gaps.
function qr(t:Target,payload:string|QRCode.QRCodeSegment[]=t.payload) {
  const {modules} = QRCode.create(payload,{errorCorrectionLevel:'M'})
  const n = modules.size, pitch=1.2
  const left=t.x+(t.width-n*pitch)/2, top=t.y+t.height-11
  let g=''
  for(let row=0;row<n;row++){
    for(let x=0;x<n;){
      if(!modules.get(row,x)){x++;continue}
      const begin=x
      while(x<n&&modules.get(row,x)) x++
      for(let j=0;j<3;j++)
        g+=stroke(left+begin*pitch+.2,top-row*pitch-.2-j*.4,left+x*pitch-.2)
    }
  }
  return g
}

function solid(t:Target) {
  let g=''
  for(let y=.2;y<t.height;y+=.4) g+=stroke(t.x+.2,t.y+y,t.x+t.width-.2)
  return g
}

test('reads actual bead paths in plate coordinates, excluding the base, purge and higher layers', async()=>{
  const a=tag(45,'工作间 🛠',4,74.445), b=tag(6,'TABLE 07',54,74.445)
  const progress:number[][]=[]
  const text=start+layer(2.4,0)+solid(a)+solid(b)+layer(2.6,2)+qr(a)+qr(b)+
    layer(3,1)+qr(b)+qr(a)+layer(3,7)+stroke(0,80,200)+stroke(1,2,200)+
    layer(3.2,8)+solid(a)+solid(b)
  const report=await inspectSlice(text,[a,b],defaults,(done,total)=>progress.push([done,total]))
  assert.deepEqual(progress,[[1,2],[2,2]])
  assert.deepEqual(report.layers,[2.6,3])
  assert.deepEqual(report.above,[45,6])
  assert.equal(report.highestExtra,3.2)
  assert.deepEqual(report.noBase,[])
  assert.deepEqual(report.baseTools,[0])
  assert.deepEqual(report.tools,[1,2])
  assert.equal(report.estimatedWidth,false)
  assert.ok(report.count>1000)
  assert.deepEqual(report.rows.map(({index,match,top,stack,tools})=>({index,match,top,stack,tools})),[
    {index:45,match:'ok',top:true,stack:true,tools:[1,2]},
    {index:6,match:'ok',top:true,stack:true,tools:[1,2]},
  ])
  const preview=report.rows[0].preview
  assert.ok(preview.height<=256 && preview.height>preview.width)
  const ctx=preview.getContext('2d')!
  const {data}=ctx.getImageData(0,0,preview.width,preview.height)
  assert.ok(data.subarray(0,data.length/2).some(n=>n<60))
  assert.ok(data.subarray(Math.floor(data.length*.88)).every(n=>n===255))
})

test('reports a decoded mismatch separately, without returning either payload',async()=>{
  const t=tag(4,'expected-private'), other='different-secret'
  const report=await inspectSlice(start+layer(3,0)+qr(t,other),[t],defaults)
  const [row]=report.rows
  assert.equal(row.match,'wrong')
  assert.equal(row.top,false)
  assert.equal(row.stack,false)
  assert.deepEqual(Object.keys(row).sort(),['index','match','preview','stack','tools','top'])
  const plain=JSON.stringify(report)
  assert.equal(plain.includes(t.payload),false)
  assert.equal(plain.includes(other),false)
})

test('does not accept a decoded text prefix if another segment contains invalid UTF-8',async()=>{
  const t=tag(2,'PREFIX')
  const code=qr(t,[{mode:'alphanumeric',data:t.payload},{mode:'byte',data:Uint8Array.of(255)}])
  const {rows}=await inspectSlice(start+layer(3,0)+code,[t],defaults)
  assert.equal(rows[0].match,'wrong')
})

test('uses the plate’s highest relief layer and detects either type of fragile projection', async()=>{
  const a=tag(7,'TOP LOST'), b=tag(2,'LOWER INK',54)
  const report=await inspectSlice(start+layer(2.6,1)+qr(a)+solid(b)+layer(3,2)+qr(b),[a,b],defaults)
  assert.deepEqual(report.rows.map(r=>[r.match,r.top,r.stack,r.tools]),[
    ['fragile',false,true,[1]], ['fragile',true,false,[1,2]],
  ])
  const {preview:p}=report.rows[0]
  assert.ok(p.getContext('2d')!.getImageData(0,0,p.width,p.height).data.every(n=>n===255))
})

test('renders per-path widths and uses the target snapshot captured before the first yield',async()=>{
  const a=tag(3,'DENSE'), b=tag(6,'DENSE',54)
  const text=start+layer(3,1)+qr(a)+layer(3,1,3)+qr(b)
  const scan=inspectSlice(text,[a,b],defaults)
  a.payload='changed while scanning'
  const {rows}=await scan
  assert.deepEqual(rows.map(r=>r.match),['ok','unreadable'])
  const dark=rows.map(({preview:p})=>{
    const {data}=p.getContext('2d')!.getImageData(0,0,p.width,p.height)
    return data.reduce((count,v)=>count+Number(v<128),0)
  })
  assert.ok(dark[1]>1.5*dark[0])
})

test('distinguishes empty footprints, unreadable paths and a base-only file',async()=>{
  const a=tag(1,'one'), b=tag(2,'two',54)
  const text=start+'G0 Z2.4\n'+stroke(6,8,12)
  const base=await inspectSlice(text,[a],defaults)
  assert.deepEqual(base.layers,[])
  assert.deepEqual(base.baseTools,[0])
  assert.deepEqual(base.tools,[])
  assert.equal(base.rows[0].match,'missing')
  const report=await inspectSlice(text+'G0 Z2.8\n'+stroke(56,8,70),[a,b],defaults)
  assert.equal(report.estimatedWidth,true)
  assert.deepEqual(report.rows.map(r=>r.match),['missing','unreadable'])
  assert.deepEqual(report.layers,[2.8])
  assert.deepEqual(report.noBase,[2])
})

test('rejects invalid dimensions, oversized batches and invalid input without emitting partial results', async()=>{
  const t=tag(0,'sample')
  await assert.rejects(inspectSlice('',[t],defaults),{name:'RangeError',message:'empty'})
  for(const width of [0,Infinity,-1,Number.NaN,1e30]) {
    await assert.rejects(inspectSlice('',[{...t,width}],defaults),{name:'RangeError',message:'invalid'})
  }
  await assert.rejects(inspectSlice('',Array(101).fill(t),defaults),{name:'RangeError',message:'limit'})
  let calls=0
  const unsupported=start+layer(3,1)+stroke(5,10,15)+'G2 X12 Y12 I0 J1 E1\n'
  await assert.rejects(inspectSlice(unsupported,[t],defaults,()=>calls++),{name:'RangeError',message:'unsupported'})
  assert.equal(calls,0)
})
