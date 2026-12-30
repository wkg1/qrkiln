import assert from 'node:assert/strict'
import test from 'node:test'
import '../tools/canvas'
import { series } from '../src/batch'
import { defaultJig, JigError, jigCsv, jigSvg, layoutJig, validateJig } from '../src/jig'
import type { Jig, JigCode, JigPage } from '../src/jig'
import { lettering } from '../src/lettering'
import { defaults, makePlan } from '../src/plan'
import type { Plan, Ring, Shape } from '../src/types'

const inventory = series('BIN-{n}', 'BIN {n}', 1, 20, 3).map(job =>
  makePlan(job, {...defaults,shape:'tile',width:40}, lettering))
const blank = (shape:Shape, width:number, label='') =>
  makePlan({payload:'private-jig-example',label}, {...defaults,shape,width}, lettering)
const tile = blank('tile',40)

function fails(code:JigCode, call:() => unknown) {
  assert.throws(call, (e:unknown) => e instanceof JigError && e.code === code && e.message === code)
}

/** Parse the serialized path commands independently, recomputing the actual
 * drawing bounds in integer 0.00001 mm units without using SVG writer helpers. */
function verifyPage(plans:Plan[], page:JigPage) {
  const svg = jigSvg(plans,page)
  const lines = svg.split('\n')
  assert.equal(lines.shift(), '<svg xmlns="http://www.w3.org/2000/svg" width="'+page.width+'mm" height="'+
    page.height+'mm" viewBox="0 0 '+page.width+' '+page.height+'" fill-rule="evenodd">')
  assert.equal(lines.pop(), '')
  assert.equal(lines.pop(), '</svg>')
  assert.equal(lines.length, page.slots.length)
  assert.doesNotMatch(svg, /stroke|script|metadata|href|style|<text|<circle|<rect|<image|private-jig|BIN-/i)
  let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity
  for (const [i,line] of lines.entries()) {
    const s = page.slots[i], p = plans[s.index]
    const group = /^<g transform="translate\(([\d.]+) ([\d.]+)\)"><path fill="#000000" d="([MLZ\d. ]+)"\/><\/g>$/.exec(line)
    assert.ok(group)
    const x = Number(group[1]), y = Number(group[2])
    assert.deepEqual([x,y], [s.x,s.y])
    const subpaths = group[3].split('Z')
    assert.equal(subpaths.pop(), '')
    assert.equal(subpaths.length, p.marks.length)
    for (const [k,ring] of p.marks.entries()) {
      const commands = [...subpaths[k].matchAll(/([ML])([\d.]+) ([\d.]+)/g)]
      assert.equal(commands.map(m=>m[0]).join(''), subpaths[k])
      assert.equal(commands.length, ring.length)
      for (const [j,cmd] of commands.entries()) {
        assert.equal(cmd[1], j ? 'L' : 'M')
        assert.equal(cmd[2], String(+ring[j][0].toFixed(5)))
        assert.equal(cmd[3], String(+ring[j][1].toFixed(5)))
        const u = Math.round((x+Number(cmd[2]))*1e5), v = Math.round((y+Number(cmd[3]))*1e5)
        left = Math.min(left,u)
        right = Math.max(right,u)
        top = Math.min(top,v)
        bottom = Math.max(bottom,v)
      }
    }
  }
  assert.deepEqual(page.ink,{x:left/1e5,y:top/1e5,width:(right-left)/1e5,height:(bottom-top)/1e5})
}

