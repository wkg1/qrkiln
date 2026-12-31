import {useEffect,useMemo,useRef,useState} from 'preact/hooks'
import {ArrowRight,FolderOpen,Files,LockKeyhole,RotateCcw,ScanLine,SquarePen,Upload,X} from 'lucide-preact'
import {FileSlot,ModeSwitch,Panel,ProofFooter,ProofHeader,isLocal} from './proofShared'
import type {ProofProps} from './proofShared'
import type {T} from './proofCopy'
import {TALLY_FORMATS,TallyFailure} from './tallyTypes'
import type {TallyFormat,TallyMode,TallyQuality} from './tallyTypes'
import {appendPdfs,BatchIssue,checkBatch,emptyJob,fileId,formatName,isStock,localOrder,sampleBatch} from './tallyJob'
import type {BatchAudit,BatchProgress,Job} from './tallyJob'
import {parseTallyList} from './tallyCore'
import {fineGroup,issueCopy} from './tallyCopy'
import {CountResults} from './tallyResults'
import {FileList,Guide,ListEdit,TallyExport} from './tallyPanels'
import {groupView,seePanel,TallyStage,TallyViewer,viewOf} from './tallyView'
import type {Picked,View} from './tallyView'

type Dialog='guide'|'report'|'order'|'browse'|'clear'|'example'
type Outcome={audit:BatchAudit;format:TallyFormat;quality:TallyQuality}

