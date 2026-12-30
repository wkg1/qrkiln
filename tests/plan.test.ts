import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,diagnose,makePlan,profile,wifiValue,linkValue} from '../src/plan'
import {signedArea,traceGrid} from '../src/contours'
import {alphaRings} from '../src/lettering'

test('all 3 × 3 pixel patterns trace closed, corner-separated outlines',()=>{
  for(let mask=0;mask<512;mask++){
    const grid=Array.from({length:9},(_,i)=>(mask>>i)&1)
    const rings=traceGrid(grid,3,3,.08)
    const seen=new Set<string>()
    let total=0
    for(const ring of rings){
      total+=signedArea(ring)
      for(const p of ring){
        assert(!seen.has(p.join(',')))
        seen.add(p.join(','))
      }
    }
    assert(Math.abs(total-grid.reduce((a,b)=>a+b,0))<.15)
  }
})
test('contours retain counters and separate diagonals in letter artwork',()=>{
  const px=new Uint8ClampedArray(9*9*4)
  for(let i=2;i<7;i++)for(let j=2;j<7;j++)if(i===2||i===6||j===2||j===6)px[4*(i+j*9)+3]=255
  for(const [x,y] of [[1,1],[4,4]])px[4*(x+y*9)+3]=255
  const rs=alphaRings(px,9,9)
  assert.equal(rs.length,2)
  assert.ok(rs.some(r=>signedArea(r)<0))
  assert.ok(rs.some(r=>signedArea(r)>0))
})
test('body orientation, quiet zone and module sizing across shapes',()=>{
  for(const shape of ['keytag','disc','arch','tile'] as const){
    for(const width of [32,48,120,160]){
      const p=makePlan({payload:'https://example.org/menu?table=09',label:''},{...defaults,shape,width})
      const prof=profile(shape,width,false)
      assert(signedArea(p.body[0])>0)
      for(const ring of p.body) for(const [x,y] of ring){
        assert(x>=-1e-6&&x<=width+1e-6 && y>=-1e-6&&y<=p.height+1e-6)
      }
      assert(Math.abs((p.qr.cells+8)*p.qr.pitch-prof.field)<1e-7)
      assert(diagnose(p).contrast>6)
      assert.equal(p.body.length,shape==='keytag'?2:1)
      assert(p.qr.y>p.qr.pitch*4)
    }
  }
})
test('payload limits and unsuitable print conditions are surfaced',()=>{
  assert.throws(()=>makePlan({payload:'', label:''},defaults))
  assert.throws(()=>makePlan({payload:'测'.repeat(172),label:''},defaults))
  const p=makePlan({payload:'long'.repeat(70),label:''},{...defaults,width:34,paper:'#000000'})
  assert(diagnose(p).small)
  assert(diagnose(p).lowContrast)
  assert(diagnose(p).ideal>p.width)
})
test('Wi-Fi escaping and URL protocol validation',()=>{
  assert.equal(wifiValue('Hall;2','a:b,c"d\\e',false,true),'WIFI:T:WPA;S:Hall\\;2;P:a\\:b\\,c\\"d\\\\e;H:true;;')
  assert.equal(wifiValue('Hall','',true,false),'WIFI:T:nopass;S:Hall;;')
  for(const str of ['javascript:alert(1)','https://u:p@abc.com','//abc.net','https://abc.com/ a']) assert.throws(()=>linkValue(str))
  assert.equal(linkValue(' https://example.org/茶 '),'https://example.org/茶')
})
