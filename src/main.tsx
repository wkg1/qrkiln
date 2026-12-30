import {render} from 'preact'
import {useState,useEffect,useMemo,useRef} from 'preact/hooks'
import {QrCode,Layers,BookOpen,Heart,Download,RotateCcw,ShieldCheck,Code2,Globe2,Check,ExternalLink,ChevronDown,Wifi,ScanLine,Printer,FileSpreadsheet,Grid3X3} from 'lucide-preact'
import {Locale,useCopy,explain,repo} from './locale'
import type {Language} from './locale'
import {makePlan,defaults} from './plan'
import {prepareFonts,lettering} from './lettering'
import {readBack} from './check'
import type {Job,Settings,Plan} from './types'
import {Preview} from './preview'
import {Logo,Modal,SupportBox,IconButton} from './ui'
import {BatchInput,SingleInput,singleJob,batchJobs,example,groupExample} from './inputs'
import type {Single,Multiple} from './inputs'
import {StylePick,Finish,Advisory} from './design'
import {PlateDialog} from './plateDialog'
import {SliceDialog} from './sliceDialog'
import {ExportDialog} from './exportDialog'
import {CostDialog} from './costDialog'
import {EstimateDemo} from './estimateDemo'
import {newOrder,changeRun,type Order} from './order'
import {template} from './templates'
import './style.css'
import {JigDialog,JigDemo} from './jigDialog'
import type {Jig} from './jig'

