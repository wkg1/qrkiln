import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks'
import {ChevronLeft,ChevronRight,Files,Maximize2,Minimize2,ScanLine,ArrowUp} from 'lucide-preact'
import {openPdf} from './proofScan'
import type {OpenPdf} from './proofScan'
import type {T} from './proofCopy'
import type {TallyLocation} from './tallyTypes'
import type {BatchAudit,BatchProgress,Job} from './tallyJob'
import {fileId,isStock} from './tallyJob'
import {fineGroup,groupStatus,issueCopy} from './tallyCopy'

export type Picked={id:number;occurrence:number}
export type View={file:number;page:number;pick:Picked|null}
export function viewOf(file=1,page=1):View{return {file,page,pick:null}}
export function groupView(audit:BatchAudit,chosen:Picked,previous:View):View{
  const loc=audit.check.groups[chosen.id-1]?.locations[chosen.occurrence]
  return {pick:chosen,file:loc?.file??previous.file,page:loc?.page??previous.page}
}
export function seePanel(id:string){
  if(matchMedia('(max-width: 850px)').matches){
    requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'start'}))
  }
}

type ViewerProps={
  t:T;job:Job;audit:BatchAudit|null;view:View;setView:(v:View)=>void
  browse:()=>void;select:(pick:Picked)=>void
}
export function TallyStage({t,job,progress,open}:{
  t:T;job:Job;progress:BatchProgress|null;open:()=>void
}){
  return <section class="tk-stage tk-empty">
    {progress?<div role="status">
      <ScanLine class="tk-big"/>
      <h2>{fileId(progress.file)} / {fileId(job.files.length)}</h2>
      <progress aria-label={t('核对进度','Reading progress')} value={progress.file-1+(progress.pages?progress.page/progress.pages:0)} max={job.files.length}/>
      <p>{progress.pages?t('第 '+progress.page+' / '+progress.pages+' 页','Page '+progress.page+' of '+progress.pages):t('正在打开文件…','Opening file…')}</p>
      <p>{t('已读取 '+progress.found+' 枚','Read '+progress.found+' codes so far')}</p>
    </div>:<div>
      <Files class="tk-big"/>
      <h2>{t('在这里检查每张印刷稿','See each sheet here')}</h2>
      <button class="text" onClick={open}>{t('选择一份或多份 PDF','Choose one or more PDFs')}</button>
    </div>}
  </section>
}

function usePage(file:File,page:number,zoom:boolean){
  const [opened,setOpened]=useState<OpenPdf|null>(null)
  const [frame,setFrame]=useState<{page:number;zoom:boolean;canvas:HTMLCanvasElement}|null>(null)
  const [fault,setFault]=useState<unknown>(null)
  useEffect(()=>{
    const ctrl=new AbortController()
    let pdf:OpenPdf|null=null
    setOpened(null)
    setFault(null)
    void openPdf(file,ctrl.signal).then(value=>{
      if(ctrl.signal.aborted){value.close();return}
      pdf=value
      setOpened(value)
    },e=>{if(!ctrl.signal.aborted)setFault(e)})
    return ()=>{ctrl.abort();pdf?.close()}
  },[file])
  useEffect(()=>{
    if(!opened)return
    const ctrl=new AbortController()
    setFault(null)
    void opened.preview(page,zoom,ctrl.signal).then(canvas=>{
      if(!ctrl.signal.aborted)setFrame({page,zoom,canvas})
    },e=>{if(!ctrl.signal.aborted)setFault(e)})
    return ()=>{ctrl.abort()}
  },[opened,page,zoom])
  return {canvas:frame?.page===page&&frame.zoom===zoom?frame.canvas:null,pages:opened?.pages??0,fault}
}

