import {render} from 'preact'
import type {ComponentChildren} from 'preact'
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks'
import {ArrowDownToLine,ArrowLeft,ArrowRight,ArrowUpRight,ArrowUpDown,Check,ChevronLeft,ChevronRight,
  CircleAlert,CircleCheck,CircleHelp,Download,FileDown,FileSpreadsheet,
  FileText,Heart,LoaderCircle,LockKeyhole,Maximize2,Minimize2,Printer,Repeat2,RotateCcw,ScanLine,
  SquarePen,Upload,X} from 'lucide-preact'
import {exampleBad,exampleGood,exampleTable,releaseVersion} from 'proof:assets'
import {bytes64,openPdf} from './proofScan'
import type {OpenPdf,ScanProgress,ScanResult} from './proofScan'
import {compareCodes,parseExpected,reportCsv,readExpectedFile} from './proofCompare'
import type {Comparison,ComparisonEntry} from './proofCompare'
import {describe,explain,reason} from './proofCopy'
import type {T} from './proofCopy'
import {proofSheet} from './proofSheet'

type Reading={scan:ScanResult;check:Comparison}
type Sample='galley'|'fixed'
type Popup='list'|'guide'|'report'
const home='https://github.com/wkg1/qrkiln'
const sponsor='https://app.royalty.dev/wkg1/qrkiln'
const offlineUrl=home+'/releases/download/v'+releaseVersion+'/QRKiln-'+releaseVersion+'-proof.html'
const isLocal=location.protocol==='file:'
const inKit=new URLSearchParams(location.search).get('from')==='workshop'
const external={target:'_blank',rel:'noopener noreferrer'}
const langParam=new URLSearchParams(location.search).get('lang')
const exampleFiles={
  galley:new File([bytes64(exampleBad)],'Soundings · galley.pdf',{type:'application/pdf'}),
  fixed:new File([bytes64(exampleGood)],'Soundings · fixed.pdf',{type:'application/pdf'})
}
const fmt=(n:number)=>String(n).padStart(2,'0')
function save(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30_000)
}
const csvBlob=(v:string)=>new Blob([v],{type:'text/csv;charset=utf-8'})

function Logo(){
  return <svg viewBox="0 0 36 36" width="34" height="34" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="34" height="34" rx="7" fill="#ffcb3a"/>
    <path d="M7 7H28V11H11V28H7ZM15 15H21V21H15ZM25 15H29V29H15V25H25Z" fill="currentColor"/>
  </svg>
}

function Panel({t,title,close,children}:{t:T;title:string;close:()=>void;children:ComponentChildren}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!,prev=document.activeElement as HTMLElement|null
    el.showModal()
    return ()=>{el.close();prev?.focus({preventScroll:true})}
  },[])
  return <dialog ref={dialog} aria-labelledby="panel-title" onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <div class="dialog-body">
      <div class="dialog-top"><h2 id="panel-title">{title}</h2><button class="icon" onClick={close} aria-label={t('关闭','Close')}><X/></button></div>
      {children}
    </div>
  </dialog>
}

function FileSlot({t,kind,name,detail,onFile,disabled=false}:{t:T;kind:'pdf'|'csv';name?:string;detail:string;onFile:(file:File)=>void;disabled?:boolean}){
  const button=useRef<HTMLInputElement>(null)
  const [over,setOver]=useState(false)
  const pdf=kind==='pdf',action=pdf?t('选择 PDF 终稿','Choose PDF'):t('选择 CSV 清单','Choose CSV')
  return <div class={'file-slot '+(over&&!disabled?'over':'')} onDragOver={e=>{e.preventDefault();setOver(true)}}
    onDragLeave={()=>setOver(false)} onDrop={e=>{e.preventDefault();e.stopPropagation();setOver(false);const f=e.dataTransfer?.files[0];if(f&&!disabled)onFile(f)}}>
    <input ref={button} type="file" hidden disabled={disabled} accept={pdf?'.pdf,application/pdf':'.csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values'}
      onChange={e=>{const el=e.currentTarget,file=el.files?.[0];el.value='';if(file)onFile(file)}}/>
    <button class="file-btn" disabled={disabled} aria-label={action} onClick={()=>button.current?.click()}>
      <span class={'file-icon '+kind}>{pdf?<FileText/>:<FileSpreadsheet/>}</span>
      <span class="file-info"><strong dir="auto" title={name}>{name||action}</strong><small>{detail}</small></span>
      <span class="swap" title={action}>{name?<Repeat2/>:<Upload/>}</span>
    </button>
  </div>
}

function pageFor(entry:ComparisonEntry,count:number){
  return entry.actualPage??(entry.expectedPage&&entry.expectedPage<=count?entry.expectedPage:null)
}

