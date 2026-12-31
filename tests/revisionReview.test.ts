import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compareRevision} from '../src/revisionCompare'
import {detailPages,findings,focusFrames,geometry} from '../src/revisionReview'
import type {Audit} from '../src/revisionReview'
import type {ScanResult} from '../src/proofScan'
import {describeFinding,itemName} from '../src/revisionCopy'

const read=(page:number,x:number,y:number,text='PRIVATE')=>({
  page,text,box:{left:x/200-.05,top:y/300-.04,width:.1,height:.08}
})
const scan=(...hits:ReturnType<typeof read>[]):ScanResult=>({
  pages:3,hits,sizes:Array.from({length:3},()=>({width:200,height:300})),quality:'normal',limited:[]
})
const audit=(a:ScanResult,b:ScanResult):Audit=>({
  before:geometry(a),after:geometry(b),quality:'normal',result:compareRevision(a,b)
})
const en=(a:string,b:string)=>b
test('only geometry and fixed labels survive a revision audit',()=>{
  const a=scan(read(1,30,60,'PRIVATE')),b=scan(read(1,30,60,'NEW'))
  const review=audit(a,b)
  assert.doesNotMatch(JSON.stringify(review),/PRIVATE|NEW|text/)
  const result=findings(review.result)
  assert.equal(result.attention,1)
  assert.equal(itemName(result.items[0],en),'Changed')
  assert.match(describeFinding(result.items[0],en),/Different data/)
  a.hits[0].box.left=0
  b.sizes[0].height=1
  assert.notEqual(review.before.boxes[0].left,0)
  assert.equal(review.after.sizes[0].height,300)
})
test('centered crops remain physically comparable even for moves and unmatched reads',()=>{
  for(const [page,x,together] of [[1,96,true],[1,150,false],[2,90,false]] as const){
    const review=audit(scan(read(1,90,85)),scan(read(page,x,85)))
    const item=findings(review.result).items[0]
    assert.deepEqual(detailPages(item),{before:1,after:page})
    const crops=focusFrames(review,review.result.entries[0])
    assert.equal(crops.together,together)
    assert.equal(crops.before.side,crops.after.side)
    assert.equal(crops.before.x,together?93:90)
    assert.equal(crops.after.x,together?93:x)
    assert.ok(crops.before.side>48)
    assert.match(describeFinding(item,en),page===1?/mm apart/:/different page/)
  }
  for(const rev of [audit(scan(),scan(read(3,84,92))),audit(scan(read(3,84,92)),scan())]){
    const item=findings(rev.result).items[0]
    assert.deepEqual(detailPages(item),{before:3,after:3})
    const frames=focusFrames(rev,rev.result.entries[0])
    assert.deepEqual(frames.before,frames.after)
  }
})
test('attention first, common resolution warnings combined and page-only review navigable',()=>{
  const a=scan(read(1,80,50),read(2,100,60,'lost')),b=scan(read(1,80,50))
  a.limited=[3,1];b.limited=[1]
  b.sizes[1].width+=1
  const {items,attention}=findings(audit(a,b).result)
  assert.equal(attention,4)
  assert.deepEqual(items.map(i=>itemName(i,en)),['Missing','Resized','Capped','Capped','Match'])
  assert.match(describeFinding(items[2],en),/Both PDFs/)
  assert.match(describeFinding(items[3],en),/Approved/)
  assert.deepEqual(items.map(i=>detailPages(i).after),[2,2,1,3,1])
  assert.deepEqual(detailPages(undefined,2),{before:2,after:2})
  const empty=audit(scan(),scan()).result
  assert.deepEqual(findings(empty),{items:[],attention:0})
  assert.equal(empty.ok,false)
})