function Guide({demo,jig}:{demo:()=>void,jig:()=>void}){
  const t=useCopy()
  const canVisit=location.hostname==='wkg1.github.io'||(location.pathname.endsWith('/studio.html')&&new URLSearchParams(location.search).get('from')==='workshop')
  return <div class="guide">
    <div class="intro">{t('选好牌型，填入内容。下载前会用独立扫码器检查每件的平面图。','Choose a shape and enter your content. A separate decoder checks each flat design before export.')}</div>
    <button class="text-btn" onClick={demo}><FileSpreadsheet/>{t('试算一份 12 桌样单','Try a sample quote for 12 tags')}</button>
    <button class="text-btn jig-try" onClick={jig}><Grid3X3/>{t('试排 20 件库存牌的九宫格夹具','Try 20 tags on a nine-slot laser jig')}</button>
    {canVisit&&<a class="text-btn" href={t('./workshop/zh.html','./workshop/index.html')} target="_blank" rel="noopener noreferrer"><Layers/>{t('打开桌牌、库存标签和 Wi-Fi 样品册','Browse table, inventory and Wi-Fi templates')}<ExternalLink/></a>}
    <section><h3><ScanLine/>{t('先核对扫码结果','Scan before production')}</h3>
      <p>{t('切换到平面图，用手机核对实际内容。保留二维码四周的留白，使用浅色底和深色图案。预检只验证图案能否还原内容，不会访问链接。','Switch to 2D and scan with your phone. Keep the clear border, a light base and a dark pattern. The check compares the encoded data locally. It never opens the link.')}</p></section>
    <section><h3><Printer/>{t('先试打一件','Print one sample first')}</h3>
      <p>{t('单喷头选单体 STL，在底板完成后换色。导出 3MF 时，PrusaSlicer 用户请选择对应选项。检查两部分的材料和位置，确保凸起在底板上。建议让每个码点至少有两道喷嘴宽，检查切片预览中的细小笔画。','For a single extruder, use STL and change filament above the base. For two-material prints, select Standard 3MF or PrusaSlicer. Check both assignments and make sure the relief stays above its base. Aim for two nozzle widths per module and inspect fine text in the slicer.')}</p>
      <p>{t('激光用 SVG 的黑色区域用于雕刻，红线用于切割。纸样选 PDF，关闭自动缩放，核对底部 20 mm 标尺。','In Cut SVG, engrave black and cut red. For a paper proof, print the PDF at 100% and measure its 20 mm scale.')}</p></section>
    <section><h3><FileSpreadsheet/>{t('从一件做到一百件','From one to a hundred')}</h3>
      <p>{t('导入 UTF-8 CSV、粘贴表格或按 {n} 连续编号。每行一件，可使用「链接,标签」表头。批量 3MF 和激光 SVG 自动分版，附带位置表。PNG、彩色 SVG 和 STL 以原始行序编号。','Import UTF-8 CSV, paste columns, or use {n} for a sequence. Use one tag per row with the header url,label. Batch 3MF and Cut SVG include a plate map. PNG, color SVG and STL files use row numbers.')}</p></section>
    <section><h3><Grid3X3/>{t('固定激光夹具','Fixed laser jig')}</h3>
      <p>{t('预切好的成品可选「导出 → 激光夹具」。设置首槽中心、中心距和行列数，必要时跳过首版的空位。件号不含表头或空行。下载前逐槽核对，得到只含黑色雕刻图案的 SVG、夹具参数及核对单。导入后须复核实际位置。','For pre-cut blanks choose Export → Laser jig. Set the first center, pitch and grid size. Skip slots on the first load if needed. Item numbers ignore headers and blank lines. Each slot is checked before download. Use the black-only SVGs and verify placement after import with the checklist.')}</p>
    </section>
    <section><h3><ScanLine/>{t('切片后再回读','Check the sliced paths')}</h3>
      <p>{t('在 PrusaSlicer 中保持原位，导出文本 G-code。回到本页，选「切片回读」，核对平台、版号和摆放方式。若只有叠加图可读，可以尝试 0° 填充角度。切片中应保留多层深色凸起。','Keep the original layout in PrusaSlicer and export text G-code. Choose G-code here and match the bed, plate and position. If only the combined layers read back, try a fill angle of 0°. Leave several layers for the dark relief.')}</p></section>
    <section><h3><FileSpreadsheet/>{t('核算成本并报价','Estimate and quote')}</h3>
      <p>{t('从「导出文件 → 报价与校样」手填整批用量，或在切片回读中逐版计入合格数据。核对材料、密度和费率后，手动确认单价与运费。校样单不含店内成本。更新设计、重置或刷新页面会清除当前报价，可单独另存费率表。','Enter totals under Export → Quote & proof, or check and accept every plate under G-code. Verify materials and rates before applying a price. The customer PDF omits job costs. Changing the design, resetting or refreshing clears the quote. Save a local rate card to reuse prices.')}</p></section>
    <section><h3><Wifi/>{t('隐私和使用许可','Privacy and permission')}</h3>
      <p>{t('输入和文件只在本机处理。二维码直接保存你填的内容，任何拿到二维码的人都能读出。请仅分享有权公开的内容。你可以销售用自己内容制作的成品。','Inputs and files are processed on this device. Anyone with a code can read its contents. Only share data you are entitled to share. You may sell pieces you make with your own content.')}</p>
      <a href={repo} class="text-btn" target="_blank" rel="noopener noreferrer"><Code2/>{t('源代码与离线版','Source & offline edition')}<ExternalLink/></a>
    </section>
  </div>
}