test('inventory jig emits exactly 9 + 9 + 2 engraved tags and a numeric map in original order', () => {
  const pages = layoutJig(inventory)
  assert.deepEqual(pages.map(p => [p.page,p.slots.length]), [[1,9],[2,9],[3,2]])
  for (const page of pages) verifyPage(inventory,page)
  assert.ok(pages[2].ink.width < pages[0].ink.width && pages[2].ink.height < pages[0].ink.height)
  const csv = jigCsv(pages)
  assert.equal(csv.endsWith('\r\n'), true)
  const [header,...lines] = csv.trimEnd().split('\r\n')
  assert.equal(header, 'page,row,column,slot,item,center_x_mm,center_y_mm,left_mm,top_mm,width_mm,height_mm')
  assert.equal(lines.length,20)
  assert.equal(lines[0],'1,1,1,1,1,30,30,10,5.9,40,48.2')
  assert.equal(lines[8],'1,3,3,9,9,150,150,130,125.9,40,48.2')
  assert.equal(lines[9],'2,1,1,1,10,30,30,10,5.9,40,48.2')
  assert.equal(lines[19],'3,1,2,2,20,90,30,70,5.9,40,48.2')
  assert.ok(lines.every((s,i)=>/^\d+(?:,\d+(?:\.\d{1,5})?){10}$/.test(s) && Number(s.split(',')[4])===i+1))
  assert.doesNotMatch(JSON.stringify(pages)+csv, /BIN|payload|label|marks/)
})

test('skipped cells consume capacity only on the first sheet and produce no elements or CSV rows', () => {
  for (const skip of [1,2,7,8]) {
    const pages = layoutJig(inventory,{...defaultJig,skip})
    const slots = pages.flatMap(p=>p.slots)
    assert.equal(slots.length,20)
    assert.equal(pages.length,Math.ceil((skip+20)/9))
    assert.equal(pages[0].slots.length,9-skip)
    assert.equal(pages[1].slots[0].slot,1)
    for (const [i,s] of slots.entries()) {
      const n = (skip+i)%9
      assert.deepEqual([s.index,s.slot,s.row,s.column],[i,n+1,1+Math.floor(n/3),1+n%3])
    }
    assert.equal(jigCsv(pages).trimEnd().split('\r\n').length,21)
    verifyPage(inventory,pages[0])
    verifyPage(inventory,pages.at(-1)!)
  }
})

test('mixed shapes and variable heights center each blank around the same grid, omitting cut contours and holes', () => {
  const plans = [blank('keytag',49,'Door 7'), blank('arch',52), blank('disc',60,'A'), tile, inventory[0]]
  const jig = {width:175.125,height:182.375,firstX:45.125,firstY:48.75,pitchX:82.25,pitchY:84.75,columns:2,rows:2,skip:0}
  assert.ok(plans[0].hole && plans[0].body.length===2)
  const pages = layoutJig(plans,jig)
  for (const page of pages) {
    verifyPage(plans,page)
    for (const s of page.slots) {
      assert.equal(s.cx, jig.firstX+(s.column-1)*jig.pitchX)
      assert.equal(s.cy, jig.firstY+(s.row-1)*jig.pitchY)
      assert.ok(Math.abs(s.x+plans[s.index].width/2-s.cx) < .00001)
      assert.ok(Math.abs(s.y+plans[s.index].height/2-s.cy) < .00001)
    }
  }
  assert.deepEqual([pages[0].slots[3].height,pages[1].slots[0].height],[40,48.2])
})

test('ink bounds follow the actual extreme mark in each direction, including an incomplete first row', () => {
  const a:Plan = {...tile,marks:[[[2,3],[32.0123456,4],[10,22]]]}
  const b:Plan = {...tile,marks:[[[7.123456,2],[18,5],[8,29.111119]]]}
  const [page] = layoutJig([a,b],{...defaultJig,skip:2})
  assert.deepEqual(page.slots.map(s=>[s.x,s.y]),[[130,10],[10,70]])
  assert.deepEqual(page.ink,{x:17.12346,y:13,width:144.88889,height:86.11112})
  verifyPage([a,b],page)
})

test('reserve all cells for the largest width and height, including unoccupied and skipped corners', () => {
  function reject(code:JigCode, patch:Partial<Jig>, plans:Plan[]=[tile]) {
    const jig = {...defaultJig,...patch}
    validateJig(jig) // dimensions are checked only with actual blanks
    fails(code,()=>layoutJig(plans,jig))
  }
  reject('boundsX',{firstX:19.999,skip:1})
  reject('boundsY',{firstY:19.999,skip:3})
  reject('boundsX',{pitchX:65.001})
  reject('boundsY',{height:169.999})
  reject('overlapX',{pitchX:39.999})
  reject('overlapY',{pitchY:40},[tile,inventory[0]])
  reject('overlapX',{pitchX:59.999},[tile,blank('disc',60)])
  reject('overlapY',{},[tile,blank('keytag',47,'Label')])
  reject('boundsY',{firstY:22},[...Array(9).fill(tile),inventory[0]])
  const touching = {...defaultJig,width:120,height:120,firstX:20,firstY:20,pitchX:40,pitchY:40}
  const edge = layoutJig(Array(9).fill(tile),touching)[0].slots.at(-1)!
  assert.deepEqual([edge.x+edge.width,edge.y+edge.height],[120,120])
})

