import {useEffect,useLayoutEffect,useRef,useState} from 'preact/hooks'
import {Box,Scan,RotateCcw,Maximize2,Minimize2,Minus,Plus,Rotate3D,CheckCircle2,CircleAlert,LoaderCircle,Ruler,Grid2x2,ChevronLeft,ChevronRight,ImageOff,ScanLine} from 'lucide-preact'
import {drawModel,home,poseAfterDrag} from './render'
import type {View} from './render'
import {mm,useCopy} from './locale'
import {diagnose} from './plan'
import type {Plan} from './types'
import {IconButton} from './ui'

type Props={plan:Plan|null,error:string,check:boolean|null,count:number,idx:number,move:(i:number)=>void}

export function Preview({plan,error,check,count,idx,move}:Props) {
  const t=useCopy()
  const canvas=useRef<HTMLCanvasElement>(null)
  const [view,setView]=useState<View>({...home})
  const [large,expand]=useState(false)
  const [dragging,drag]=useState(false)
  const down=useRef<{x:number,y:number,id:number,view:View}|null>(null)
  const diagnosis=plan&&diagnose(plan)
  const warn=diagnosis?.small||diagnosis?.smallText||diagnosis?.lowContrast
  const zoom=(v:number)=>setView(s=>({...s,zoom:Math.max(.65,Math.min(2.3,+(s.zoom+v).toFixed(2)))}))
  useLayoutEffect(()=>{
    const el=canvas.current
    if(!el||!plan)return
    const ctx=el.getContext('2d')
    if(!ctx)return
    let frame=0
    const draw=()=>{
      const box=el.getBoundingClientRect()
      const scale=Math.min(Math.max(1.35,window.devicePixelRatio||1),2.25,2400/Math.max(box.width,box.height,1))
      const w=Math.max(1,Math.round(box.width*scale)),h=Math.max(1,Math.round(box.height*scale))
      if(el.width!==w)el.width=w
      if(el.height!==h)el.height=h
      drawModel(ctx,plan,view,dragging)
    }
    const observer=new ResizeObserver(()=>{
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(draw)
    })
    observer.observe(el)
    frame=requestAnimationFrame(draw)
    return ()=>{cancelAnimationFrame(frame);observer.disconnect()}
  },[plan,view,dragging,large])
  useEffect(()=>{
    if(!large)return
    const exit=(e:KeyboardEvent)=>{if(e.key==='Escape')expand(false)}
    window.addEventListener('keydown',exit)
    const old=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{window.removeEventListener('keydown',exit);document.body.style.overflow=old}
  },[large])
  function stop(){
    down.current=null;drag(false)
  }
  return <section aria-label={t('成品预览','Tag preview')} class={'preview'+(large?' expanded':'')}>
    <div class="stage">
      <div class="viewer-bar">
        <div class="switch view-toggle">
          <button aria-pressed={!view.flat} onClick={()=>setView(v=>({...v,flat:false,zoom:1}))}><Box/>{t('立体','3D')}</button>
          <button aria-pressed={view.flat} onClick={()=>setView(v=>({...v,flat:true,zoom:1}))}><Scan/>{t('平面','2D')}</button>
        </div>
        <div class="viewer-right">
          {count>1&&<div class="switch pagination">
            <IconButton label={t('上一件','Previous tag')} action={()=>move((idx+count-1)%count)} small><ChevronLeft/></IconButton>
            <span>{idx+1} / {count}</span>
            <IconButton label={t('下一件','Next tag')} action={()=>move((idx+1)%count)} small><ChevronRight/></IconButton>
          </div>}
          <IconButton label={large?t('退出全屏','Exit expanded view'):t('放大预览','Expand preview')} action={()=>expand(!large)}>{large?<Minimize2/>:<Maximize2/>}</IconButton>
        </div>
      </div>
      {plan?<canvas ref={canvas} class={view.flat?'flat':dragging?'active':''} tabIndex={0}
        role="img" aria-label={(view.flat?t('二维码平面图','Flat QR artwork'):t('标签立体预览，按方向键旋转','3D tag, use arrow keys to rotate'))+(plan.label?' · '+plan.label:'')}
        onPointerDown={e=>{
          if(view.flat||!e.isPrimary||e.button!==0)return
          e.currentTarget.setPointerCapture(e.pointerId)
          down.current={x:e.clientX,y:e.clientY,id:e.pointerId,view}
          drag(true)
        }} onPointerMove={e=>{
          const start=down.current
          if(!start||e.pointerId!==start.id)return
          setView(poseAfterDrag(start.view,[e.clientX-start.x,e.clientY-start.y]))
        }}
        onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
        onKeyDown={e=>{
          const delta:Record<string,[number,number]>={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}
          if(!view.flat&&e.key in delta){e.preventDefault();setView(poseAfterDrag(view,delta[e.key]))}
          if(e.key==='Home')setView({...home,flat:view.flat})
          if(e.key==='+'||e.key==='=')zoom(.15)
          if(e.key==='-')zoom(-.15)
        }} />:
        <div class="empty-view" aria-live="polite"><span><ImageOff/></span><strong>{t('等待有效内容','Waiting for content')}</strong><p>{error}</p></div>}
      {plan&&<div class="viewer-foot">
        <div class="viewer-hint">{view.flat?<><ScanLine/>{t('扫码核对内容','Scan to verify')}</>:<><Rotate3D/>{t('拖动旋转','Drag to rotate')}</>}</div>
        <div class="controls">
          <IconButton label={t('缩小','Zoom out')} action={()=>zoom(-.15)} disabled={view.zoom<=.65} small><Minus/></IconButton>
          <button class="zoom-text" aria-label={t('恢复原始大小','Reset zoom')} onClick={()=>setView(v=>({...v,zoom:1}))}>{Math.round(view.zoom*100)}%</button>
          <IconButton label={t('放大','Zoom in')} action={()=>zoom(.15)} disabled={view.zoom>=2.3} small><Plus/></IconButton>
          <span class="separator"></span>
          <IconButton label={t('重置视角','Reset view')} action={()=>setView({...home,flat:view.flat})} small><RotateCcw/></IconButton>
        </div>
      </div>}
    </div>
    <div class="stats">
      <div class="stat">
        <Ruler/><div><span>{t('成品尺寸','Dimensions')}</span><b>{plan?mm(plan.width)+' × '+mm(plan.height)+' × '+mm(plan.base+plan.relief)+' mm':'—'}</b></div>
      </div>
      <div class={'stat'+(diagnosis?.small?' caution':'')}>
        <Grid2x2/><div><span>{t('码点边长','Module size')}</span><b>{plan?mm(plan.qr.pitch)+' mm':'—'}</b></div>
      </div>
      <div class={'stat check-stat'+(check===true&&!warn?' ok':check===false||warn?' caution':'')} aria-live="polite">
        {check===true&&!warn?<CheckCircle2/>:check===null&&plan?<LoaderCircle class="spinning"/>:!plan?<ScanLine/>:<CircleAlert/>}
        <div><span>{t('扫码预检','Scan check')}</span><b>{!plan?'—':check===null?t('检测中','Checking'):check===false?t('需复核','Verify manually'):warn?t('建议调整','Review size'):t('已读回','Verified')}</b></div>
      </div>
    </div>
  </section>
}
