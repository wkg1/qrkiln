import {useEffect,useLayoutEffect,useRef,useState} from 'preact/hooks'
import {ChevronLeft,ChevronRight,FileText,Focus,LoaderCircle,Maximize2} from 'lucide-preact'
import {explain} from './proofCopy'
import type {T} from './proofCopy'
import type {OpenPdf} from './proofScan'
import {detailPages,focusFrames} from './revisionReview'
import type {Audit,Finding,Frame,Pair,Side} from './revisionReview'
import {changeName,coordinate,describeFinding,pageLabel,sideName} from './revisionCopy'
import type {Spot} from './revisionTypes'

export type OpenSlot={file:File|null;pdf:OpenPdf|null;pending:boolean;error:unknown}
type Actions={choose:(i:number)=>void;t:T}
type PageProps=Actions&{
  part:Side
  slot:OpenSlot
  page:number
  audit:Audit|null
  items:Finding[]
  selected:number
  frame?:Frame
}

function renderSpot(spot:Spot|null,part:Side,t:T){
  const name=sideName(part,t)
  if(!spot)return name+' · '+t('无对应读数','No paired read')
  const id=spot.index+1
  return name+' · '+String(id).padStart(2,'0')+' · '+coordinate(spot)
}

function Leaf({part,slot,page,audit,items,selected,choose,t,frame}:PageProps){
  const el=useRef<HTMLDivElement>(null)
  const [size,setSize]=useState<{w:number;h:number}|null>(null)
  const [warn,setWarn]=useState<unknown>(null)
  const pdf=slot.pdf,exists=pdf&&page>0&&page<=pdf.pages
  const zoom=!!frame
  const looking=items[selected]
  const active=looking?.kind==='qr'?looking.row[part]:null
  const dimensions=audit?.[part].sizes[page-1]
  useLayoutEffect(()=>{
    const host=el.current!
    const ctl=new AbortController()
    let pageCanvas:HTMLCanvasElement|null=null
    setWarn(null);setSize(null)
    host.replaceChildren()
    if(pdf&&exists)pdf.preview(page,zoom,ctl.signal).then(canvas=>{
      if(ctl.signal.aborted){canvas.width=canvas.height=1;return}
      pageCanvas=canvas
      canvas.setAttribute('aria-hidden','true')
      host.replaceChildren(canvas)
      setSize({w:canvas.width,h:canvas.height})
    }).catch(err=>{if(!ctl.signal.aborted)setWarn(err)})
    return ()=>{
      ctl.abort()
      host.replaceChildren()
      if(pageCanvas)pageCanvas.width=pageCanvas.height=1
    }
  },[page,pdf,zoom])
  const label=sideName(part,t)
  const feedback=slot.error?t('请更换这份 PDF','Replace this PDF'):warn?explain(warn,t):!slot.file?
    t('选择'+label+' PDF','Choose the '+label.toLowerCase()+' PDF'):pdf&&!exists?t('此稿无这一页','Page not in this file'):t('正在渲染…','Rendering…')
  const preparing=!warn&&!slot.error&&(slot.pending||exists&&!size)
  const frameStyle=frame&&dimensions?{
    width:(100*dimensions.width/frame.side)+'%',
    height:(100*dimensions.height/frame.side)+'%',
    left:(50-100*frame.x/frame.side)+'%',
    top:(50-100*frame.y/frame.side)+'%'
  }:{}
  return <section class={'leaf '+part} aria-label={label}>
    <div class="leaf-title"><span class="leaf-id">{part==='before'?'A':'B'}</span>
      <strong>{label}</strong>
      <span class="micro">{exists?pageLabel(page,t):'—'}</span>
    </div>
    <div class="leaf-bed">
      {!size&&<div class="waiting">{preparing?<LoaderCircle class="spin"/>:<FileText/>}{feedback}</div>}
      <div class={'leaf-paper'+(frame?' detail-frame':'')+(size?'':' invisible')} style={{'--ratio':size?size.w/size.h:1}}>
        <div class="leaf-layer" style={frameStyle}>
          <div ref={el} class="surface" role="img" aria-label={label+' · '+pageLabel(page,t)}/>
          {audit&&size&&items.map((item,i)=>{
            if(item.kind!=='qr'||frame&&i!==selected)return null
            const spot=item.row[part]
            if(!spot||spot.page!==page)return null
            const b=audit[part].boxes[spot.index]
            const status=changeName(item.row.status,t)
            const title=renderSpot(spot,part,t)+' · '+status
            return <button type="button" key={i} title={title} aria-label={title} aria-pressed={i===selected}
              class={'region '+(item.row.status==='same'?'good':'check')+(i===selected?' selected':'')}
              style={{left:(b.left*100)+'%',top:(b.top*100)+'%',width:(b.width*100)+'%',height:(b.height*100)+'%'}}
              onClick={()=>choose(i)}>{item.row.status!=='same'&&!frame&&<span aria-hidden="true">{String(spot.index+1).padStart(2,'0')}</span>}</button>
          })}
        </div>
        {frame&&!active&&<span class="no-pair" aria-hidden="true"/>}
      </div>
    </div>
    {audit&&<div class="leaf-coords mono" dir="ltr">{active?'#'+(active.index+1)+' · '+coordinate(active):ownLabel(looking,part,t)}</div>}
  </section>
}

