import {useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks'
import {CircleCheckBig,ChevronLeft,ChevronRight,FileUp,Download,ShieldCheck,TriangleAlert,LoaderCircle,Layers,SearchCheck,Calculator} from 'lucide-preact'
import {useCopy,explain,mm} from './locale'
import type {Job,Settings} from './types'
import {IconButton,Modal} from './ui'
import {beds} from './plates'
import {saveFile} from './output'
import {inspectSlice,type SliceRow} from './sliceScan'
import {assess,expectedSheets,offsetSheet,sliceCsv,type Inspection} from './sliceReport'

import {readUsage,type Usage} from './usage'
import {forPricing,putPlate,sameRun,totalRun,duration,type Run} from './costSource'

type Props={
  run:Run|null, record:(run:Run,complete:boolean)=>void,
  settings:Settings, jobs:Job[], close:()=>void, plate:number, start:number
}
const tools=(ids:number[])=>ids.length?ids.map(n=>'T'+n).join(' / '):'—'
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,0))
function Tile({row}:{row:SliceRow}){
  const t=useCopy(),preview=useRef<HTMLSpanElement>(null)
  useLayoutEffect(()=>{
    const canvas=row.preview
    canvas.setAttribute('aria-hidden','true')
    preview.current?.replaceChildren(canvas)
    return ()=>canvas.remove()
  },[row.preview])
  const labels={
    ok:t('两次匹配','Both match'),fragile:t('仅一次匹配','One match'),
    missing:t('未发现凸起','No relief'),unreadable:t('未能回读','Unreadable'),wrong:t('内容不符','Wrong code')
  }
  const result=(ok:boolean)=>ok?t('匹配','match'):t('未匹配','no match')
  return <div class={'scan-tile '+row.match}>
    <div class="row"><b>#{String(row.index+1).padStart(2,'0')}</b><span>{tools(row.tools)}</span></div>
    <span class="scan-art" ref={preview}/>
    <strong>{labels[row.match]}</strong>
    <div class="scan-matches" aria-label={t('顶层','Top')+' '+result(row.top)+' · '+t('叠加','Stack')+' '+result(row.stack)}>
      <span>{t('顶层','Top')} {row.top?'✓':'×'}</span><span>{t('叠加','Stack')} {row.stack?'✓':'×'}</span>
    </div>
  </div>
}

