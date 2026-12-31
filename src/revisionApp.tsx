import {useEffect,useMemo,useRef,useState} from 'preact/hooks'
import {ArrowRight,Check,Download,FileSpreadsheet,Printer,RotateCcw,ScanLine,X} from 'lucide-preact'
import {revisionApproved,revisionReprint,revisionCorrected} from 'proof:assets'
import {bytes64,openPdf} from './proofScan'
import type {OpenPdf,ScanProgress} from './proofScan'
import {explain} from './proofCopy'
import type {T} from './proofCopy'
import {FileSlot,LicenseLinks,ModeSwitch,Panel,ProofFooter,ProofHeader,ProofSupport,csvBlob,isLocal,save} from './proofShared'
import {compareRevision} from './revisionCompare'
import {revisionSheet,revisionCsv} from './revisionSheet'
import {findings,geometry} from './revisionReview'
import type {Audit,Pair,Side} from './revisionReview'
import {sideName} from './revisionCopy'
import {RevisionViewer} from './revisionView'
import type {OpenSlot} from './revisionView'
import {RevisionResults} from './revisionResults'
import type {Tolerance} from './revisionTypes'

type Sample='reprint'|'corrected'
type Job=Pair<File|null>&{sample:Sample|null}
const pdfFile=(encoded:string,name:string)=>new File([bytes64(encoded)],name+'.pdf',{type:'application/pdf'})
const samples={
  approved:pdfFile(revisionApproved,'Yarofell · approved'),
  reprint:pdfFile(revisionReprint,'Yarofell · reprint'),
  corrected:pdfFile(revisionCorrected,'Yarofell · corrected')
}
const sampleJob=(kind:Sample):Job=>({sample:kind,before:samples.approved,after:samples[kind]})
const emptyJob:Job={sample:null,before:null,after:null}
const emptySlot=(file:File|null):OpenSlot=>({file,pdf:null,pending:!!file,error:null})

function useSource(file:File|null){
  const [slot,setSlot]=useState(()=>emptySlot(file))
  useEffect(()=>{
    const ctrl=new AbortController()
    let loaded:OpenPdf|null=null
    setSlot(emptySlot(file))
    if(file)openPdf(file,ctrl.signal).then(pdf=>{
      if(ctrl.signal.aborted){pdf.close();return}
      loaded=pdf
      setSlot({file,pdf,pending:false,error:null})
    }).catch(error=>{
      if(!ctrl.signal.aborted)setSlot({file,pdf:null,pending:false,error})
    })
    return ()=>{ctrl.abort();loaded?.close()}
  },[file])
  // A fast replacement must never expose the last document under the new name.
  return slot.file===file?slot:emptySlot(file)
}

function pdfInfo(slot:OpenSlot,t:T){
  if(!slot.file)return t('最多 500 页 · 64 MiB','Up to 500 pages · 64 MiB')
  if(slot.pending)return t('正在解析…','Reading…')
  if(!slot.pdf)return t('无法读取，换一份文件','Cannot read. Choose another file.')
  const n=slot.pdf.pages,size=slot.file.size
  const bytes=size<1048576?Math.ceil(size/1024)+' KiB':(size/1048576).toFixed(1)+' MiB'
  return t(n+' 页',n+(n===1?' page':' pages'))+' · '+bytes
}