type Panel='guide'|'support'|'export'|'proof'|'cost'|'example'|'jig'|'jigDemo'|'plates'|'slice'|'reset'|null
const singleStart=()=>({...example})
const batchStart=()=>({...groupExample})
const settingsStart=()=>({...defaults})
function Studio({lang,toggle}:{lang:Language,toggle:()=>void}){
  const t=useCopy()
  const [preset]=useState(()=>new URLSearchParams(location.search).get('template'))
  const [start]=useState(()=>template(preset==='estimate'?'tables':preset==='jig'?'inventory':preset))
  const [many,batch]=useState(start.many)
  const [single,one]=useState<Single>(start.single)
  const [multi,multiple]=useState<Multiple>(start.multi)
  const [settings,set]=useState<Settings>(start.settings)
  const [position,select]=useState(0),[dialog,show]=useState<Panel>(preset==='estimate'?'example':preset==='jig'?'jig':null)
  const fixture=useRef<{jobs:Job[],jig:Jig}|null>(null)
  const [scan,verify]=useState<{plan:Plan,ok:boolean}|null>(null)
  const [plate,setBed]=useState(220)
  const [ticket,saveTicket]=useState<{jobs:Job[],settings:Settings,value:Order}|null>(null)
  const [sheet,chooseSheet]=useState(0)
  function openSlice(page=0){chooseSheet(page);show('slice')}
  const fields=useRef<HTMLDivElement>(null)
  const dataset=useMemo(()=>{
    try{return {jobs:many?batchJobs(multi):[singleJob(single)],error:null}}
    catch(e){return {jobs:[] as Job[],error:e}}
  },[single,multi,many])
  const jobs=dataset.jobs
  const valid=ticket&&ticket.jobs===jobs&&ticket.settings===settings
  const order=valid?ticket.value:newOrder(lang==='zh'?'CNY':'USD')
  function update(value:Order){saveTicket({jobs,settings,value})}
  useEffect(()=>{if(!valid&&ticket)saveTicket(null)},[ticket,valid])
  function setPlate(bed:number){
    if(bed!==plate&&order.run)update(changeRun(order,null))
    setBed(bed)
  }
  const index=Math.max(0,Math.min(position,jobs.length-1))
  const current=useMemo(()=>{
    if(!jobs.length)return {plan:null,error:dataset.error}
    try{return {plan:makePlan(jobs[index],settings,lettering),error:null}}
    catch(e){return {plan:null,error:e}}
  },[dataset,index,settings])
  const p=current.plan
  const msg=current.error?explain(current.error,t):''
  const checked=scan&&scan.plan===p?scan.ok:null
  useEffect(()=>{
    if(!p)return
    const timer=setTimeout(()=>{
      try{verify({plan:p,ok:readBack(p,jobs[index].payload)})}
      catch{verify({plan:p,ok:false})}
    },145)
    return ()=>clearTimeout(timer)
  },[p,index,jobs])
  useEffect(()=>{
    document.documentElement.lang=lang==='zh'?'zh-CN':'en'
    document.title=t('QRKiln 码窑 · 批量制作二维码牌，导出 3MF、STL、SVG 与 PDF','QRKiln • Batch QR tag maker for 3MF, STL, SVG and PDF')
  },[lang])
  function patch(diff:Partial<Settings>){set(v=>({...v,...diff}))}
  function reset(){
    fixture.current=null
    set(settingsStart())
    if(many)multiple(batchStart());else one(singleStart())
    select(0);show(null)
    fields.current?.scrollTo(0,0)
  }
  function mode(isBatch:boolean){
    if(many===isBatch)return
    batch(isBatch);select(0)
    fields.current?.scrollTo(0,0)
  }
  const close=()=>show(null)
  return <>
    <header class="topbar">
      <div class="frame top-inner">
        <div class="brand"><Logo/><h1>QRKiln</h1></div>
        <nav aria-label={t('制作方式','Studio mode')} class="mode-nav">
          <button aria-pressed={!many} onClick={()=>mode(false)}><QrCode/>{t('单件制作','Single tag')}</button>
          <button aria-pressed={many} onClick={()=>mode(true)}><Layers/>{t('批量制作','Batch')}</button>
          <button class="check-link" aria-haspopup="dialog" disabled={!p} onClick={()=>openSlice()}><ScanLine/>{t('切片回读','G-code')}</button>
        </nav>
        <div class="top-tools">
          <button class="help" aria-label={t('使用指南','Guide')} onClick={()=>show('guide')}><BookOpen/><span>{t('使用指南','Guide')}</span></button>
          <button class="language" onClick={toggle} aria-label={lang==='zh'?'English':'简体中文'}><Globe2/>{lang==='zh'?'EN':'中文'}</button>
          <button class="support" onClick={()=>show('support')} aria-label={t('支持项目','Support project')}><Heart/><span>{t('支持项目','Support')}</span></button>
        </div>
      </div>
    </header>
    <main class="frame work">
      <Preview plan={p} error={msg} check={checked} count={jobs.length} idx={index} move={select}/>
      <section class="design">
        <div class="fields" ref={fields}>
          <div class="row design-title">
            <h2>{many?t('批量设计','Batch builder'):t('设计二维码牌','Design your tag')}</h2>
            <IconButton label={t('恢复示例','Reset to example')} action={()=>show('reset')} small><RotateCcw/></IconButton>
          </div>
          <StylePick value={settings} patch={patch}/>
          {many?<BatchInput value={multi} patch={changes=>{select(0);multiple(v=>({...v,...changes}))}} count={jobs.length}/>:
            <SingleInput value={single} patch={changes=>one(v=>({...v,...changes}))}/>}
          {msg&&<p class="error" role="alert">{msg}</p>}
          <Finish value={settings} patch={patch}/>
          {p&&<Advisory plan={p} verified={checked} fix={width=>patch({width})}/>}
        </div>
        <footer class="export-bar">
          <div class="export-line">
          {many&&jobs.length>1&&<button class="secondary-action" disabled={!p} onClick={()=>show('plates')}><Layers/>{t('整版预览','Plates')}</button>}
          <button class="primary export" onClick={()=>show('export')} disabled={!p}>
            <Download size={20}/><span>{many?t('批量导出','Export batch')+' · '+jobs.length:t('导出文件','Export files')}</span>
          </button>
          </div>
          <div class="local"><ShieldCheck/>{t('本机生成，内容不上传','Made locally. Your data stays here.')}</div>
        </footer>
      </section>
    </main>
    {dialog==='slice'&&p&&<SliceDialog plate={plate} settings={settings} jobs={jobs} start={sheet} close={close}
      run={order.run} record={(run,complete)=>{
        setBed(run.bed);update(changeRun(order,run,complete))
        if(complete)show('cost')
      }}/>}
    {dialog==='plates'&&p&&<PlateDialog inspect={openSlice} plate={plate} setPlate={setPlate} settings={settings} jobs={jobs} close={close} select={select} resize={width=>patch({width})} send={()=>show('export')}/>}
    {dialog==='example'&&<EstimateDemo lang={lang} close={close}/>}
    {dialog==='jig'&&p&&<JigDialog jobs={jobs} settings={settings} close={close} support={()=>show('support')}
      saved={fixture.current?(fixture.current.jobs===jobs?fixture.current.jig:{...fixture.current.jig,skip:0}):undefined}
      remember={jig=>{fixture.current={jobs,jig}}}/>}
    {dialog==='jigDemo'&&<JigDemo close={close} support={()=>show('support')}/>}
    {dialog==='cost'&&p&&<CostDialog count={jobs.length} order={order} apply={v=>{update(v);show('proof')}} close={()=>show('proof')}/>}
    {(dialog==='export'||dialog==='proof')&&p&&<ExportDialog jig={()=>show('jig')} proof={dialog==='proof'} calculate={()=>show('cost')} order={order} update={update} inspect={openSlice} plan={p} index={index} plate={plate} setPlate={setPlate} jobs={jobs} settings={settings} close={close} support={()=>show('support')}/>}
    {dialog==='guide'&&<Modal title={t('使用指南','Maker guide')} size="wide" close={close}><Guide jig={()=>show('jigDemo')} demo={()=>show('example')}/></Modal>}
    {dialog==='support'&&<Modal title={t('支持 QRKiln','Support QRKiln')} close={close}><SupportBox/></Modal>}
    {dialog==='reset'&&<Modal title={t('恢复示例','Restore example')} close={close}><p class="format-tip">{t('当前模式的内容和设计参数会替换成示例。','This replaces the current mode’s content and design settings with the example.')}</p>
      <div class="reset-actions"><button class="text-btn" onClick={close}>{t('取消','Cancel')}</button>
      <button class="primary" onClick={reset}><Check/>{t('恢复示例','Restore')}</button></div></Modal>}
  </>
}

function App(){
  const [lang,change]=useState<Language>(()=>{
    const preset=new URLSearchParams(location.search).get('lang')
    return preset==='en'||preset==='zh'?preset:navigator.language.toLowerCase().startsWith('zh')?'zh':'en'
  })
  return <Locale.Provider value={lang}><Studio lang={lang} toggle={()=>change(lang==='zh'?'en':'zh')}/></Locale.Provider>
}
prepareFonts().finally(()=>render(<App/>,document.getElementById('app')!))