/** Parent mounts a new surface whenever the selected File object changes. */
export function TallyViewer({t,job,audit,view,setView,browse,select}:ViewerProps){
  const file=job.files[view.file-1]
  const [zoom,setZoom]=useState(false)
  const host=useRef<HTMLDivElement>(null),scroller=useRef<HTMLDivElement>(null)
  const {canvas,pages,fault}=usePage(file,view.page,zoom)
  const current=view.pick&&audit?.check.groups[view.pick.id-1]
  const selected=current&&view.pick&&current.locations[view.pick.occurrence]
  const summary=audit?.check.files[view.file-1]
  const marks=useMemo(()=>{
    const scan=audit?.files[view.file-1]?.scan
    if(!audit||!scan)return []
    const found=new Map<number,Picked>()
    for(const group of audit.check.groups){
      group.locations.forEach((loc:TallyLocation,occurrence)=>{
        if(loc.file===view.file&&loc.page===view.page)found.set(loc.hit,{id:group.id,occurrence})
      })
    }
    return Array.from(found.entries()).map(([hit,pick])=>({
      hit,pick,box:scan.hits[hit-1].box,group:audit.check.groups[pick.id-1],
    }))
  },[view.file,view.page,audit])

  useLayoutEffect(()=>{
    const target=host.current
    if(!target||!canvas)return
    target.replaceChildren(canvas)
    return ()=>{target.replaceChildren()}
  },[canvas])
  useLayoutEffect(()=>{
    const s=scroller.current
    if(!s||!canvas)return
    const mark=s.querySelector<HTMLElement>('.tk-mark[aria-pressed=true]')
    if(zoom&&mark){
      const r=mark.getBoundingClientRect(),v=s.getBoundingClientRect()
      s.scrollLeft+=r.left+r.width/2-v.left-v.width/2
      s.scrollTop+=r.top+r.height/2-v.top-v.height/2
    }else{s.scrollTop=0;s.scrollLeft=0}
  },[canvas,zoom,selected])
  function move(delta:number){
    if(!current||!view.pick)return
    select({id:current.id,occurrence:view.pick.occurrence+delta})
  }
  function jump(input:HTMLInputElement){
    const n=Number(input.value)
    if(/^[0-9]{1,3}$/.test(input.value)&&n>=1&&n<=pages){
      input.value=String(n)
      if(n!==view.page)setView(viewOf(view.file,n))
    }else input.value=String(view.page)
  }
  const prevFile=()=>setView(viewOf(view.file-1)),nextFile=()=>setView(viewOf(view.file+1))
  const active=view.pick?.occurrence??0
  return <section class="tk-stage" id="tk-stage" aria-label={t('印刷稿预览','Sheet preview')}>
    <div class="tk-toolbar">
      <div class="tk-filenav">
        <button class="icon" aria-label={t('上一份 PDF','Previous PDF')} onClick={prevFile} disabled={view.file<=1}><ChevronLeft/></button>
        <button class="tk-filename" title={file.name} onClick={browse}>
          <b>{fileId(view.file)}</b><span dir="auto">{file.name}</span>
        </button>
        <button class="icon" aria-label={t('下一份 PDF','Next PDF')} onClick={nextFile} disabled={view.file>=job.files.length}><ChevronRight/></button>
      </div>
      <div class="tk-page-controls">
        <button class="icon" disabled={view.page<=1||!pages} onClick={()=>setView(viewOf(view.file,view.page-1))} aria-label={t('上一页','Previous page')}><ChevronLeft/></button>
        <input key={view.page} aria-label={t('预览页码','Preview page')} inputMode="numeric" maxLength={3}
          placeholder="1" disabled={!pages} defaultValue={String(view.page)} onBlur={e=>jump(e.currentTarget)}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=String(view.page);e.currentTarget.blur()}}}/>
        <span>/ {pages||'–'}</span>
        <button class="icon" disabled={view.page>=pages} onClick={()=>setView(viewOf(view.file,view.page+1))} aria-label={t('下一页','Next page')}><ChevronRight/></button>
        <button class="icon" aria-label={zoom?t('适合页面','Fit page'):t('放大预览','Zoom in')} disabled={!canvas} onClick={()=>setZoom(!zoom)}>{zoom?<Minimize2/>:<Maximize2/>}</button>
      </div>
    </div>
    <div class="tk-mat" ref={scroller}>
      {!canvas||fault?<p class="tk-wait" role="status">{fault?issueCopy(fault,t):t('正在生成预览…','Preparing preview…')}</p>:
      <div class={'tk-sheet'+(zoom?' magnified':'')} style={{'--aspect':String(canvas.width/canvas.height)}}>
        <div ref={host} role="img" aria-label={t('第 '+view.page+' 页','Preview page '+view.page)}/>
        {marks.map(({hit,pick,box,group})=>{
          const focused=hit===selected?.hit
          const label=t('读数 '+hit+' · ','Read '+hit+' · ')+groupStatus(group.status,t)
          return <button class={'tk-mark'+(fineGroup(group)?' good':'')} key={hit}
            aria-pressed={focused} title={label} aria-label={label} onClick={()=>select(pick)}
            style={{left:100*box.left+'%',top:100*box.top+'%',width:100*box.width+'%',height:100*box.height+'%'}}/>
        })}
      </div>}
    </div>
    <div class="tk-caption">
      {current&&view.pick?<div class="tk-locate" aria-live="polite">
        <b class={fineGroup(current)?'tk-safe':'tk-alert'}>{groupStatus(current.status,t)}</b>
        {selected?<span>{fileId(selected.file)} · {t('第 '+selected.page+' 页','p. '+selected.page)} · #{selected.hit}</span>:
        <span>{t('清单第 '+current.row+' 行没有读数','No read for row '+current.row)}</span>}
        {current.locations.length>1&&<div>
          <button class="icon" aria-label={t('上一处','Previous occurrence')} disabled={!active} onClick={()=>move(-1)}><ChevronLeft/></button>
          <span>{active+1} / {current.locations.length}</span>
          <button class="icon" aria-label={t('下一处','Next occurrence')} disabled={active>=current.locations.length-1} onClick={()=>move(1)}><ChevronRight/></button>
        </div>}
      </div>:<span>{summary?.failed?t('未能核对此文件。请打开文件列表。','File check failed. See file list.'):
        summary?.empty.includes(view.page)?t('本页未读到所选码制，请人工检查。','No reads of this type on this page. Inspect it by eye.'):
        summary?.limited.includes(view.page)?t('页面过大，已降低扫描分辨率。','Large page scanned at reduced resolution.'):
        audit?t('点选框线可查看对应数量。','Select an outline to see its count.'):
        isStock(job)?t('两份稿各 50 枚。请对照六个货号的订量。','50 labels per PDF. Check the quantities for all six SKUs.'):
        job.sample?t('票号看似连续。核对条纹里实际写入的编号。','The printed numbers run in order. Check what the bars say.'):
        t('原件保留在你的设备上。','The original stays on this device.')}</span>}
      {audit&&<button class="text tk-mobile" onClick={()=>seePanel('tk-controls')}><ArrowUp/>{t('回到结果','Results')}</button>}
    </div>
  </section>
}