type ReportProps={
  data:Inspection,settings:Settings,page:number,restart:()=>void,usage:Usage,next:number,accept:(()=>void)|null
}
function Report({data,settings,page,restart,usage,next,accept}:ReportProps){
  const t=useCopy()
  const {review,issues,matched,z,expected,checkTools,heightRisk}=assess(data,settings)
  const [filter,narrow]=useState(false)
  const rows=filter?data.rows.filter(r=>r.match!=='ok'):data.rows
  const missing=data.rows.some(r=>r.match==='missing')
  const wrong=data.rows.some(r=>r.match==='wrong')
  function download(){
    saveFile({name:'qrkiln-check-'+String(page+1).padStart(3,'0')+'.csv',data:sliceCsv(data,settings,page),mime:'text/csv;charset=utf-8'})
  }
  return <div class="inspection-report">
    <div class={'scan-banner '+(review?'review':'')} role="status">
      {review?<TriangleAlert/>:<CircleCheckBig/>}
      <div>
        <h3>{matched} / {data.rows.length} {t('件同时匹配两种投影','match both projections')}</h3>
        <p>{t('第 '+(page+1)+' 版','Plate '+(page+1))} · {review?t('请复核切片','Review slice'):t('仍需试打','Test print needed')}</p>
      </div>
    </div>
    <div class="scan-facts">
      <span>{t('浮雕层数','Relief layers')}<b>{data.layers.length}</b></span>
      <span>{t('浮雕最高点','Relief top')}<b>{z?mm(z)+' mm':'—'}</b></span>
      <span>{t('底板 → 浮雕','Base → relief')}<b>{tools(data.baseTools)} → {tools(data.tools)}</b></span>
    </div>
    {review&&<div class="scan-notes">
      {wrong&&<p>{t('发现其他内容。请比对原始表格、版号与摆放顺序。','Different content decoded. Check the list, plate number and placement.')}</p>}
      {missing&&<p>{t('部分位置没有检测到浮雕。检查版号、是否居中或重排，以及凸起是否被层高忽略。','Missing relief. Check the plate, centering, arrangement and layer height.')}</p>}
      {heightRisk&&<p>{t('预期顶面 '+mm(expected)+' mm。请核对最后一层。','Expected top at '+mm(expected)+' mm. Inspect the last layer.')}</p>}
      {!!data.above.length&&<p>{t('有 '+data.above.length+' 件上方仍有打印路径，最高 '+mm(data.highestExtra)+' mm，可能遮挡图案。','Paths above '+data.above.length+' tag(s) reach '+mm(data.highestExtra)+' mm and may obscure the QR.')}</p>}
      {!!data.noBase.length&&<p>{t('未检测到底板路径的件数为 '+data.noBase.length+'，请检查摆放和切片。','No base paths found under '+data.noBase.length+' tag(s). Check the layout and slice.')}</p>}
      {checkTools&&<p>{t('无法确认分色。请在切片预览中检查耗材槽位或手动换色层。','Color separation is uncertain. Check the filament slots or manual change layer in your slicer.')}</p>}
      {!!issues&&!wrong&&!missing&&<p>{t('可试用 0° 填充角度，或加大牌面后重新切片。','Try a 0° fill angle or a wider tag, then slice again.')}</p>}
      {data.estimatedWidth&&<p>{t('部分线宽由喷嘴直径估算。','Some line widths were estimated from the nozzle diameter.')}</p>}
    </div>}
    {usage.source&&<div class="slice-usage">
      <div class="row"><b>{t('本版用量预估','This plate · estimate')}</b><span>PrusaSlicer</span></div>
      <div class="row"><span>{usage.seconds?duration(usage.seconds):'—'}</span>
        <span>{[usage.grams?usage.grams+' g':'',usage.volumeCm3?usage.volumeCm3+' cm³':''].filter(Boolean).join(' · ')||'—'}</span>
      </div>
      {usage.needsDensity&&<small>{t('切片未给出可靠总重。按材料槽补充密度，或手动填写克重。','Weight unavailable. Supply densities per slot or enter grams manually.')}</small>}
      {accept?<button class="text-btn" onClick={accept}><Calculator/>{next<0?t('用已核对的切片估价','Estimate with checked slices'):t('计入本版，继续检查第 '+(next+1)+' 版','Include and check plate '+(next+1))}</button>:
       <small>{review?t('这版仍需复核，不会带入估价。','Resolve slice warnings before using these quantities.'):t('用量或时长不全，请在「报价与校样」里手填。','Incomplete estimates. Enter them manually under Quote & proof.')}</small>}
    </div>}
    <div class="row scan-actions"><button class="text-btn" onClick={restart}><FileUp/>{t('重选文件','New check')}</button>
      <button class="text-btn" onClick={download}><Download/>{t('保存报告 CSV','Report CSV')}</button></div>
    <p class="note">{t('下方显示每件浮雕顶层的路径。分别回读顶层和全部凸起叠加图。CSV 仅记行号与检测结果。','Each tile shows the top surface. Scans compare the top layer and all relief layers combined. The CSV contains row numbers and diagnostics only.')}</p>
    {issues>0&&issues<data.rows.length&&<div class="checks-row"><label><input type="checkbox" checked={filter} onChange={e=>narrow(e.currentTarget.checked)}/>{t('只看未完全匹配的 '+issues+' 件','Show '+issues+' flagged tags only')}</label></div>}
    <div class="scan-tiles">{rows.map(row=><Tile key={row.index} row={row}/>)}</div>
    <p class="note">{t('模拟按深色浮雕、浅色底板绘制。无法判定实际耗材颜色、实物扫码率或机器运行安全。','Simulation assumes dark relief on a light base. It cannot validate filament colors, physical readability or machine safety.')}</p>
  </div>
}