function ownLabel(item:Finding|undefined,part:Side,t:T){
  if(item?.kind==='qr'&&!item.row[part])return t('无对应读数','No paired read')
  return '—'
}

export function RevisionViewer({slots,audit,items,selected,page,choose,turn,t,sample}:Actions&{
  slots:Pair<OpenSlot>;audit:Audit|null;items:Finding[];selected:number;page:number;turn:(p:number)=>void;sample:boolean
}){
  const item=items[selected],shown=detailPages(item,page)
  const [magnify,setMagnify]=useState(false)
  const [pageText,setPageText]=useState(String(page))
  const count=Math.max(slots.before.pdf?.pages||0,slots.after.pdf?.pages||0)
  const isSplit=shown.before!==shown.after
  const activePage=shown.before
  const canZoom=!!audit&&item?.kind==='qr'
  const frames=audit&&item?.kind==='qr'&&magnify?focusFrames(audit,item.row):null
  useLayoutEffect(()=>setPageText(String(activePage)),[activePage,count,selected])
  useEffect(()=>{if(!canZoom)setMagnify(false)},[canZoom])
  const commit=()=>{
    const target=Number(pageText)
    if(Number.isInteger(target)&&target>0&&target<=count&&target!==activePage)turn(target)
    else setPageText(String(activePage))
  }
  const caption=frames&&!frames.together?t('两边分别居中，请对照坐标。','Centered separately. Compare the coordinates above.'):
    item?describeFinding(item,t):sample?t('示例 · 同一页上的六款茶标，两个稿件都能读出六个码。','Sample · Six tea labels. Both files have six readable codes.'):
    t('按 PDF 实际页序对照，首张为第 1 页。','The first sheet is PDF page 1, including covers.')
  return <section id="preview" class="viewer revision-view" aria-label={t('两稿对照','Side-by-side proof')}>
    <div class="viewer-top">
      <div class="viewer-title mono">{t('双稿预览','SIDE BY SIDE')}</div>
      <div class="pager">
        <button class="icon" disabled={activePage<=1} aria-label={t('上一页','Previous page')} onClick={()=>turn(activePage-1)}><ChevronLeft/></button>
        <input aria-label={t('PDF 页码','PDF page')} inputMode="numeric" value={count?pageText:'–'} disabled={!count}
          onInput={event=>setPageText(event.currentTarget.value.replace(/\D/g,'').slice(0,3))}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}}
          onFocus={e=>e.currentTarget.select()} onBlur={commit}/>
        <span class="mono">/ {count||'–'}</span>
        <button class="icon" disabled={activePage>=count} aria-label={t('下一页','Next page')} onClick={()=>turn(activePage+1)}><ChevronRight/></button>
      </div>
      <button class="fit" disabled={!canZoom} aria-pressed={!!frames} onClick={()=>setMagnify(!magnify)}>
        {frames?<Maximize2/>:<Focus/>}{frames?t('看整页','Full page'):t('看细节','Detail')}
      </button>
    </div>
    <div class={'revision-stage'+(frames?' crops':'')}>
      {(['before','after'] as const).map(part=><Leaf key={part} part={part} page={shown[part]} slot={slots[part]}
        audit={audit} items={items} selected={selected} choose={choose} t={t} frame={frames?.[part]}/>)}
    </div>
    <div class="caption">{isSplit?t('跨页对照 · ','Across pages · '):''}{caption}</div>
  </section>
}