test('single-slot and large grids terminate with exactly the occupied positions', () => {
  const only = {width:32,height:32,firstX:16,firstY:16,pitchX:.001,pitchY:.001,columns:1,rows:1,skip:0}
  const plans = Array<Plan>(100).fill(blank('disc',32))
  const pages = layoutJig(plans,only)
  assert.equal(pages.length,100)
  assert.equal(pages[99].slots[0].index,99)
  assert.equal(pages[99].slots[0].slot,1)
  verifyPage(plans,pages[99])
  const large = layoutJig(plans,{...only,width:2000,height:2000,columns:62,rows:62,pitchX:32,pitchY:32,skip:3843})
  assert.deepEqual(large.map(p=>p.slots.length),[1,99])
  assert.deepEqual([large[0].slots[0].row,large[0].slots[0].column],[62,62])
  assert.equal(large[1].slots[0].index,1)
  fails('count',()=>layoutJig([]))
  fails('count',()=>layoutJig([...plans,tile]))
})

test('template validation rejects unsafe values, submicron fields and invalid capacity without drawing', () => {
  const limits: [JigCode, (keyof Jig)[], number[]][] = [
    ['size',['width','height'],[31.999,2000.001,180.0001]],
    ['origin',['firstX','firstY'],[-1,2000.001,30.0001]],
    ['pitch',['pitchX','pitchY'],[0,-.1,.0001,60.0001,2000.001]],
    ['grid',['rows','columns'],[0,-1,1.2,101]],
    ['skip',['skip'],[-1,0.1,9,10]],
  ]
  for (const [code,keys,values] of limits) for (const key of keys) {
    for (const n of [...values,Infinity,-Infinity,NaN,Number.MAX_VALUE,undefined,null,'1']) {
      const jig = {...defaultJig,[key]:n} as Jig
      fails(code,()=>validateJig(jig))
      fails(code,()=>layoutJig([tile],jig))
    }
  }
  validateJig({...defaultJig,columns:100,rows:100,skip:9999})
  validateJig({...defaultJig,firstX:.1+.2,pitchY:2000,width:32,height:2000})
  const jig = {...defaultJig,firstX:30.1+.2,width:180.123,firstY:30.123}
  const [page] = layoutJig([tile],jig)
  assert.equal(page.slots[0].cx,30.3)
  assert.match(jigSvg([tile],page),/translate\(10.3 10.123\)/)
})

test('malformed marks or stale positions cannot inject metadata or additional geometry', () => {
  for (const marks of [
    [], [[]], [[[0,0],[1,1]]], [[[0,0],[1,1],[2,2]]],
    [[[1,1],[Infinity,2],[1,3]]], [[[1,1],[2,NaN],[2,3]]],
    [[[-1,0],[2,3],[2,2]]], [[[0,0],[2,41],[4,1]]],
  ] as Ring[][]) fails('geometry',()=>layoutJig([{...tile,marks}]))
  fails('geometry',()=>layoutJig([{...tile,width:NaN}]))
  const plan:Plan = {...tile, ink:'" onload="bad', paper:'<script/>', label:'private-jig-example'}
  const [page] = layoutJig([plan])
  verifyPage([plan],page)
  fails('geometry',()=>jigSvg([plan],{...page,ink:{...page.ink,x:1}}))
  const forged = {...page,slots:[{...page.slots[0],x:'=1+2' as unknown as number}]}
  fails('geometry',()=>jigCsv([forged]))
  fails('geometry',()=>jigSvg([plan],forged))
})
