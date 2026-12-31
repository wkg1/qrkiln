import {useLayoutEffect,useRef,useState} from 'preact/hooks'
import {ArrowLeft,ArrowRight,Check,ChevronLeft,ChevronRight,CircleAlert,CircleCheck,FileDown,RotateCcw} from 'lucide-preact'
import type {T} from './proofCopy'
import {describeFinding,itemName,pageLabel,coordinate} from './revisionCopy'
import {detailPages} from './revisionReview'
import type {Finding} from './revisionReview'
import type {Revision,Spot} from './revisionTypes'

function scanId(spot:Spot|null,id:'A'|'B'){
  return spot?id+String(spot.index+1).padStart(2,'0'):'—'
}
function plates(item:Finding,t:T){
  const pages=detailPages(item)
  return pages.before===pages.after?pageLabel(pages.before,t):pages.before+' → '+pages.after
}
function pairId(item:Finding,t:T){
  if(item.kind==='sheet')return t('PDF 页面','PDF page')
  if(item.kind==='limit')return item.before&&item.after?'A + B':item.before?'A':'B'
  return scanId(item.row.before,'A')+' → '+scanId(item.row.after,'B')
}
function spotInfo(spot:Spot|null,id:'A'|'B',t:T){
  return <div><strong>{scanId(spot,id)}</strong><span>{spot?pageLabel(spot.page,t):''}</span>
    <span dir="ltr" class="mono">{spot?coordinate(spot):t('无对应读数','No paired read')}</span></div>
}

export function RevisionResults({result:r,items,attention,selected,choose,t,back,correct,exportReport}:{
  result:Revision;items:Finding[];attention:number;selected:number;choose:(index:number)=>void;t:T
  back:()=>void;correct?:()=>void;exportReport:()=>void
}){
  const [all,setAll]=useState(!attention)
  const track=useRef<HTMLDivElement>(null)
  const current=items[selected]
  const empty=!r.beforeCount&&!r.afterCount
  const summary=empty?t('两稿均未读到码','No codes detected'):r.ok?t('已读到的码相符','All reads match'):
    t(attention+' 项待复核',attention+(attention===1?' item to review':' items to review'))
  const showAll=all||selected>=attention
  const rows=showAll?items:items.slice(0,attention)
  useLayoutEffect(()=>{
    if(selected>=attention)setAll(true)
    const parent=track.current,button=parent?.querySelector<HTMLElement>('[aria-current=true]')
    if(!parent||!button)return
    const bounds=parent.getBoundingClientRect(),row=button.getBoundingClientRect()
    if(row.top<bounds.top)parent.scrollTop+=row.top-bounds.top-1
    else if(row.bottom>bounds.bottom)parent.scrollTop+=row.bottom-bounds.bottom+1
  },[selected,showAll,attention])
  const stats=t('签样 '+r.beforeCount+' 个 · 修订稿 '+r.afterCount+' 个 · 相符 '+r.counts.same+' 个',
    r.beforeCount+' approved · '+r.afterCount+' in revision · '+r.counts.same+' matched')
  return <section class="results revision-results">
    <button class="text" onClick={back}><ArrowLeft/>{t('更换文件或设置','Files and settings')}</button>
    <h1 class={r.ok?'pass':'review'} tabIndex={-1} id="result-heading">{r.ok?<CircleCheck/>:<CircleAlert/>}{summary}</h1>
    <p class="stats">{stats}</p>
    {(!r.beforeCount||!r.afterCount)&&<p class="flag">{t('至少有一份 PDF 未读到二维码。请核实稿件，试用精细扫描或人工复查。','No QR codes were read in at least one PDF. Check the files, try Fine scan or inspect manually.')}</p>}
    {!!items.length&&<>
      <div class="filter">
        {attention>0&&attention<items.length?<div class="switch">
          <button aria-pressed={!showAll} onClick={()=>{setAll(false);if(selected>=attention||selected<0)choose(0)}}>{t('待复核','Review')} {attention}</button>
          <button aria-pressed={showAll} onClick={()=>setAll(true)}>{t('全部','All')} {items.length}</button>
        </div>:<span class="micro">{t('签样 A → 修订稿 B','APPROVED A → REVISION B')}</span>}
        <span class="micro">{t('容差','Tolerance')} {r.tolerance} mm</span>
      </div>
      <div class="issues" role="group" ref={track} aria-label={t('逐项对照','Comparison results')}>
        {rows.map((item,i)=>{
          const ok=item.kind==='qr'&&item.row.status==='same'
          return <button key={i} aria-current={i===selected?'true':'false'} onClick={()=>choose(i)}>
            <span class={'issue '+(ok?'pass':'review')}>{ok?<Check/>:<CircleAlert/>}{itemName(item,t)}</span>
            <span class="pair-id mono">{pairId(item,t)}</span>
            <span class="place mono">{plates(item,t)}</span>
          </button>
        })}
      </div>
      <div class="details">
        <div class="line">
          <strong>{current?.kind==='qr'?t('中心距左、上边缘','Center from left and top'):current?itemName(current,t):t('选择标记或列表项','Select a mark or row')}</strong>
          <div class="r-step">
            <button class="icon" aria-label={t('上一项','Previous item')} disabled={selected<=0} onClick={()=>choose(selected-1)}><ChevronLeft/></button>
            <span class="micro">{selected>=0?selected+1:'–'} / {rows.length}</span>
            <button class="icon" aria-label={t('下一项','Next item')} disabled={selected>=rows.length-1} onClick={()=>choose(selected+1)}><ChevronRight/></button>
          </div>
        </div>
        {current?.kind==='qr'&&<div class="r-coords">
          {spotInfo(current.row.before,'A',t)}{spotInfo(current.row.after,'B',t)}
        </div>}
        {current&&<p aria-live="polite">{describeFinding(current,t)}</p>}
        <a class="jump text" href="#preview">{t('查看两份预览','Compare previews')} <ArrowRight/></a>
      </div>
    </>}
    <button class="primary" onClick={exportReport}><FileDown/>{t('导出复核报告','Export review')}</button>
    {correct&&<button class="secondary" onClick={correct}><RotateCcw/>{t('再核对修正版示例','Check the corrected sample')}</button>}
    <p class="tiny">{t('编号按各稿扫描顺序排列。两边都漏读的码无法发现。请确认目标内容并试印实扫。','IDs follow scan order in each PDF. Codes missed in both can go undetected. Verify destinations and scan a test print.')}</p>
  </section>
}