export function TallyApp({zh,setZh,switchMode}:ProofProps){
  const t:T=(a,b)=>zh?a:b
  const [job,setJob]=useState<Job>(()=>sampleBatch(false,new URLSearchParams(location.search).get('sample')==='stock'))
  const [view,setView]=useState<View>(viewOf())
  const [revision,setRevision]=useState(0)
  const [mode,setMode]=useState<TallyMode>('manifest')
  const [format,setFormat]=useState<TallyFormat>('Code128')
  const [quality,setQuality]=useState<TallyQuality>('normal')
  const [dialog,setDialog]=useState<Dialog|null>(null)
  const [error,setError]=useState<unknown>(null)
  const [rejected,setRejected]=useState<{pdf?:unknown;order?:unknown}>({})
  const blocked=!!(rejected.pdf||rejected.order)
  const [reading,setReading]=useState(false)
  const [cancelled,setCancelled]=useState(false)
  const [over,setOver]=useState(false)
  const [progress,setProgress]=useState<BatchProgress|null>(null)
  const [result,setResult]=useState<Outcome|null>(null)
  const pick=useRef<HTMLInputElement>(null),active=useRef<AbortController|null>(null)
  const expected=useMemo(()=>job.csv?parseTallyList(job.csv):null,[job.csv])
  const units=useMemo(()=>expected?.reduce((n,r)=>n+r.qty,0)??0,[expected])
  const busy=reading||!!progress
  const hasList=mode==='manifest'
  const ready=!!job.files.length&&(!hasList||!!expected)&&!busy&&!blocked
  const stock=isStock(job)
  const edited=!job.sample&&!!(job.files.length||job.csv)
  const close=()=>setDialog(null)
  const open=()=>{if(!busy)pick.current?.click()}
  const browse=()=>{if(!busy)setDialog('browse')}
  const audit=result?.audit??null
  useEffect(()=>{
    document.documentElement.lang=zh?'zh-CN':'en'
    document.title=t('码窑 Proof · 批量核对 PDF 条码数量与重复项','QRKiln Proof · Match barcode quantities across PDFs')
  },[zh])
  useEffect(()=>{
    function prevent(e:DragEvent){e.preventDefault()}
    window.addEventListener('dragover',prevent)
    window.addEventListener('drop',prevent)
    return ()=>{
      active.current?.abort()
      window.removeEventListener('dragover',prevent)
      window.removeEventListener('drop',prevent)
    }
  },[])
  useEffect(()=>{
    if(result){
      document.getElementById('tk-heading')?.focus({preventScroll:true})
      seePanel('tk-controls')
    }
  },[result])

  useEffect(()=>{
    if(isLocal)return
    const url=new URL(location.href)
    if(stock)url.searchParams.set('sample','stock')
    else url.searchParams.delete('sample')
    if(url.href!==location.href)try{history.replaceState(null,'',url)}catch{/* Optional sample deep link. */}
  },[stock])

  function resetFields(value:Job,file=1,changed:'pdf'|'order'|'all'|'remove'='all'){
    close()
    setCancelled(false)
    setError(null)
    setRejected(old=>changed==='all'?{}:changed==='remove'?old:{...old,[changed]:undefined})
    setResult(null)
    setJob(value)
    setRevision(v=>v+1)
    setView(viewOf(file))
  }
  function demo(kind='trial'){
    setMode('manifest');setFormat('Code128')
    resetFields(sampleBatch(kind==='fixed'||kind==='stock-fixed',kind==='stock'||kind==='stock-fixed'))
  }
  function chooseFiles(files:File[]){
    if(busy||!files.length)return
    try{
      const value=appendPdfs(job,files)
      resetFields(value,job.sample?1:job.files.length+1,'pdf')
    }catch(e){setError(null);setRejected(old=>({...old,pdf:e}))}
  }
  function remove(id:number){
    if(busy||result||job.sample)return
    const files=job.files.filter((_,i)=>i!==id-1)
    const next=id<view.file?view.file-1:view.file
    resetFields({...job,files},Math.max(1,Math.min(next,files.length)),'remove')
  }
  function replaceOrder(csv:string,name:string){
    resetFields({...(job.sample?emptyJob():job),csv,name},job.sample?1:view.file,'order')
  }
  async function readOrder(file:File){
    if(busy)return
    setReading(true);setError(null)
    try{replaceOrder(await localOrder(file),file.name)}
    catch(e){setRejected(old=>({...old,order:e instanceof TallyFailure?e:new BatchIssue('invalidFile')}))}
    finally{setReading(false)}
  }
  function select(choice:Picked){
    if(!audit)return
    setView(v=>groupView(audit,choice,v))
    if(audit.check.groups[choice.id-1].actual)seePanel('tk-stage')
  }
  async function run(target:Job=job){
    if(active.current||busy||blocked)return
    const files=target.files
    const order=hasList?(target.csv?parseTallyList(target.csv):null):null
    if(!files.length||hasList&&!order)return
    if(target!==job)resetFields(target)
    const ctrl=new AbortController()
    active.current=ctrl
    setError(null)
    setResult(null)
    setCancelled(false)
    setProgress({file:1,page:0,pages:0,found:0})
    try{
      const check=await checkBatch(files,order,{format,quality},ctrl.signal,setProgress)
      if(ctrl.signal.aborted)return
      const groups=check.check.groups
      const first=groups.find(g=>!fineGroup(g)&&g.actual)||groups.find(g=>!fineGroup(g))||groups[0]
      const page=viewOf(check.check.files.find(f=>!f.failed)?.file??1)
      setView(first?groupView(check,{id:first.id,occurrence:0},page):page)
      setResult({audit:check,format,quality})
    }catch(e){
      if(!ctrl.signal.aborted)setError(e)
    }finally{
      if(ctrl.signal.aborted)setCancelled(true)
      active.current=null
      setProgress(null)
    }
  }
  function changeMode(next:TallyMode){
    setMode(next)
    setCancelled(false)
    setError(null)
  }
  return <>
    <ProofHeader t={t} zh={zh} setZh={setZh} openGuide={()=>setDialog('guide')}/>
    <div class={'desk tk-desk'+(audit?' tk-checked':'')}>
      <div class="controls" id="tk-controls">
        {result?<CountResults job={job} audit={result.audit} t={t} opts={result} picked={view.pick} select={select}
          edit={()=>{setResult(null);setView(viewOf(view.file,view.page))}} browse={browse}
          exportPanel={()=>setDialog('report')} retry={()=>void run(sampleBatch(true,stock))}/>:
        <div class="tk-setup">
          <ModeSwitch t={t} mode="tally" busy={busy} edited={edited} onChange={switchMode}/>
          <div class="eyebrow"><span/>{t('印前核对 · 01–50 份 PDF','PRINT RUN  /  01–50 PDFs')}</div>
          <h1>{t('整批条码对账','Count a print run')}</h1>
          <p class="intro">{t('核对多份 PDF 中每个码的订量和读到数。没有清单也能跨文件查重。','Check each barcode against its order quantity across PDFs. Or look for repeats without a list.')}</p>
          <div class="tk-topline">
            {job.sample?<select class="tk-demo" aria-label={t('选择示例','Sample batch')} disabled={busy}
              value={job.sample} onChange={e=>demo(e.currentTarget.value)}>
              <option value="trial">{t('示例 · 十二张票','12 tickets · sample')}</option>
              <option value="stock">{t('示例 · 百枚标签','100 labels · sample')}</option>
              <option value="fixed">{t('十二张票 · 修正版','12 tickets · fixed')}</option>
              <option value="stock-fixed">{t('百枚标签 · 修正版','100 labels · fixed')}</option>
            </select>:<span class="micro">{t('本地文件','YOUR FILES')}</span>}
            {job.sample?<button class="text" disabled={busy} onClick={()=>resetFields(emptyJob())}>{t('清空示例','Clear sample')} <X/></button>:
            <button class="text" disabled={busy} onClick={()=>edited?setDialog('example'):demo()}><RotateCcw/>{t('载入示例','Try sample')}</button>}
          </div>
          <div class="tk-options">
            <div class="tk-choice" role="group" aria-label={t('计数方式','Counting method')}>
              <button aria-pressed={hasList} disabled={busy} onClick={()=>changeMode('manifest')}>{t('核对订量','Order list')}</button>
              <button aria-pressed={!hasList} disabled={busy} onClick={()=>changeMode('unique')}>{t('只查重复','Repeats only')}</button>
            </div>
            <select aria-label={t('条码类型','Barcode type')} value={format} disabled={busy}
              onChange={e=>{setFormat(e.currentTarget.value as TallyFormat);setError(null);setCancelled(false)}}>
              {TALLY_FORMATS.map(value=><option key={value} value={value}>{formatName(value)}</option>)}
            </select>
          </div>
          {!hasList&&<p class="tk-sub">{t('假设每个码只应出现一次，不检查缺码或订量。','Assumes one copy per code. Missing codes and order totals are unknown.')}</p>}
          {stock&&!hasList&&<p class="flag">{t('同一货号本就会重复。选「核对订量」检查这批标签。','Each SKU repeats by design. Choose Order list to check the stock sample.')}</p>}
          <div class="slot-head">
            <strong>{t('同批印刷稿','Print PDFs')}</strong>
            {!!job.files.length&&<button class="text" disabled={busy} onClick={browse}><Files/>{t('文件列表','File list')}</button>}
          </div>
          <input ref={pick} type="file" multiple accept=".pdf,application/pdf" hidden disabled={busy} onChange={e=>{
            const input=e.currentTarget,files=Array.from(input.files??[])
            input.value=''
            chooseFiles(files)
          }}/>
          <button class={'file-btn tk-drop'+(over?' tk-over':'')} disabled={busy} onClick={open}
            onDragOver={e=>{e.preventDefault();setOver(true)}} onDragLeave={()=>setOver(false)}
            onDrop={e=>{e.preventDefault();setOver(false);chooseFiles(Array.from(e.dataTransfer?.files??[]))}}>
            <span class="file-icon pdf"><FolderOpen/></span>
            <span class="file-info">
              <strong>{job.files.length?t('已选择 '+job.files.length+' 份 PDF',job.files.length+(job.files.length===1?' PDF selected':' PDFs selected')):t('选择或拖入多份 PDF','Choose or drop PDFs')}</strong>
              <small>{job.sample?t('换成我的 PDF · 同时清空样单','Use my PDFs · clears the sample order'):job.files.length?t('继续添加文件','Add more files'):t('一份最多 64 MiB，整批 256 MiB','64 MiB each · 256 MiB total')}</small>
            </span>
            <span class="swap"><Upload/></span>
          </button>
          {hasList&&<>
            <div class="slot-head">
              <strong>{t('订量清单','Order list')}</strong>
              <button class="text" disabled={busy} onClick={()=>setDialog('order')}><SquarePen/>{t('粘贴或编辑','Paste or edit')}</button>
            </div>
            <FileSlot t={t} kind="csv" disabled={busy} name={job.name} onFile={file=>void readOrder(file)}
              detail={reading?t('读取中…','Reading…'):expected?t(expected.length+' 种 · 共 '+units+' 枚',expected.length+(expected.length===1?' code · ':' codes · ')+units+(units===1?' unit':' units')):t('UTF-8 CSV / TSV · 表头 code,qty','UTF-8 CSV / TSV · header code,qty')}/>
          </>}
          <div class="compact-line">
            <label class="option">
              <input type="checkbox" disabled={busy} checked={quality==='fine'} onChange={e=>setQuality(e.currentTarget.checked?'fine':'normal')}/>
              {t('小码精扫 · 288 ppi','Fine · 288 ppi')}
            </label>
            {edited?<button class="text" disabled={busy} onClick={()=>setDialog('clear')}>{t('清空全部','Clear all')} <X/></button>:
              <button class="text" disabled={busy} onClick={()=>setDialog('guide')}>{t('清单格式和限制','Format & limits')}</button>}
          </div>
          {blocked&&<div class="error" role="alert">
            {!!rejected.pdf&&<p>PDF · {issueCopy(rejected.pdf,t)}</p>}
            {!!rejected.order&&<p>{t('清单','Order list')} · {issueCopy(rejected.order,t)}</p>}
            <p>{t('未采用出错的文件。请重新选择或确认当前内容。','Rejected files were left out. Choose again or confirm the current selection.')}</p>
            <button class="text tk-keep" disabled={busy} onClick={()=>setRejected({})}>{edited||job.sample?t('继续用原来的选择','Keep previous selection'):t('知道了','Dismiss')}</button>
          </div>}
          {error!=null&&<p class="error" role="alert">{issueCopy(error,t)}</p>}
          {job.sample&&format!=='Code128'&&<p class="flag">{t('示例使用 Code 128。所选类型与样品不符。','This sample uses Code 128. The selected format is different.')}</p>}
          {cancelled&&<p class="flag" role="status">{t('已停止，没有生成不完整报告。','Stopped. No partial report was generated.')}</p>}
          {progress?<button class="secondary" onClick={()=>active.current?.abort()}><X/>
            {fileId(progress.file)} / {fileId(job.files.length)} · {t('停止核对','Stop check')}</button>:
            <button class="primary" disabled={!ready} onClick={()=>void run()}><ScanLine/>
              {!hasList?t('查找重复码','Find repeated codes'):job.sample==='trial'?t('核对十二张票','Check 12 tickets'):job.sample==='stock'?t('核对一百枚标签','Check 100 labels'):t('核对整批','Check batch')}<ArrowRight/></button>}
          <div class="tk-privacy"><LockKeyhole/><span>{isLocal?t('在本机处理，不打开条码中的链接。','Files stay local. No links are visited.'):
            t('在线版请用样稿。处理客户文件请下载离线版。','Use sample data online. Get the offline file for customer jobs.')}</span></div>
        </div>}
      </div>
      {!job.files.length||progress?<TallyStage t={t} job={job} progress={progress} open={open}/>:
      <TallyViewer key={revision+'-'+view.file} t={t} job={job} view={view} setView={setView} select={select} audit={audit} browse={browse}/>}
    </div>
    <ProofFooter t={t} zh={zh}/>
    {dialog==='guide'&&<Guide t={t} close={close}/>}
    {dialog==='order'&&<ListEdit t={t} close={close} job={job} apply={text=>replaceOrder(text,t('已粘贴的清单','Pasted list'))}/>}
    {dialog==='browse'&&<FileList t={t} close={close} job={job} audit={audit} current={view.file}
      view={(f,p)=>{close();setView(viewOf(f,p));seePanel('tk-stage')}} remove={remove}/>}
    {dialog==='report'&&result&&<TallyExport t={t} close={close} audit={result.audit} opts={result} zh={zh}/>}
    {(dialog==='example'||dialog==='clear')&&<Panel t={t} title={t('清空当前内容','Clear this batch')} close={close}>
      <div class="instructions">
        <p>{t('此操作会清空窗口中选定的文件和清单。磁盘原件不变。','This clears the PDFs and list in this window. Originals stay on disk.')}</p>
        <button class="primary" onClick={()=>dialog==='example'?demo():resetFields(emptyJob())}>{dialog==='example'?t('清空并载入示例','Clear and load sample'):t('确认清空','Clear batch')}</button>
        <button class="secondary" onClick={close}>{t('返回','Back')}</button>
      </div>
    </Panel>}
  </>
}