function Viewer({t,pdf,page,setPage,data,chosen,choose,notice,busy}:{
  t:T;pdf:OpenPdf|null;page:number;setPage:(n:number)=>void;data:Reading|null;chosen:number;choose:(n:number)=>void;notice:string;busy:boolean
}){
  const [zoom,setZoom]=useState(false)
  const [pageText,setPageText]=useState(String(page))
  const [warning,setWarning]=useState('')
  const [dimensions,setDimensions]=useState<{width:number;height:number;page:number;pdf:OpenPdf}|null>(null)
  const image=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null)
  const pages=pdf?.pages||0
  const entry=data?.check.entries[chosen]
  const box=entry?.foundIndex!=null&&entry.actualPage===page?data?.scan.hits[entry.foundIndex]?.box:undefined
  const ready=pdf&&dimensions&&pdf===dimensions.pdf&&dimensions.page===page
  const found=data?.check.entries.map((e,i)=>({e,i})).filter(({e})=>e.actualPage===page)??[]
  useEffect(()=>{setPageText(String(page))},[page,pdf])
  useEffect(()=>{setZoom(false)},[pdf])
  useEffect(()=>{
    const host=image.current!,ctrl=new AbortController()
    setWarning('');setDimensions(null);host.replaceChildren()
    if(pdf&&page>0&&page<=pdf.pages){
      pdf.preview(page,zoom,ctrl.signal).then(canvas=>{
        if(ctrl.signal.aborted)return
        canvas.setAttribute('aria-hidden','true')
        host.replaceChildren(canvas)
        setDimensions({width:canvas.width,height:canvas.height,page,pdf})
      }).catch(err=>{if(!ctrl.signal.aborted)setWarning(explain(err,t))})
    }
    return ()=>ctrl.abort()
  },[pdf,page,zoom])
  useEffect(()=>{
    const el=stage.current
    if(!ready||!el)return
    const id=requestAnimationFrame(()=>{
      const offset=(n:number,visible:number,focus:number)=>Math.max(0,n*focus-visible*.5)
      el.scrollLeft=offset(el.scrollWidth,el.clientWidth,box?box.left+box.width/2:.5)
      el.scrollTop=box?offset(el.scrollHeight,el.clientHeight,box.top+box.height/2):0
    })
    return ()=>cancelAnimationFrame(id)
  },[ready,chosen,zoom])
  const jump=()=>{
    const n=Number(pageText)
    if(n>=1&&n<=pages&&Number.isInteger(n))setPage(n)
    else setPageText(String(page))
  }
  return <section class="viewer" id="preview" aria-label={t('终稿预览','Proof preview')}>
    <div class="viewer-top">
      <div class="viewer-title mono">{t('印刷预览','PRINT PREVIEW')}</div>
      <div class="pager">
        <button class="icon" disabled={!pdf||page===1} aria-label={t('上一页','Previous page')} onClick={()=>setPage(page-1)}><ChevronLeft/></button>
        <input aria-label={t('PDF 页码','PDF page')} inputMode="numeric" value={pdf?pageText:'–'} disabled={!pdf}
          onInput={e=>setPageText(e.currentTarget.value.replace(/\D/g,'').slice(0,3))}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}}
          onFocus={e=>e.currentTarget.select()} onBlur={jump}/>
        <span class="mono">/ {pages||'–'}</span>
        <button class="icon" disabled={!pdf||page>=pages} aria-label={t('下一页','Next page')} onClick={()=>setPage(page+1)}><ChevronRight/></button>
      </div>
      <button class="fit" disabled={!pdf} aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>
        {zoom?<Minimize2/>:<Maximize2/>}{zoom?t('适应页面','Fit page'):t('放大','Zoom')}
      </button>
    </div>
    <div class={'stage'+(zoom?' zoom':'')} ref={stage}>
      <div class="canvas-space">
        {(!ready||warning)&&<div class="waiting">{busy||pdf&&!warning?<LoaderCircle class="spin"/>:<FileText/>}{warning||notice}</div>}
        <div class={'paper'+(ready?'':' invisible')} style={{'--ratio':dimensions?dimensions.width/dimensions.height:1}}>
          <div class="surface" role="img" aria-label={t('PDF 第 '+page+' 页','PDF page '+page)} ref={image}/>
          {ready&&found.map(({e,i})=>{
            const b=data!.scan.hits[e.foundIndex!].box
            const label=reason(e.status,t)+' · '+t('扫描编号 ','Scan ')+(e.foundIndex!+1)
            return <button key={i} class={'region '+(e.status==='match'?'good':'check')+(i===chosen?' selected':'')}
              title={label} aria-label={label} aria-pressed={i===chosen} onClick={()=>choose(i)}
              style={{left:b.left*100+'%',top:b.top*100+'%',width:b.width*100+'%',height:b.height*100+'%'}}/>
          })}
        </div>
      </div>
    </div>
    <div class="caption">
      {entry&&entry.actualPage===page?<><span class={'note-dot '+(entry.status==='match'?'good':'check')}/><strong>{reason(entry.status,t)}</strong><span>{entry.expectedPage?t('清单要求第 '+entry.expectedPage+' 页','Expected on page '+entry.expectedPage):t('实际位于第 '+page+' 页','Found on page '+page)}</span></>:
      data?<span>{t('这一页读到 '+found.length+' 个码','Decoded on this page · '+found.length)}</span>:<span>{notice}</span>}
    </div>
  </section>
}

