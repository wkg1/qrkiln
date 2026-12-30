import {useEffect,useMemo,useState} from 'preact/hooks'
import {ChevronLeft, ChevronRight, ScanLine, Sparkles, TriangleAlert} from 'lucide-preact'
import type {Job,Settings} from './types'
import {makePlan} from './plan'
import {dimensionsFor,onBed,saveRun,beds} from './plates'
import {lettering} from './lettering'
import {explain,useCopy} from './locale'
import {IconButton,Modal} from './ui'
import {pathData} from './art'

export type PlateProps={plate:number,setPlate:(p:number)=>void}
interface Props extends PlateProps {
  settings:Settings, jobs:Job[], close:()=>void, select:(i:number)=>void, resize:(width:number)=>void, send:()=>void, inspect:(page:number)=>void
}

export function PlateDialog({plate,setPlate,settings,jobs,select,resize,close,send,inspect}:Props){
  const t=useCopy()
  const [page,turn]=useState(0)
  const [idea,suggest]=useState<ReturnType<typeof saveRun>>(null)
  const sheet=useMemo(()=>{
    try{
      const all=onBed(dimensionsFor(jobs,settings),plate)
      const i=Math.min(page,all.length-1)
      const items=all[i].map(({index,x,y})=>{
        const p=makePlan(jobs[index],settings,lettering)
        return {index,x,y:plate-y-p.height,body:pathData(p.body),marks:pathData(p.marks),w:p.width,h:p.height}
      })
      return {n:all.length,items,i}
    }catch(error){return {n:0,i:0,items:[],error}}
  },[plate,settings,jobs,page])
  useEffect(()=>{
    suggest(null)
    if(sheet.n<=1)return
    const timer=setTimeout(()=>{
      try {suggest(saveRun(jobs,settings,plate,sheet.n,lettering))}
      catch {suggest(null)}
    },75)
    return ()=>clearTimeout(timer)
  },[settings,plate,jobs,sheet.n])
  return <Modal title={t('整版预览','Build plates')} close={close} size="wide">
    <div class="row plate-switch"><span>{t('平台边长','Bed size')}</span>
      <div class="switch">{beds.map(v=><button key={v} aria-pressed={plate===v} onClick={()=>{setPlate(v);turn(0)}}>{v}</button>)}</div><span>mm</span>
    </div>
    {sheet.error?<p class="advisory"><TriangleAlert/><span>{explain(sheet.error,t)}</span></p>:<>
      <div class="bed-container">
        <div class="build-plate">
          {sheet.items.map(({x,y,w,h,body,marks,index})=>
            <button key={index} class="on-bed" title={(index+1)+' · '+jobs[index].label} aria-label={t('查看第 '+(index+1)+' 件','View tag '+(index+1))}
              style={{left:x*100/plate+'%',top:y*100/plate+'%',width:w*100/plate+'%',height:h*100/plate+'%'}}
              onClick={()=>{select(index);close()}}>
              <svg width="100%" height="100%" viewBox={'0 0 '+w+' '+h} fillRule="evenodd" aria-hidden="true">
                <path fill={settings.paper} d={body}/><path fill={settings.ink} d={marks}/>
              </svg>
            </button>)}
        </div>
      </div>
      <div class="row plate-caption">
        <IconButton label={t('上一版','Previous plate')} action={()=>turn(sheet.i-1)} disabled={sheet.i===0} small><ChevronLeft/></IconButton>
        <span>{t('第 '+(sheet.i+1)+' / '+sheet.n+' 版','Plate '+(sheet.i+1)+' / '+sheet.n)} · {sheet.items.length} {t('件','tags')} · {settings.width} mm</span>
        <IconButton label={t('下一版','Next plate')} action={()=>turn(sheet.i+1)} disabled={sheet.i+1===sheet.n} small><ChevronRight/></IconButton>
      </div>
      {idea?<div class="savings">
        <Sparkles/><span>{t('宽度调整至 '+idea.width+' mm，可少用 '+idea.saved+' 版。','Use '+idea.width+' mm width to save '+idea.saved+' plate'+(idea.saved===1?'':'s')+'.')}</span>
        <button onClick={()=>{resize(idea.width);turn(0);suggest(null)}}>{t('应用','Apply')}</button>
      </div>:<p class="note"><ScanLine/><span>{t('点选任意一件查看详情。3MF 和激光 SVG 采用此排版，间距 3 mm，边距至少 4 mm。','Pick a tag to inspect it. 3MF and Cut SVG use this layout with 3 mm gaps and at least 4 mm at the edges.')}</span></p>}
      <div class="plate-actions"><button class="secondary-action" onClick={()=>inspect(sheet.i)}><ScanLine/>{t('切片回读','Check G-code')}</button><button class="primary" onClick={send}>{t('导出这批文件','Export batch')}</button></div>
    </>}
  </Modal>
}