function Guide({t}:{t:T}){
  return <div class="instructions">
    <h3>{t('1 · 用已有签样检查再版文件','1 · Compare with a known good copy')}</h3>
    <p>{t('A 选确认无误的签样。B 选修订稿。两份 PDF 都应包含封面、空白页并保持同一页序。若需要确认签样内容，可先用「对照清单」核对网址和页码。','Choose an approved PDF for A and the revision for B. Include covers and blank pages in both. Keep page order identical. Use Check a list first to verify the original URLs and pages.')}</p>
    <h3>{t('2 · 对照中心与原文','2 · Check centers and data')}</h3>
    <p>{t('从旋转、裁切后的可见页面左上角量到码中心，单位为毫米。同页、中心在容差内时，先匹配内容相同的码，再找原位换码。余下的相同内容会尝试按移位配对，先同页再跨页。重复码的配对仅供参考。','Positions in mm start at the top left of the rotated, cropped page. Within tolerance on the same page we pair identical reads first, then flag changes at the same position. Remaining identical reads are checked for moves on the page, then across pages. Confirm duplicate matches manually.')}</p>
    <p>{t('容差越大，越可能忽略小偏移。中心来自像素估算，接近边界时请用精细扫描复查。页面宽或高变化超过 0.5 mm、页数不符和渲染受限也会提示。','Larger tolerances can hide small shifts. Centers are pixel estimates. Retry with Fine scan near a threshold. Page count changes, dimension changes over 0.5 mm and capped rendering also need review.')}</p>
    <h3>{t('3 · 排查与交接','3 · Inspect and hand off')}</h3>
    <p>{t('选择一个标记，再点「看细节」。A、B 后的编号是各文件内的扫描序号。报告只列编号、页码、坐标和结果，不附原文或截图。','Select a mark, then choose Detail. A and B numbers show scan order in each PDF. Reports include read numbers, pages, positions and findings. Code contents and screenshots are omitted.')}</p>
    <p>{t('每份 PDF 最多 64 MiB、500 页、500 个读数。可比对单个二维码内 1–512 字节的 UTF-8 内容。两边都漏读、两边都印错、码尺寸或旋转变化、其他图文变化都可能漏掉。不会打开链接。交印前请做实物打样和扫码测试。','Each PDF can contain up to 500 pages and 500 reads, up to 64 MiB. We compare single QR messages with 1–512 UTF-8 bytes. Matching mistakes, codes missed in both, changes of symbol size or rotation and other artwork changes can go undetected. Links stay closed. Scan a physical proof before production.')}</p>
    <LicenseLinks t={t}/>
  </div>
}