function Guide({t}:{t:T}){
  return <div class="instructions">
    <p>{t('核对排版后的 PDF。每个需要出现的二维码在表格里占一行。','Check the PDF after layout. Add one row for every QR code you expect to see.')}</p>
    <h3>{t('用 PDF 实际页序','Use the PDF page order')}</h3>
    <p>{t('第一个页面为 1。封面和空白页也要计入。每页可以有多个码，相同网址出现几次就填几行。','Start at page 1, counting covers and blank sheets. A page may have several codes. Repeat a URL for each required copy.')}</p>
    <pre class="sample mono">{'page,url,label\n2,https://example.org/02,Harbour\n3,https://example.org/03,Ferry'}</pre>
    <button class="text" onClick={()=>save(csvBlob('\uFEFF'+exampleTable),'expected.csv')}><Download/>{t('下载示例清单','Get the example CSV')}</button>
    <h3>{t('表格和范围','Files and limits')}</h3>
    <p>{t('可用 UTF-8 CSV、制表符分隔文本或一行一个网址。表头用 page,url,label。label 可省略。没有 page 列或直接使用 Press 的 index.csv，只核对网址和次数，无法识别互换。','Use a UTF-8 CSV or tab-separated list with page,url,label as headings. Labels are optional. A list without page numbers, one URL per line or a Press index.csv allows count checks only. Swaps can go undetected.')}</p>
    <p>{t('清单最多 100 行数据、256 KiB。网址最多 512 个 UTF-8 字节。仅限 http 或 https。PDF 最多 64 MiB、500 页，一份最多回读 500 个二维码。请使用新版桌面浏览器。','Up to 100 rows and 256 KiB. Use HTTP or HTTPS URLs up to 512 UTF-8 bytes. The PDF limit is 64 MiB, 500 pages and 500 decoded symbols. Use a current desktop browser.')}</p>
    <h3>{t('如何解读','What the results mean')}</h3>
    <p>{t('逐页渲染打印视图，按原样比对解出的 UTF-8 内容。先匹配指定页，再找其他页。字号、同页摆放和实际链接内容不在检查范围。','The reader renders the print view page by page and compares decoded UTF-8 content literally. It pairs same-page occurrences first, then looks on other pages. It does not check type, placement within a page or destination content.')}</p>
    <p>{t('小码、变形、复杂图层或浏览器字体替换都可能影响结果。漏读不等于漏放，精细模式也有像素上限。请对照原稿、核实网址内容，并按实际尺寸试印和扫码。','Small codes, distortion, layers and substituted fonts can affect results. A missed read may still be on the page. Even the detailed mode has a pixel limit. Review the source, verify destinations and scan a print at its final size.')}</p>
    <h3>{t('自由使用','Use it freely')}</h3>
    <p>{t('示例网址仅作演示。客户终稿请在离线版打开。应用不访问码中的网址。请在分享任何含链接的文件前检查内容。','The example links are fictional. Handle client files offline. The app does not visit QR destinations. Review any files containing URLs before sharing.')}</p>
    <div class="actions"><a class="text" href={home} {...external}>{t('开源项目','Source')} <ArrowUpRight/></a>
      <button class="text" onClick={()=>save(new Blob([document.getElementById('proof-licenses')?.textContent||''],{type:'text/plain;charset=utf-8'}),'QRKiln-Proof-notices.txt')}>{t('软件许可','Licenses')} <ArrowDownToLine/></button></div>
  </div>
}