export function SliceDialog({settings,jobs,plate,start,close,run,record}:Props){
  const t=useCopy()
  const [bed,resize]=useState(plate),[current,turn]=useState(start)
  const [centered,center]=useState(jobs.length===1)
  const [working,progress]=useState<number|null>(null)
  const [err,fail]=useState(''),[result,done]=useState<{data:Inspection,usage:Usage}|null>(null)
  const file=useRef<HTMLInputElement>(null),cancel=useRef(false)
  const batch=useMemo(()=>{
    try{return {sheets:expectedSheets(jobs,settings,bed)}}
    catch(e){return {sheets:[],error:explain(e,t)}}
  },[jobs,settings,bed])
  const pages=batch.sheets.length
  const page=Math.max(0,Math.min(current,pages-1)),sheet=batch.sheets[page]
  const busy=working!==null
  const sizes=batch.sheets.map(p=>p.length)
  const included=sameRun(run,bed,sizes)?run:null
  const use=result&&sheet?forPricing(result.data,result.usage,settings,sheet.map(s=>s.index)):null
  const staged=use?putPlate(included,bed,sizes,page,use):null
  const next=staged?sizes.findIndex((_,i)=>!staged.plates[i]):-1
  function resetCheck(){done(null);fail('')}
  function accept(){
    if(!staged)return
    record(staged,!!totalRun(staged,jobs.length))
    if(next>=0){resetCheck();turn(next)}
  }
  async function inspect(f?:File){
    if(!f||!sheet||busy)return
    cancel.current=false
    fail('');progress(0)
    if(included?.plates[page])record(putPlate(included,bed,sizes,page,null),false)
    try{
      if(f.size>64*1024*1024)throw new RangeError('limit')
      if(!f.size)throw new RangeError('empty')
      if(/\.bgcode$/i.test(f.name))throw new RangeError('binary')
      if(!/\.(?:gcode|gco|g|txt)$/i.test(f.name))throw new RangeError('unsupported')
      await tick()
      const text=await f.text()
      if(cancel.current)return
      const targets=offsetSheet(sheet,bed,centered)
      const result=await inspectSlice(text,targets,settings,(n,total)=>{
        if(cancel.current)throw Error('cancelled')
        progress(n/total)
      })
      if(!cancel.current)done({data:result,usage:readUsage(text)})
    }catch(e){
      if(!cancel.current){
        const reason=e instanceof RangeError?e.message:''
        fail(reason==='limit'?t('超出本机检查上限，请选较小的打印版。','Check a smaller plate. This file exceeds the local limits.'):
          reason==='binary'?t('请在 PrusaSlicer 中用「文件」下的转换功能，将二进制文件转为 ASCII G-code，然后重试。','In PrusaSlicer, use File → Convert to convert binary G-code to ASCII, then try again.'):
          reason==='empty'?t('没有可分析的挤出路径。','No model extrusions found.'):
          reason==='unsupported'?t('暂不支持这种指令或文件格式。请从 PrusaSlicer 导出文本 G-code，关闭圆弧拟合。','Unsupported commands or format. Export plain G-code from PrusaSlicer with arc fitting off.'):
          t('无法读取切片，请检查文件和设计参数。','Could not read this slice. Check the file and design settings.'))
      }
    }finally{progress(null)}
  }

  return <Modal title={t('切片回读','Check G-code')} size="wide" close={close} locked={busy}>
    {result?<Report data={result.data} settings={settings} page={page} restart={resetCheck} usage={result.usage} next={next}
      accept={staged&&(next>=0||totalRun(staged,jobs.length))?accept:null}/>:
      <div class="slice-entry">
        <p class="scan-intro">{t('将切片后的喷头路径还原成图案，逐件比对当前设计。请保持原来的摆放和方向。','Reconstruct the nozzle paths and compare each QR code with this design. Keep the original arrangement and orientation.')}</p>
        <div class="row plate-switch"><span>{t('平台边长','Bed size')}</span><div class="switch">{beds.map(n=><button key={n} disabled={busy} aria-pressed={bed===n} onClick={()=>{resize(n);turn(0);fail('')}}>{n}</button>)}</div><span>mm</span></div>
        {batch.error?<p class="error">{batch.error}</p>:sheet&&<>
          <div class="row scan-sheet">
            <IconButton label={t('上一版','Previous plate')} action={()=>turn(page-1)} disabled={page===0||busy} small><ChevronLeft/></IconButton>
            <div><b><Layers/>{t('第 '+(page+1)+' / '+pages+' 版','Plate '+(page+1)+' / '+pages)}</b>
              <small>{sheet.length}{t(' 件',sheet.length===1?' tag':' tags')} · {settings.width} mm · {t('顶面','Top')} {mm(settings.base+settings.relief)} mm</small></div>
            <IconButton label={t('下一版','Next plate')} action={()=>turn(page+1)} disabled={page>=pages-1||busy} small><ChevronRight/></IconButton>
          </div>
          {included&&Object.keys(included.plates).length>0&&<small class="included-plates">{t('已计入估价的版号 ','Included plates ')+Object.keys(included.plates).map(n=>String(Number(n)+1)).join(', ')}
            {included.plates[page]&&t(' · 重新检查将清除本版用量和关联单价。',' · A recheck clears this estimate and linked price.')}</small>}
          {run&&!included&&Object.keys(run.plates).length>0&&<small>{t('计入新尺寸的平台将替换原平台的估价。','Accepting a new bed size replaces the old estimates.')}</small>}
          <div class="switch"><button disabled={busy} aria-pressed={!centered} onClick={()=>center(false)}>{t('保留原位','As exported')}</button><button disabled={busy} aria-pressed={centered} onClick={()=>center(true)}>{t('整版居中','Centered')}</button></div>
          <small>{centered?t('按整组外框居中计算，适用于整组平移。','Assume the entire group was centered on the bed.'):t('按原始 3MF 坐标检查，单件的左下角为原点。','Use original 3MF positions. A single tag starts at the origin.')}</small>
          {busy?<div class="progress scan-progress" role="status">
            <div class="row"><LoaderCircle class="spinning"/><span>{working?t('逐件回读','Checking tags')+' · '+Math.round(working*100)+'%':t('正在读取路径','Reading paths')}</span>
            <button class="text-btn" onClick={()=>{cancel.current=true}}>{t('取消','Cancel')}</button></div>
            <progress value={working||undefined} max={1}/>
          </div>:<div>
            <input hidden ref={file} type="file" accept=".gcode,.gco,.g,.txt,.bgcode" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';inspect(f)}}/>
            <button class="scan-drop" onClick={()=>file.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();inspect(e.dataTransfer?.files[0])}}>
              <SearchCheck/><b>{t('选择或拖入 G-code','Choose or drop G-code')}</b>
              <span>{t('PrusaSlicer 文本文件，最多 64 MiB','PrusaSlicer text files up to 64 MiB')}</span>
            </button>
          </div>}
          {err&&<p role="alert" class="error">{err}</p>}
          <p class="note"><ShieldCheck/><span>{t('文件仅在本机分析，不上传、不发送给打印机。支持毫米制直线路径。暂不支持二进制、重排或旋转。','Read locally, with no upload or printer connection. Use linear paths in millimeters. Binary files, rearranged tags and rotations are unsupported.')}</span></p>
        </>}
      </div>}
  </Modal>
}
