import type {PageBox} from './proofCore'
import type {ScanResult} from './proofScan'
import type {Revision,RevisionRow,SheetChange,SheetSize,Spot} from './revisionTypes'

export type Slice={sizes:SheetSize[];boxes:PageBox[]}
export type Audit={result:Revision;before:Slice;after:Slice;quality:'normal'|'fine'}
export type Finding=
  | {kind:'qr';row:RevisionRow}
  | {kind:'sheet';sheet:SheetChange}
  | {kind:'limit';page:number;before:boolean;after:boolean}
export type Side='before'|'after'
export type Frame={x:number;y:number;side:number}
export type Pair<T>={before:T;after:T}

// A preview needs the geometry, never the decoded data, of the two documents.
export function geometry(scan:ScanResult):Slice {
  return {
    sizes:scan.sizes.map(({width,height})=>({width,height})),
    boxes:scan.hits.map(({box:{left,top,width,height}})=>({left,top,width,height}))
  }
}

export function findings(r:Revision){
  const attention:Finding[]=[],same:Finding[]=[]
  for(const row of r.entries){
    const list=row.status==='same'?same:attention
    list.push({kind:'qr',row})
  }
  for(const sheet of r.pageChanges)attention.push({kind:'sheet',sheet})
  const before=new Set(r.beforeLimited),after=new Set(r.afterLimited)
  for(const page of [...new Set([...before,...after])].sort((a,b)=>a-b)){
    attention.push({kind:'limit',page,before:before.has(page),after:after.has(page)})
  }
  return {attention:attention.length,items:[...attention,...same]}
}

export function detailPages(item:Finding|undefined,fallback=1):Pair<number>{
  if(!item)return {before:fallback,after:fallback}
  if(item.kind==='qr'){
    const left=item.row.before?.page,right=item.row.after?.page
    return {before:left??right??fallback,after:right??left??fallback}
  }
  const p=item.kind==='limit'?item.page:item.sheet.page
  return {before:p,after:p}
}

export function meaningfulOffset(r:RevisionRow){
  return !!(r.before&&r.after&&r.before.page===r.after.page)
}

// The two magnifiers share a physical scale. Nearby positions use the very
// same window, so a small move stays visible. For a distant pair or a different
// page we center each crop separately and label both positions explicitly.
export function focusFrames(review:Audit,row:RevisionRow){
  const a=row.before,b=row.after
  if(!a&&!b)throw new RangeError('position')
  function extent(part:Slice,point:Spot|null){
    if(!point)return 0
    const size=part.sizes[point.page-1],box=part.boxes[point.index]
    return Math.max(box.width*size.width,box.height*size.height)
  }
  const length=Math.max(12,extent(review.before,a),extent(review.after,b))
  const span=a&&b?Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)):0
  const together=!a||!b||meaningfulOffset(row)&&span<=1.15*length
  const side=length*2.55+(together?span:0)
  const center=(spot:Spot):Frame=>({x:spot.x,y:spot.y,side})
  if(!together&&a&&b)return {before:center(a),after:center(b),together:false}
  const focus=a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,side}:center((a??b)!)
  return {before:focus,after:focus,together:true}
}