function IssueList({reading,chosen,choose,t,back,exportReport,rows,autoFix}:{
  reading:Reading;chosen:number;choose:(i:number)=>void;t:T;back:()=>void;exportReport:()=>void;
  rows:ReturnType<typeof parseExpected>;autoFix?:()=>void
}){
  const {check,scan}=reading
  const [problems,setProblems]=useState(!check.ok)
  const [revealedRow,setRevealedRow]=useState<number|null>(null)
  const reveal=revealedRow===chosen
  const issueCount=check.entries.length-check.counts.match
  const list=check.entries.map((entry,i)=>({entry,i})).filter(({entry})=>!problems||entry.status!=='match')
  const current=check.entries[chosen]
  const track=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    setRevealedRow(null)
    const el=track.current?.querySelector('[aria-current=true]') as HTMLElement|undefined
    const region=track.current
    if(!el&&problems&&current?.status==='match'){setProblems(false);return}
    if(el&&region){
      const parent=region.getBoundingClientRect(),child=el.getBoundingClientRect()
      if(child.top<parent.top||child.bottom>parent.bottom)region.scrollTop+=child.top-parent.top
    }
  },[chosen,problems])
  const spot=(n:number|null)=>n==null?'—':t('第 '+n+' 页','p. '+n)
  function labelFor(e:ComparisonEntry){
    return e.row!==null?rows[e.row-1]?.label||t('数据行 ','Row ')+e.row:t('扫描编号 ','Scan ')+String(e.foundIndex!+1)
  }
  const place=(e:ComparisonEntry)=>{
    if(e.expectedPage&&e.status==='wrong_page')return fmt(e.expectedPage)+' → '+fmt(e.actualPage!)
    return spot(e.actualPage||e.expectedPage)
  }
  const summary=check.ok?check.hasPages?t('页码与网址相符','Pages and URLs match'):t('网址和次数相符','URLs and counts match'):t('有 '+issueCount+' 项要复核',issueCount+(issueCount===1?' item to review':' items to review'))
  return <section class="results">
    <button class="text" onClick={back}><ArrowLeft/>{t('更换文件或重试','Files and settings')}</button>
    <h1 class={check.ok?'pass':'review'} tabIndex={-1} id="result-heading">{check.ok?<CircleCheck/>:<CircleAlert/>}{summary}</h1>
    <p class="stats">{t('清单 '+check.expectedCount+' 条 · 读到 '+check.foundCount+' 个 · 相符 '+check.counts.match+' 条',check.expectedCount+' expected · '+check.foundCount+' decoded · '+check.counts.match+' matched')}</p>
    {!check.hasPages&&<p class="flag">{t('清单没有页码，未核对所在页。','No page column. Page placement was not checked.')}</p>}
    {scan.limited.length>0&&<p class="flag">{t('已限制渲染尺寸，建议人工查看这些页','Resolution capped. Review these pages')+' · '+scan.limited.slice(0,6).join(', ')+(scan.limited.length>6?'…':'')}</p>}
    <div class="filter">
      {!check.ok&&<div class="switch">
        <button aria-pressed={problems} onClick={()=>{setProblems(true);if(!problems&&current.status==='match')choose(check.entries.findIndex(e=>e.status!=='match'))}}>{t('待复核','Review')} {issueCount}</button>
        <button aria-pressed={!problems} onClick={()=>setProblems(false)}>{t('全部','All')} {check.entries.length}</button>
      </div>}
      <span class="micro">{check.hasPages?t('应在页 → 实际页','Expected → found'):t('实际页','Found on')}</span>
    </div>
    <div class="issues" ref={track} aria-label={t('逐项比对','Results by row')}>
      {list.map(({entry:e,i})=><button key={i} aria-current={chosen===i?'true':'false'} onClick={()=>choose(i)}>
        <span class={'issue '+(e.status==='match'?'pass':'review')}>{e.status==='match'?<Check/>:e.status==='wrong_page'?<ArrowUpDown/>:<CircleAlert/>}{reason(e.status,t)}</span>
        <span class="label" dir="auto" title={labelFor(e)}>{labelFor(e)}</span>
        <span class="place mono">{place(e)}</span>
      </button>)}
    </div>
    {current&&<div class="details">
      <div class="line"><strong dir="auto">{labelFor(current)}</strong>{current.url&&<button class="text" aria-expanded={reveal} onClick={()=>setRevealedRow(reveal?null:chosen)}>{reveal?t('隐藏网址','Hide URL'):t('看网址','Show URL')}</button>}</div>
      <p>{describe(current.status,t)}</p>
      {current.status==='wrong_page'&&<p>{t('应在'+spot(current.expectedPage)+'，实际在'+spot(current.actualPage)+'。','Expected on '+spot(current.expectedPage)+', found on '+spot(current.actualPage)+'.')}</p>}
      {reveal&&current.url&&<code dir="ltr">{current.url}</code>}
      <a class="jump text" href="#preview">{t('查看预览','Go to preview')} <ArrowRight/></a>
    </div>}
    <button class="primary" onClick={exportReport}><FileDown/>{t('导出复核报告','Export review')}</button>
    {autoFix&&<button class="secondary" onClick={autoFix}><RotateCcw/>{t('再核对修正版示例','Check the corrected sample')}</button>}
    <p class="tiny">{t('未打开网页，也未核对同页位置。请核实内容并试印。','Destinations and positions within a page are unchecked. Verify links and test a print.')}</p>
  </section>
}