export function RevisionApp({zh,setZh,switchMode}:{zh:boolean;setZh:(v:boolean)=>void;switchMode:()=>void}){
  const t:T=(a,b)=>zh?a:b
  const [job,setJob]=useState(()=>sampleJob('reprint'))
  const before=useSource(job.before),after=useSource(job.after),slots={before,after}
  const [quality,setQuality]=useState<'normal'|'fine'>('normal')
  const [tolerance,setTolerance]=useState<Tolerance>(1)
  const [page,setPage]=useState(1)
  const [progress,setProgress]=useState<(ScanProgress&{part:Side})|null>(null)
  const [problem,setProblem]=useState<{part:Side;error:unknown}|null>(null)
  const [audit,setAudit]=useState<Audit|null>(null)
  const [selected,choose]=useState(-1)
  const [cancelled,setCancelled]=useState(false)
  const [auto,setAuto]=useState(false)
  const [popup,setPopup]=useState<'guide'|'report'|null>(null)
  const [saved,setSaved]=useState(false)
  const running=useRef<AbortController|null>(null)
  const busy=!!progress
  const sample=job.sample
  const ready=!!(before.pdf&&after.pdf)&&!busy
  const {items,attention}=useMemo(()=>audit?findings(audit.result):{items:[],attention:0},[audit])
  useEffect(()=>{
    document.documentElement.lang=zh?'zh-CN':'en'
    document.title=t('码窑 Proof · 对比两份 PDF 的二维码与位置','QRKiln Proof · Compare QR codes and positions in two PDFs')
  },[zh])
  useEffect(()=>{
    const prevent=(event:DragEvent)=>{if(event.dataTransfer?.types.includes('Files'))event.preventDefault()}
    window.addEventListener('dragover',prevent)
    window.addEventListener('drop',prevent)
    return ()=>{
      window.removeEventListener('dragover',prevent)
      window.removeEventListener('drop',prevent)
      running.current?.abort()
      running.current=null
    }
  },[])
  useEffect(()=>{
    if(!audit)return
    const h=document.getElementById('result-heading')
    h?.focus({preventScroll:true})
    if(window.matchMedia('(max-width:850px)').matches)h?.closest('section')?.scrollIntoView({block:'start'})
    else window.scrollTo({top:0})
  },[audit])
  useEffect(()=>{
    if(auto&&ready&&sample==='corrected'){
      setAuto(false)
      void run()
    }else if(before.error||after.error)setAuto(false)
  },[auto,ready,sample,before.error,after.error])
  function clearResult(){
    setPage(1);setProblem(null);setCancelled(false);setAuto(false)
    setAudit(null);choose(-1);setPopup(null);setSaved(false)
  }
  function pick(part:Side,file:File){
    if(running.current)return
    clearResult()
    setJob(prev=>({...(prev.sample?emptyJob:prev),[part]:file}))
  }
  function load(kind:Sample|null,immediate=false){
    if(running.current)return
    clearResult()
    setJob(kind?sampleJob(kind):emptyJob)
    setAuto(immediate)
  }
  async function run(){
    const a=before.pdf,b=after.pdf
    if(!a||!b||!ready||running.current)return
    const controller=new AbortController()
    running.current=controller
    const signal=controller.signal
    let part:Side='before'
    const step=(value:ScanProgress)=>{
      if(!signal.aborted)setProgress({...value,part})
    }
    setProblem(null);setCancelled(false)
    step({page:1,pages:a.pages,found:0})
    try{
      const first=await a.scan(quality,signal,step)
      signal.throwIfAborted()
      part='after'
      const second=await b.scan(quality,signal,step)
      signal.throwIfAborted()
      const result=compareRevision(first,second,tolerance)
      setAudit({result,quality,before:geometry(first),after:geometry(second)})
      choose(result.entries.length||result.pageChanges.length||result.beforeLimited.length||result.afterLimited.length?0:-1)
    }catch(error){
      if(running.current!==controller)return
      if(signal.aborted)setCancelled(true)
      else setProblem({error,part})
    }finally{
      if(running.current===controller){running.current=null;setProgress(null)}
    }
  }
  const close=()=>{setSaved(false);setPopup(null)}
  const total=(before.pdf?.pages||0)+(after.pdf?.pages||0)
  const done=progress?(progress.part==='before'?0:before.pdf?.pages||0)+progress.page-1:0
  return <>
    <ProofHeader t={t} zh={zh} setZh={setZh} openGuide={()=>setPopup('guide')}/>
    <div class={'desk r-desk'+(audit?' review-mode':'')}>
      <div class="controls">
        {audit?<RevisionResults result={audit.result} attention={attention} items={items} selected={selected}
          choose={choose} t={t} back={clearResult} exportReport={()=>setPopup('report')}
          correct={sample==='reprint'?()=>load('corrected',true):undefined}/>:
        <section class="settings r-settings" aria-label={t('两稿比对设置','PDF comparison settings')}>
          <ModeSwitch t={t} revision={true} busy={busy} edited={!sample&&!!(job.before||job.after)} onChange={switchMode}/>
          <h1>{t('再版对码','Compare two PDFs')}</h1>
          <p class="intro">{t('对照签样和修订稿，找出同一页上互换、移位或漏放的二维码。','Check an approved PDF against a revision. Catch QR codes that were swapped, moved or left out.')}</p>
          {sample&&!progress&&<button class="primary quick-run" disabled={!ready} onClick={()=>void run()}><ScanLine/>{t('比对六款茶标','Check six labels')} <ArrowRight/></button>}
          <div class="sample-line">
            {sample?<><div class="switch">
              <button disabled={busy} aria-pressed={sample==='reprint'} onClick={()=>load('reprint')}>{t('错版示例','Test copy')}</button>
              <button disabled={busy} aria-pressed={sample==='corrected'} onClick={()=>load('corrected')}>{t('修正版','Corrected')}</button>
            </div>
            <button class="text" disabled={busy} onClick={()=>load(null)}>{t('换成我的文件','Use my files')} <ArrowRight/></button></>:<>
              <button class="text" disabled={busy} onClick={()=>load('reprint')}><RotateCcw/>{t('载入示例','Load sample')}</button>
              <button class="text" disabled={busy} onClick={()=>load(null)}><X/>{t('清空文件','Clear files')}</button></>}
          </div>
          {(['before','after'] as const).map(part=>{
            const slot=slots[part],label=sideName(part,t)
            const action=t('选择'+label+' PDF','Choose '+label.toLowerCase()+' PDF')
            const id=part==='before'?'A':'B'
            return <div class={'r-source '+part} key={part}>
              <div class="slot-head"><strong><span class="leaf-id">{id}</span>{label} PDF</strong>
                {sample&&slot.file&&<button class="text" disabled={busy} aria-label={t('保存'+label,'Save '+label.toLowerCase()+' sample')}
                  onClick={()=>save(slot.file!,part==='before'?'approved.pdf':sample+'.pdf')}><Download/>{t('保存示例','Save sample')}</button>}
              </div>
              <FileSlot t={t} kind="pdf" name={slot.file?.name} detail={pdfInfo(slot,t)} onFile={f=>pick(part,f)} disabled={busy} actionLabel={action}/>
              {!!slot.error&&<p role="alert" class="error">{label+' · '+explain(slot.error,t)}</p>}
            </div>
          })}
          <div class="compact-line r-options">
            <label class="option"><input type="checkbox" disabled={busy} checked={quality==='fine'} onChange={e=>setQuality(e.currentTarget.checked?'fine':'normal')}/>{t('精细扫描','Fine scan')}</label>
            <label class="r-tolerance">{t('中心容差','Tolerance')}
              <select disabled={busy} value={String(tolerance)} onChange={e=>setTolerance(Number(e.currentTarget.value) as Tolerance)}>
                {[0.5,1,2,5].map(mm=><option value={String(mm)} key={mm}>{mm} mm</option>)}
              </select>
            </label>
          </div>
          {problem&&<p role="alert" class="error">{sideName(problem.part,t)+' · '+explain(problem.error,t)}</p>}
          {progress?<div class="busy">
            <div class="line"><strong role="status">{sideName(progress.part,t)+' · '+t('第 '+progress.page+' / '+progress.pages+' 页','Page '+progress.page+' / '+progress.pages)}</strong>
              <button class="text" onClick={()=>running.current?.abort()}>{t('取消','Cancel')}</button></div>
            <progress max={total} value={done} aria-label={t('两稿总进度','Comparison progress')}/>
          </div>:<button class={'primary'+(sample?' full-run':'')} disabled={!ready} onClick={()=>void run()}><ScanLine/>
            {sample?t('比对六款茶标','Check six labels'):t('比对两份 PDF','Compare both PDFs')}<ArrowRight/></button>}
          {cancelled&&<p role="status" class="flag">{t('已取消，未生成部分报告。','Cancelled. No partial report was created.')}</p>}
          <p class="tiny">{isLocal?t('两份文件均在本机处理，不会打开二维码中的网址。','Both files stay on this device. No QR destinations are opened.'):t('在线版请用示例。含客户资料的文件请使用离线版。','Use public examples here. Keep client files in the offline edition.')}</p>
        </section>}
      </div>
      <RevisionViewer slots={slots} t={t} items={items} audit={audit} sample={!!sample} selected={selected} choose={choose}
        page={page} turn={p=>{setPage(p);choose(-1)}}/>
    </div>
    <ProofFooter t={t} zh={zh}/>
    {popup==='guide'&&<Panel title={t('两稿对照指南','PDF comparison guide')} t={t} close={close}><Guide t={t}/></Panel>}
    {popup==='report'&&audit&&<Panel title={t('导出复核报告','Export review')} close={close} t={t}>
      <div class="instructions">
        <p>{t('两种报告均不含二维码原文、文件名或截图。打印时关闭浏览器页眉和页脚，避免带出本地路径。','Both reports omit code contents, file names and images. Turn off browser print headers and footers to keep your local path private.')}</p>
        <button class="primary" onClick={()=>{
          const lang=zh?'zh':'en'
          save(new Blob([revisionSheet(audit.result,lang,audit.quality)],{type:'text/html;charset=utf-8'}),'QRKiln-comparison-'+lang+'.html')
          setSaved(true)
        }}><Printer/>{t('可打印交接单 · HTML','Printable handoff · HTML')}<Download/></button>
        <button class="secondary" onClick={()=>{
          save(csvBlob(revisionCsv(audit.result,audit.quality)),'QRKiln-comparison.csv')
          setSaved(true)
        }}><FileSpreadsheet/>{t('逐项报告 · CSV','Detailed report · CSV')}<Download/></button>
        {saved&&<p role="status" class="pass"><Check/>{t('已请求下载。请在浏览器下载列表查看。','Download requested. Check your browser downloads.')}</p>}
        <ProofSupport t={t}/>
      </div>
    </Panel>}
  </>
}