function Application(){
  const [zh,setZh]=useState(langParam==='zh'||langParam!=='en'&&navigator.language.toLowerCase().startsWith('zh'))
  const t:T=(a,b)=>zh?a:b
  const [sample,setSample]=useState<Sample|null>('galley')
  const [source,setSource]=useState<File|null>(exampleFiles.galley)
  const [table,setTable]=useState(exampleTable)
  const [filename,setFilename]=useState('expected.csv')
  const [draft,setDraft]=useState('')
  const [include,setInclude]=useState(false)
  const [pages,setPages]=useState<OpenPdf|null>(null)
  const [quality,setQuality]=useState<'normal'|'fine'>('normal')
  const [pending,setPending]=useState(true)
  const [loadingTable,setLoadingTable]=useState(false)
  const [page,setPage]=useState(1)
  const [error,setError]=useState<unknown>(null)
  const [pdfError,setPdfError]=useState<unknown>(null)
  const [rejected,setRejected]=useState<unknown>(null)
  const [popup,setPopup]=useState<Popup|null>(null)
  const [progress,setProgress]=useState<ScanProgress|null>(null)
  const [reading,setReading]=useState<Reading|null>(null)
  const [chosen,setChosen]=useState(-1)
  const [dropped,setDropped]=useState(false)
  const [cancelled,setCancelled]=useState(false)
  const [auto,setAuto]=useState(false)
  const tableTicket=useRef(0)
  const running=useRef<AbortController|null>(null)
  const getList=(content:string)=>{
    try{return {rows:parseExpected(content),error:null}}
    catch(e){return {rows:[],error:e}}
  }
  const input=useMemo(()=>getList(table),[table]),edit=useMemo(()=>getList(draft),[draft])
  const rows=input.rows
  const hasPages=rows.length>0&&rows[0].page!==null
  const busy=!!progress||loadingTable
  const useNotice=sample?t('虚构书稿 · 示例网址不播放音频','Fictional edition · Sample links have no audio'):t('打印视图 · 仅供核对','Print view · For review only')
  useEffect(()=>{
    document.documentElement.lang=zh?'zh-CN':'en'
    document.title=t('码窑 Proof · 对照清单检查 PDF 二维码错页与漏码','QRKiln Proof · Check QR codes in a PDF against a CSV by page')
  },[zh])
  useEffect(()=>{
    const ctrl=new AbortController()
    let loaded:OpenPdf|null=null
    setPage(1);setPages(null);setPending(!!source);setPdfError(null)
    if(source)openPdf(source,ctrl.signal).then(doc=>{
      if(ctrl.signal.aborted){doc.close();return}
      loaded=doc
      setPages(doc)
      setPending(false)
    }).catch(e=>{if(!ctrl.signal.aborted){setPdfError(e);setPending(false);setAuto(false)}})
    return ()=>{ctrl.abort();loaded?.close();running.current?.abort()}
  },[source])
  useEffect(()=>{
    const prevent=(event:DragEvent)=>{if(event.dataTransfer?.types.includes('Files'))event.preventDefault()}
    window.addEventListener('dragover',prevent)
    window.addEventListener('drop',prevent)
    return ()=>{window.removeEventListener('dragover',prevent);window.removeEventListener('drop',prevent)}
  },[])
  useEffect(()=>{
    if(!reading)return
    const h=document.getElementById('result-heading')
    h?.focus({preventScroll:true})
    if(window.matchMedia('(max-width:850px)').matches)h?.closest('section')?.scrollIntoView({block:'start'})
    else window.scrollTo({top:0})
  },[reading])
  useEffect(()=>{
    if(auto&&!pending&&source&&pages&&sample==='fixed'&&rows.length&&!busy){
      setAuto(false)
      void run()
    }
  },[auto,pending,pages,sample,table])
  function reset(){
    running.current?.abort()
    setReading(null);setChosen(-1);setError(null);setAuto(false);setCancelled(false)
    setInclude(false);setDropped(false)
  }
  function loadSample(kind:Sample,immediate=false){
    tableTicket.current++
    reset()
    setLoadingTable(false);setRejected(null);setPage(1);setTable(exampleTable);setFilename('expected.csv')
    if(source!==exampleFiles[kind]){setPending(true);setPages(null)}
    setSample(kind)
    setSource(exampleFiles[kind])
    setAuto(immediate)
  }
  // Leave the other slot empty on the first file change. An example paired
  // with half a real job would produce a misleading table of differences.
  function selectPDF(f:File){
    reset()
    if(sample){setTable('');setFilename('');setRejected(null)}
    setSample(null);setPending(true);setPages(null);setSource(f);setPage(1)
  }
  function changeTable(value:string,name:string){
    reset()
    if(sample){setSource(null);setPages(null);setPending(false)}
    setSample(null);setTable(value);setFilename(name);setRejected(null)
  }
  async function selectCSV(f:File){
    const ticket=++tableTicket.current
    setLoadingTable(true);setError(null)
    try{
      const value=await readExpectedFile(f)
      if(ticket===tableTicket.current)changeTable(value,f.name)
    }catch(e){
      // Avoid losing pasted work, or silently running the previous list.
      if(ticket===tableTicket.current)setRejected(e)
    }finally{if(ticket===tableTicket.current)setLoadingTable(false)}
  }
  function choose(index:number,res=reading){
    if(!res)return
    setChosen(index)
    const to=pageFor(res.check.entries[index],res.check.pageCount)
    if(to)setPage(to)
  }
  async function run(){
    if(running.current||!pages||!rows.length||busy||pending||rejected)return
    const controller=new AbortController()
    running.current=controller
    setError(null);setCancelled(false);setDropped(false)
    setProgress({page:1,pages:pages.pages,found:0})
    try{
      const scan=await pages.scan(quality,controller.signal,setProgress)
      if(controller.signal.aborted)return
      const check=compareCodes(rows,scan.hits,scan.pages)
      const data={scan,check}
      setReading(data)
      const first=check.entries.findIndex(e=>e.status!=='match')
      choose(first<0?0:first,data)
    }catch(e){
      if(controller.signal.aborted)setCancelled(true)
      else setError(e)
    }finally{
      running.current=null
      setProgress(null)
    }
  }
  const actionsEnabled=pages&&rows.length>0&&!busy&&!pending&&!rejected
  const close=()=>{if(popup==='list')setDraft('');if(popup==='report')setInclude(false);setPopup(null)}
  const startOver=()=>{
    reset();tableTicket.current++
    setSample(null);setPages(null);setSource(null);setTable('');setFilename('');setDraft('')
    setPending(false);setLoadingTable(false);setRejected(null);setPage(1)
  }
  const openList=()=>{setDraft(table);setPopup('list')}
  const canSample=sample&&!busy
  const labelPages=pages?t(pages.pages+' 页',pages.pages===1?'1 page':pages.pages+' pages'):''
  const fileDetail=source?(pending?t('正在解析…','Reading…'):pages?labelPages+' · '+(source.size<1048576?Math.ceil(source.size/1024)+' KiB':(source.size/1048576).toFixed(1)+' MiB'):t('无法读取，换一份文件','Cannot read. Choose a different file.')):t('最多 500 页 · 64 MiB','Up to 500 pages · 64 MiB')
  const listDetail=loadingTable?t('正在读取…','Reading…'):!filename?t('1–100 条网址 · UTF-8','1–100 URLs · UTF-8'):!rows.length?t('请检查清单','Review list'):t(rows.length+' 条 · '+(hasPages?'含页码':'无页码'),rows.length+(rows.length===1?' URL':' URLs')+' · '+(hasPages?'By page':'Counts only'))
  return <>
    <header class="header">
      <div class="brand"><Logo/>QRKiln <b>Proof</b></div>
      <nav>
        <button class="help" onClick={()=>setPopup('guide')} aria-label={t('使用指南','Guide')}><CircleHelp/><span>{t('使用指南','Guide')}</span></button>
        <button class="lang" onClick={()=>setZh(!zh)}>{t('EN','中文')}</button>
        {!isLocal?<a class="download" href={offlineUrl} {...external}><ArrowDownToLine/>{t('离线版','Get offline')}</a>:<span class="offline"><LockKeyhole/>{t('离线版','Offline')}</span>}
      </nav>
    </header>
    <div class={'desk'+(reading?' review-mode':'')}>
      <div class="controls">
        {reading?<IssueList reading={reading} t={t} chosen={chosen} choose={choose} back={()=>{reset();setPage(1)}} rows={rows}
          exportReport={()=>setPopup('report')} autoFix={sample==='galley'?()=>loadSample('fixed',true):undefined}/>:
          <section class="settings" aria-label={t('核对设置','Check settings')}>
            <p class="eyebrow"><span/>PDF &nbsp; / &nbsp; CSV</p>
            <h1>{t('印前对码','Check the final PDF')}</h1>
            <p class="intro">{t('对照清单逐页扫码，找到放错页、缺失和多出的二维码。','Compare a finished PDF with your URL list. Catch misplaced, missing and extra QR codes.')}</p>
            {sample&&!progress&&<button class="primary quick-run" disabled={!actionsEnabled} onClick={()=>void run()}><ScanLine/>{t('核对样书 8 页','Check the 8-page sample')} <ArrowRight/></button>}
            {sample?<div class="sample-line">
              <div class="switch">
                <button disabled={busy} aria-pressed={sample==='galley'} onClick={()=>loadSample('galley')}>{t('错版示例','Test copy')}</button>
                <button disabled={busy} aria-pressed={sample==='fixed'} onClick={()=>loadSample('fixed')}>{t('修正版','Corrected')}</button>
              </div>
              <button class="text" disabled={busy} onClick={startOver}>{t('换成我的文件','Use my files')} <ArrowRight/></button>
            </div>:<div class="sample-line">
              <button class="text" disabled={busy} onClick={()=>loadSample('galley')}><RotateCcw/>{t('载入样书','Load example')}</button>
              <button class="text" disabled={busy} onClick={startOver}><X/>{t('清空文件','Clear files')}</button>
            </div>}
            <div class="slot-head"><strong>{t('PDF 终稿','Print PDF')}</strong>
              {canSample&&<button class="text" onClick={()=>save(exampleFiles[sample],sample+'.pdf')}><Download/>{t('保存样书','Save sample')}</button>}</div>
            <FileSlot t={t} kind="pdf" name={source?.name} detail={fileDetail} onFile={selectPDF} disabled={busy}/>
            <div class="slot-head"><strong>{t('网址清单','URL list')}</strong>
              <button class="text" disabled={busy} onClick={openList}><SquarePen/>{t(table?'查看或编辑':'粘贴清单',table?'View or edit':'Paste list')}</button></div>
            <FileSlot t={t} kind="csv" name={filename} detail={listDetail} onFile={selectCSV} disabled={busy}/>
            <div class="compact-line">
              <label class="option"><input type="checkbox" disabled={busy} checked={quality==='fine'} onChange={e=>setQuality(e.currentTarget.checked?'fine':'normal')}/>{t('小码精细扫描','Fine scan for small codes')}</label>
              <span class="micro">{quality==='fine'?'216':'144'} ppi</span>
            </div>
            {rejected&&!loadingTable&&<div role="alert" class="error">
              {t('未导入新清单。','New list rejected. ')}{explain(rejected,t)}
              {table&&<div><button class="text" onClick={()=>setRejected(null)}>{t('继续用原清单','Keep previous list')}<Check/></button></div>}
            </div>}
            {(error||pdfError||table&&input.error)?<p role="alert" class="error">{explain(error||pdfError||input.error,t)}</p>:
            rows.length>0&&!hasPages?<p class="flag">{t('没有 page 列。仅核对内容及次数，不会发现互换。','Without page numbers, swaps cannot be detected.')}</p>:null}
            {progress?<div class="busy">
              <div class="line"><strong role="status">{t('正在核对第 '+progress.page+' / '+progress.pages+' 页','Checking page '+progress.page+' / '+progress.pages)}</strong>
                <button class="text" onClick={()=>running.current?.abort()}>{t('取消','Cancel')}</button></div>
              <progress max={progress.pages} value={progress.page-1} aria-label={t('整本进度','Scan progress')}/>
            </div>:<button class={'primary'+(sample?' full-run':'')} disabled={!actionsEnabled} onClick={()=>void run()}><ScanLine/>{t('核对全部页面','Check all pages')} <ArrowRight/></button>}
            {cancelled&&<p role="status" class="flag">{t('已取消，未生成部分报告。','Cancelled. No partial report was created.')}</p>}
            <p class="tiny">{isLocal?t('文件在本机处理，不会访问二维码中的网址。','Files stay on this device. No QR destinations are opened.'):t('在线版请用示例。含客户资料的文件请使用离线版。','Use public examples here. Keep client files in the offline edition.')}</p>
          </section>}
      </div>
      <Viewer t={t} pdf={pages} page={page} setPage={setPage} data={reading} chosen={chosen} choose={choose} busy={pending}
        notice={pending?t('正在打开终稿…','Opening the PDF…'):!pages?t('请在文件栏选择 PDF','Choose a PDF to start'):useNotice}/>
    </div>
    <footer>
      <span class="micro">QRKILN PROOF &nbsp; {releaseVersion}</span>
      <div class="actions">
        <a href={isLocal&&!inKit?home+'/tree/main/examples/press':'./press.html?lang='+(zh?'zh':'en')+'&from=workshop'} {...external}>{t('制作图书码','Make book codes')} <ArrowUpRight/></a>
        <a href={sponsor} {...external}><Heart/>{t('支持项目','Support')}</a>
        {!isLocal&&<a href="https://deed.page/privacy" {...external}>{t('托管说明','Hosting')}</a>}
      </div>
    </footer>

    {popup==='guide'&&<Panel title={t('使用指南','Review guide')} t={t} close={close}><Guide t={t}/></Panel>}
    {popup==='list'&&<Panel title={t('网址与页码','URLs and pages')} t={t} close={close}>
      <p class="detail">{t('第一张为第 1 页，封面也计入。可粘贴表格、单列网址或 Press 导出的索引。','Page 1 includes the cover. Paste a table, one URL per line or a Press index.')}</p>
      <div class="line editor-title"><label for="draft">page,url,label</label><button class="text" onClick={()=>setDraft('')}>{t('清空','Clear')}</button></div>
      <textarea id="draft" aria-label={t('清单原文','List text')} value={draft} disabled={busy} spellcheck={false}
        placeholder={'page,url,label\n1,https://example.org/01,Coast'} onInput={e=>setDraft(e.currentTarget.value)}></textarea>
      {edit.error?<p class="error" role="alert">{explain(edit.error,t)}</p>:<p class="detail">{t(edit.rows.length+' 条 · '+(edit.rows[0].page?'按页核对':'仅核对网址和次数'),edit.rows.length+' rows · '+(edit.rows[0].page?'Match by page':'Match counts only'))}</p>}
      {sample&&draft!==table&&<p class="flag">{t('修改后将移除样书，请另选对应的 PDF。','Changing the example list clears the book. Choose a matching PDF next.')}</p>}
      <div class="line edits">
        <button class="text" onClick={()=>save(csvBlob('\uFEFF'+exampleTable),'expected.csv')}><Download/>{t('示例 CSV','Sample CSV')}</button>
        <button class="primary" disabled={!!edit.error} onClick={()=>{if(draft!==table)changeTable(draft,'pasted.csv');else setRejected(null);close()}}>{t('使用清单','Use list')}<Check/></button>
      </div>
    </Panel>}
    {popup==='report'&&reading&&<Panel title={t('导出复核报告','Export review')} close={close} t={t}>
      <div class="instructions">
        <p>{t('页码按 PDF 页序编号。默认不含网址、标题和文件名。打印时关闭浏览器页眉和页脚，以免带出本地路径。','Reports use PDF page order and omit URLs, titles and filenames by default. Turn off print headers and footers to keep the local path private.')}</p>
        <button class="primary" onClick={()=>{
          save(new Blob([proofSheet(reading.check,zh?'zh':'en',reading.scan)],{type:'text/html;charset=utf-8'}),'QRKiln-review-'+(zh?'zh':'en')+'.html')
          setDropped(true)
        }}><Printer/>{t('可打印交接单 · HTML','Printable handoff · HTML')}<Download/></button>
        <button class="secondary" onClick={()=>{
          save(csvBlob(reportCsv(reading.check,include)),'QRKiln-review'+(include?'-with-urls':'')+'.csv')
          setDropped(true)
        }}><FileSpreadsheet/>{t('逐项报告 · CSV','Detailed report · CSV')}<Download/></button>
        <label class="option"><input type="checkbox" checked={include} onChange={e=>{setInclude(e.currentTarget.checked);setDropped(false)}}/>{t('在 CSV 中包含可导出的网址','Include eligible URLs in the CSV')}</label>
        {include&&<p class="flag">{t('可能含私人网址。无法安全写入表格的内容会留空。','May contain private links. Unsafe values are left blank.')}</p>}
        {dropped&&<p role="status" class="pass">{t('已请求下载。请在浏览器下载列表查看。','Download requested. Check your browser downloads.')}</p>}
        <div class="support">
          <h3><Heart/>{t('支持码窑项目','Support the project')}</h3>
          <p>{t('全部检查和报告免费。若它帮你避免了错印，可在 Royalty 选择一次性 5 美元或自定金额支持贡献者。平台另收手续费，付款前请核对总额。','All checks and reports are free. If Proof saved you a reprint, you can choose $5 one time or another amount for the contributor pool. Royalty adds a fee. Check your total before paying.')}</p>
          <a class="text" href={sponsor} {...external}>{t('自愿支持 QRKiln','Support QRKiln on Royalty')} <ArrowUpRight/></a>
        </div>
      </div>
    </Panel>}
  </>
}

const root=document.getElementById('proof')!
root.replaceChildren()
render(<Application/>,root)
