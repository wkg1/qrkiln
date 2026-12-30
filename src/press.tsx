import {render} from 'preact'
import type {ComponentChildren} from 'preact'
import {useEffect,useMemo,useRef,useState} from 'preact/hooks'
import {ArrowDownToLine,ArrowRight,ArrowUpRight,BookOpen,Check,ChevronDown,ChevronLeft,ChevronRight,CircleAlert,CircleHelp,Download,FileArchive,FileCheck2,FileSpreadsheet,Globe2,Heart,ListOrdered,LoaderCircle,MonitorDown,Printer,ScanLine,ShieldCheck,SquarePen,Upload,X} from 'lucide-preact'
import {BatchError} from './batch'
import {bookCsv} from './pressExamples'
import {pressItems,PRESS_DEFAULTS,MIN_PITCH,PRESS_LIMIT,PressInputError,readPressFile} from './pressInput'
import {planPress} from './pressArt'
import {pressBundle,PressReadError} from './pressBundle'
import {browserPressScan} from './pressScan'
import {BookSpread,CodeImage} from './pressBook'
import type {PressLang,PressOptions,PressPlan} from './pressTypes'
import {version} from '../package.json'

type Translate=(zh:string,en:string)=>string
const home='https://github.com/wkg1/qrkiln'
const sponsor='https://app.royalty.dev/wkg1/qrkiln'
const standalone=home+'/releases/download/v'+version+'/QRKiln-'+version+'-press.html'
const external={target:'_blank',rel:'noopener noreferrer'}
const initial=new URLSearchParams(location.search)
const local=location.protocol==='file:'
const inKit=initial.get('from')==='workshop'
const proofLink=(lang:string)=>local&&!inKit?home+'/releases/download/v'+version+'/QRKiln-'+version+'-proof.html':'./proof.html?lang='+lang+'&from=workshop'
const numeric=(x:number)=>Number.isFinite(x)?String(x):''
const defaults=():PressLang=> initial.get('lang')==='zh'?'zh':initial.get('lang')==='en'?'en':navigator.language.toLowerCase().startsWith('zh')?'zh':'en'
const save=(data:Blob,name:string)=>{
  const url=URL.createObjectURL(data),a=document.createElement('a')
  a.href=url
  a.download=name
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),60000)
}

function errorText(e:unknown,t:Translate){
  if(e instanceof PressReadError)
    return t('第 '+e.row+' 件的 '+e.format.toUpperCase()+' 未通过回读。未打包，请增大边长、提高 PNG 精度或换用其他浏览器。',
      'The '+e.format.toUpperCase()+' for item '+e.row+' did not scan back. No ZIP created. Try larger artwork, higher PNG resolution or a different browser.')
  if(e instanceof BatchError || e instanceof PressInputError){
    const row=e.row?(e instanceof BatchError?t('表格第 '+e.row+' 行 · ','Line '+e.row+' · '):t('第 '+e.row+' 件 · ','Item '+e.row+' · ')):''
    const messages:Record<string,string>={
      empty:t('每行输入一个网址，也可以导入表格。','Enter a URL per line or import a file.'),
      tooMany:t('每批最多 100 行数据，请分批处理。','Split the list into batches of up to 100.'),
      csv:t('请检查双引号。单元格内的双引号要写两次。','Check double quotes. Double them inside a quoted field.'),
      columns:t('每行用同样的一到两列。网址含逗号时请加双引号。','Use one or two columns on every row. Quote URLs that contain commas.'),
      header:t('首行用 url,label 或 网址,标题。','Use url,label or label,url as the header.'),
      missingPayload:t('缺少网址。','The URL is missing.'),
      size:t('请使用不超过 256 KB 的 UTF-8 表格。','Use a UTF-8 file no larger than 256 KB.'),
      settings:t('边长范围 12 至 60 毫米，最多一位小数。','Choose 12 to 60 mm, with at most one decimal place.'),
      prefix:t('文件前缀用英文字母开头，最多 16 个字母、数字、下划线或连字符。','Start the prefix with a letter. Use up to 16 letters, digits, dashes or underscores.'),
      start:t('编号从 1 开始，整批最后一个编号不能超过 9999。','Use whole numbers. All item numbers must fit between 1 and 9999.'),
      url:t('须为 http:// 或 https:// 完整网址。检查空格、转义及登录信息。','Use a full http:// or https:// link. Check whitespace, escapes and embedded credentials.'),
      long:t('网址超过 512 个 UTF-8 字节。请缩短后重试。','Shorten this URL to 512 UTF-8 bytes or less.'),
      caption:t('标题须为一行可见文字，最多 96 个字符。','Use one line of up to 96 visible characters per caption.'),
      formula:t('标题不能以电子表格公式字符开头，如 =、+、- 或 @。','Avoid spreadsheet formula prefixes such as =, +, - or @ in a title.'),
      encoding:t('无法读取此文件，请从表格软件另存为 UTF-8 CSV。','Could not read this file. Save a UTF-8 CSV from your spreadsheet.')
    }
    return row+(messages[e.code]??t('请检查表格。','Review your list.'))
  }
  return t('本次未生成交付包。请检查网址，或缩小批量后重试。','No ZIP was created. Check the links or try a smaller batch.')
}

type Popup='guide'|'map'|'result'|'progress'
function Panel({title,children,close,t}:{title:string,children:ComponentChildren,close?:()=>void,t:Translate}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=ref.current
    const prev=document.body.style.overflow
    node?.showModal()
    document.body.style.overflow='hidden'
    return ()=>{node?.close();document.body.style.overflow=prev}
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close?.()}}
    onClick={e=>{if(e.target===ref.current)close?.()}}>
    <div class="sheet">
      <div class="sheet-head"><h2>{title}</h2>{close&&<button class="icon" aria-label={t('关闭','Close')} onClick={close}><X/></button>}</div>
      {children}
    </div>
  </dialog>
}
function Help({t}:{t:Translate}){
  return <div class="explain">
    <h3>{t('1　每个章节一行','1　One row per chapter')}</h3>
    <p>{t('使用 UTF-8 CSV 或制表符分隔的表格，最多 100 行数据。首行可写 url,label。也能直接粘贴一列完整网址。英文逗号出现在字段内时请将字段用双引号包住。单个网址限 512 个 UTF-8 字节。','Paste a column of links or import up to 100 rows of UTF-8 CSV or TSV. The optional header is url,label. Use double quotes around fields containing commas. Each URL may contain up to 512 UTF-8 bytes.')}</p>
    <pre>{'url,label\nhttps://example.org/a,'+t('潮线','The tide line')+'\nhttps://example.org/b,'+t('白塔','The white tower')}</pre>
    <p>{t('编号按数据行生成。承载相同网址的章节不会合并。示例网址是虚构的，不会播放音频。','Filenames follow row order. Repeated URLs stay separate. Sample links are fictional and do not play audio.')}</p>
    <h3>{t('2　按实际印刷尺寸放置','2　Set the final print size')}</h3>
    <p>{t('指定边长包含四边各 4 格的白边。整批图案使用同一二维码版本。纠错等级越高，用于恢复数据的空间通常越多，可能需要更大的印刷尺寸。选择 300 或 600 作为最低像素密度，软件会把每格像素数向上取整。','The requested width includes four white modules per side. Every code uses the same QR version. Higher error correction generally adds redundancy and can require larger artwork. PNG resolution rounds up to a whole number of pixels per module.')}</p>
    <h3>{t('3　核对内容与印刷效果','3　Check the links and the printed copy')}</h3>
    <p>{t('程序分别解码导出的 PNG 和 SVG 并与原网址逐字节比对。它不打开网页，不能确认落地内容或实物能否扫描。请逐项复核可信的链接，在实际尺寸下试印并用手机核对，在 manual-review.csv 记录结果。','Press decodes each finished PNG and SVG and compares the bytes with the source URL. It never opens a page. Verify each trusted destination, print at 100% and scan the final layout with a phone. Record findings in manual-review.csv.')}</p>
    <p>{t('请留意 index.csv 中的完整链接和标题，以及图案可被读取的内容。工作台不保存你的编辑，关闭前请先导出。','Check who can access the full links and captions in index.csv and the information encoded in the images. Edits are not saved between sessions.')}</p>
    <p><a href={home} {...external}>{t('项目源码与许可','Source and license')} ↗</a>　<a href={sponsor} {...external}>{t('自愿支持项目','Fund the project')} ↗</a></p>
  </div>
}
function Rows({p,selected,pick,t}:{p:PressPlan,selected:number,pick:(v:number)=>void,t:Translate}){
  const [q,setQ]=useState('')
  const filtered=p.codes.filter(({item:i})=>[i.label,i.url,i.stem].some(a=>a.toLowerCase().includes(q.toLowerCase())))
  return <>
    <input class="search" placeholder={t('搜索编号、标题或网址','Find a filename, title or URL')} aria-label={t('查找章节','Find a chapter')} value={q} onInput={e=>setQ(e.currentTarget.value)} autoComplete="off" spellcheck={false}/>
    <div class="rows">
      {!filtered.length&&<p>{t('无匹配项。','No matching entries.')}</p>}
      {filtered.map(({item:i})=><button class={selected===i.row-1?'chosen':''} key={i.row} onClick={()=>pick(i.row-1)}>
        <span class="mono">{i.stem}</span><b dir="auto">{i.label||'—'}</b>
        <span class="row-url">{i.url}</span>
        {i.firstRow&&<em>{t('与第 '+i.firstRow+' 件相同','Same link as item '+i.firstRow)}</em>}
      </button>)}
    </div>
  </>
}
function Press(){
  const [lang,setLang]=useState<PressLang>(defaults)
  const zh=lang==='zh',t:Translate=(cn,en)=>zh?cn:en
  const [user,setUser]=useState('')
  const [sample,setSample]=useState(true)
  const raw=sample?bookCsv(lang).replace(/^\uFEFF/,'').replaceAll('\r\n','\n'):user
  const [opts,setOpts]=useState<PressOptions>(PRESS_DEFAULTS)
  const [row,setRow]=useState(0)
  const [page,setPage]=useState<'book'|'files'>('book')
  const [popup,setPopup]=useState<Popup>()
  const [progress,setProgress]=useState(0)
  const [fault,setFault]=useState<unknown>()
  const [ready,setReady]=useState<Blob>()
  const [saved,setSaved]=useState(false)
  const [consent,setConsent]=useState(false)
  const [details,setDetails]=useState(false)
  const reader=useRef<HTMLInputElement>(null)
  const edit=useRef<HTMLTextAreaElement>(null)
  const job=useRef<AbortController|null>(null)
  const [reading,setReading]=useState(false)
  const busy=popup==='progress'||reading
  const source=useMemo(()=>({raw,opts}),[raw,opts])
  const [accepted,setAccepted]=useState(source)
  const changing=source!==accepted
  useEffect(()=>{
    if(!changing)return
    const handle=window.setTimeout(()=>setAccepted(source),155)
    return ()=>window.clearTimeout(handle)
  },[source])
  useEffect(()=>{
    document.documentElement.lang=zh?'zh-CN':'en'
    document.title=t('码窑 Press · 批量制作图书二维码和印刷校样','QRKiln Press · Batch QR artwork for books')
  },[lang])
  const {plan,error}=useMemo(()=>{
    try{return {plan:planPress(pressItems(accepted.raw,accepted.opts),accepted.opts)}}
    catch(error){return {error}}
  },[accepted])
  const p=changing?undefined:plan
  const count=p?.codes.length??0
  const current=Math.max(0,Math.min(row,count-1))
  const code=p?.codes[current]
  const repeats=p?.codes.filter(c=>c.item.firstRow)??[]
  const small=p&&p.grid.pitch<MIN_PITCH
  const review=!!(small||repeats.length)
  function reset(){setFault(undefined);setConsent(false);setReady(undefined);setSaved(false)}
  const update=(partial:Partial<PressOptions>)=>{reset();setOpts(prev=>({...prev,...partial}))}
  function input(v:string){reset();setUser(v);setSample(false);setRow(0)}
  function toggle(){
    reset()
    setRow(0)
    setSample(!sample)
    if(sample)requestAnimationFrame(()=>edit.current?.focus())
  }
  function switchLang(){
    setFault(undefined);setReady(undefined);setSaved(false)
    setLang(zh?'en':'zh')
  }
  const issue=fault??(!changing?error:undefined)
  const err=issue?errorText(issue,t):''
  const settingsFault=issue instanceof PressInputError&&['prefix','start','settings'].includes(issue.code)
  async function importTable(file?:File){
    if(!file||busy)return
    setReading(true)
    try{
      if(file.size>PRESS_LIMIT)throw new PressInputError('size')
      input(readPressFile(new Uint8Array(await file.arrayBuffer())))
    }catch(e){setFault(e instanceof PressInputError?e:new PressInputError('encoding'))}
    finally{setReading(false)}
  }
  async function build(){
    if(!p||busy||job.current||issue||review&&!consent)return
    if(ready){setPopup('result');return}
    setPopup('progress')
    setProgress(0)
    const controller=new AbortController()
    job.current=controller
    try{
      await document.fonts?.ready
      const data=await pressBundle(p,opts.paper,lang,browserPressScan(),setProgress,controller.signal)
      controller.signal.throwIfAborted()
      setReady(new Blob([new Uint8Array(data)],{type:'application/zip'}))
      setPopup('result')
    }catch(e){
      setPopup(undefined)
      if(!controller.signal.aborted)setFault(e)
    }finally{job.current=null}
  }
  const close=()=>setPopup(undefined)
  function move(diff:number){if(count)setRow((current+diff+count)%count)}
  const quick=(d:number)=><button class="icon" aria-label={d>0?t('下一章','Next chapter'):t('上一章','Previous chapter')} disabled={count<2} onClick={()=>move(d)}>{d>0?<ChevronRight/>:<ChevronLeft/>}</button>

  return <>
    <header class="topbar">
      <div class="wordmark"><svg aria-hidden="true" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#ffce35"/><path fill="currentColor" fill-rule="evenodd" d="M8 8h11v11H8zm3 3v5h5v-5zM21 8h11v11H21zm3 3v5h5v-5zM8 21h11v11H8zm3 3v5h5v-5zM21 21h4v4h-4zM28 21h4v7h-4zm-7 7h7v4h-7z"/></svg>
        <b>QRKiln</b><i/><span>Press</span>
      </div>
      <nav>
        <button onClick={()=>setPopup('guide')} title={t('使用指南','Guide')} aria-label={t('使用指南','Guide')}><CircleHelp/><span>{t('使用指南','Guide')}</span></button>
        <button class="lang" onClick={switchLang}><Globe2/>{t('EN','中文')}</button>
        {local?<a href={home} {...external} class="get"><ArrowUpRight/>{t('源码','Source')}</a>:<a class="get" href={standalone} {...external} aria-label={t('下载离线版','Download offline')}><MonitorDown/><span>{t('下载离线版','Get offline')}</span></a>}
      </nav>
    </header>
    <div class="desk">
      <section class="controls" aria-label={t('印刷设置','Print setup')}>
        <div class="headline">
          <h1>{t('图书二维码','Book QR codes')}</h1>
          <p>{t('根据章节链接，导出配套的 SVG、PNG 和印刷校样。','Turn chapter links into numbered SVGs, PNGs and a print proof.')}</p>
        </div>
        <section class="source">
          <div class="line-head"><label for="urls">{t('章节链接','Chapter links')}</label>
            <button onClick={()=>reader.current?.click()} disabled={busy}><Upload/>{t('导入 CSV','Import CSV')}</button>
          </div>
          <input type="file" accept=".csv,.tsv,.txt,text/plain,text/csv" ref={reader} hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';void importTable(f)}}/>
          <div class={'paste-box'+(err&&!settingsFault?' invalid':'')}>
            <textarea id="urls" ref={edit} value={raw} rows={5} autoCapitalize="off" autoComplete="off" spellcheck={false} disabled={busy}
              placeholder={'url,label\nhttps://example.org/a,'+t('第一章','Chapter 1')} aria-describedby="source-note"
              onInput={e=>input(e.currentTarget.value)}
              onDragOver={e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()}}
              onDrop={e=>{const f=e.dataTransfer?.files[0];if(f){e.preventDefault();void importTable(f)}}}/>
            <div class="source-note" id="source-note">
              <button type="button" onClick={toggle} disabled={busy}>{sample?<SquarePen/>:<BookOpen/>}{sample?(user?t('返回我的表格','My list'):t('换成我的链接','Use my links')):t('查看示例','View sample')}</button>
              <button class="template" onClick={()=>save(new Blob([bookCsv(lang,3)],{type:'text/csv;charset=utf-8'}),'template.csv')}><ArrowDownToLine/>{t('模板','Template')}</button>
            </div>
          </div>
          {issue&&!settingsFault?<div class="alert" role="alert"><CircleAlert/><div>{err}{!!fault&&<button class="under" onClick={()=>setFault(undefined)}>{t('知道了','Dismiss')}</button>}</div></div>:
            <div class="data-status" aria-live="polite">
              <span>{changing?t('读取中…','Reading…'):p?<><Check/>{t(count+' 条链接',''+count+(count===1?' link':' links'))}</>:null}
              {sample&&<i>{t('虚构示例','Sample data')}</i>}</span>
              <button class="under" disabled={!p} onClick={()=>setPopup('map')}>{t('逐项查看','View index')} <ArrowRight/></button>
            </div>}
        </section>
        <div class="settings">
          <div class="field"><label for="print-mm">{t('成品边长','Print width')}</label><div class="unit">
            <input id="print-mm" type="number" value={numeric(opts.mm)} min="12" max="60" step=".1" inputMode="decimal" onInput={e=>update({mm:e.currentTarget.valueAsNumber})}/><span>mm</span></div>
          </div>
          <div class="field"><label for="ecc">{t('纠错等级','Correction')}</label><div class="select-box">
            <select id="ecc" value={opts.level} onChange={e=>update({level:e.currentTarget.value as PressOptions['level']})}>
              <option value="M">{t('M · 中','M · Medium')}</option><option value="Q">{t('Q · 较高','Q · Quartile')}</option><option value="H">{t('H · 高','H · High')}</option>
            </select><ChevronDown/></div>
          </div>
        </div>
        <button class="more" aria-expanded={details} aria-controls="extra" onClick={()=>setDetails(!details)}>
          <span>{t('文件设置','File settings')}</span><span class="mono">{opts.dpi} ppi · {opts.paper==='a4'?'A4':'Letter'}<ChevronDown/></span>
        </button>
        <div id="extra" hidden={!details}>
          <div class="settings">
            <div class="field"><label for="stem">{t('文件名前缀','Filename prefix')}</label>
              <input id="stem" type="text" value={opts.prefix} maxLength={16} onInput={e=>update({prefix:e.currentTarget.value})} spellcheck={false} autoCapitalize="off"/>
            </div>
            <div class="field"><label for="start">{t('起始编号','Start number')}</label>
              <input id="start" type="number" inputMode="numeric" value={numeric(opts.start)} min={1} max={9999} onInput={e=>update({start:e.currentTarget.valueAsNumber})}/>
            </div>
            <div class="field"><label for="res">{t('PNG 最低精度','PNG minimum')}</label><div class="select-box">
              <select id="res" value={String(opts.dpi)} onChange={e=>update({dpi:Number(e.currentTarget.value) as 300|600})}><option value="300">300 ppi</option><option value="600">600 ppi</option></select><ChevronDown/></div>
            </div>
            <div class="field"><label for="paper">{t('校样纸张','Proof sheet')}</label><div class="select-box">
              <select id="paper" value={opts.paper} onChange={e=>update({paper:e.currentTarget.value as 'a4'|'letter'})}><option value="a4">A4</option><option value="letter">US Letter</option></select><ChevronDown/></div>
            </div>
          </div>
        </div>
        {settingsFault&&<div class="alert" role="alert"><CircleAlert/>{err}</div>}
        {review&&<div class="caution">
          {small&&<p>{t('每格仅 '+p!.grid.pitch.toFixed(3)+' mm。建议增大边长并试印。','Small modules at '+p!.grid.pitch.toFixed(3)+' mm. Consider a larger size and print a test.')}</p>}
          {!!repeats.length&&<p>{t(repeats.length+' 条网址与前面的条目相同。','Repeated links in '+repeats.length+(repeats.length===1?' row.':' rows.'))} <button class="under" onClick={()=>setPopup('map')}>{t('核对','Review')}</button></p>}
          <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.currentTarget.checked)}/>{t('已检查，保留全部数据和所选尺寸','Keep all rows and this print size')}</label>
        </div>}
        <div class="action">
          <button class="primary" onClick={build} disabled={!p||busy||!!issue||review&&!consent}>
            {ready?<Download/>:<ScanLine/>}{ready?t('下载交付包','Get the ZIP'):t('核对并打包','Check & package')}<ArrowRight/>
          </button>
          <p><ShieldCheck/>{local?t('离线处理，链接索引包含完整网址。','Offline. The index includes full URLs.'):t('在线版请只用样例，客户资料请用离线版。','Use sample data here. Work offline with client links.')}</p>
        </div>
      </section>
      <section class="stage" aria-label={t('章节预览','Chapter preview')}>
        <div class="stage-top">
          <div class="tabs"><button aria-pressed={page==='book'} onClick={()=>setPage('book')}><BookOpen/>{t('书页','Book')}</button><button aria-pressed={page==='files'} onClick={()=>setPage('files')}><ScanLine/>{t('原图','Artwork')}</button></div>
          <div class="pager">{quick(-1)}<button class="page-no mono" disabled={!p} onClick={()=>setPopup('map')} aria-label={t('查看编号','Browse numbers')}>{p?String(current+1).padStart(2,'0'):'–'} <em>/</em> {count||'–'}</button>{quick(1)}</div>
        </div>
        <div class={'render'+(changing?' waiting':'')}>
          {plan?<>{page==='book'?<BookSpread code={plan.codes[Math.min(row,plan.codes.length-1)]!} grid={plan.grid} lang={lang} isSample={sample}/>:
            <div class="artboard"><div class="code-only"><CodeImage code={plan.codes[Math.min(row,plan.codes.length-1)]!} grid={plan.grid}/><div class="measure mono"><i/>{plan.grid.mm} mm<i/></div></div>
              <p class="mono">V{plan.grid.version} · {plan.grid.level}　/　{plan.grid.pixels} × {plan.grid.pixels} px　/　{plan.grid.effectiveDpi.toFixed(1)} ppi</p>
              <p>{t('每格 '+plan.grid.pitch.toFixed(3)+' mm，含四边各 4 格白边。',plan.grid.pitch.toFixed(3)+' mm per module. Includes four white modules per side.')}</p>
            </div>}</>:
            <div class="blank"><FileSpreadsheet/><strong>{t('等待有效链接','Add your links')}</strong><span>{t('每行一个网址，最多 100 行','One URL per line, up to 100')}</span></div>}
        </div>
        {p&&code?<div class="summary">
          <div class="filebase"><b class="mono">{code.item.stem}</b><span>SVG</span><span>PNG</span></div>
          <span class="destination" dir="ltr" title={code.item.url}>{code.item.url}</span>
          <div class="summary-tip">{page==='book'?t('书页仅作摆放示意','Layout illustration only'):t('已含白边','White margin included')}</div>
        </div>:<div class="summary"/>}
      </section>
    </div>
    <footer><div><span class="mono">QRKiln Press {version}</span><i>·</i>MIT</div>
      <div><a href={inKit?'./studio.html?template=tables&lang='+lang+'&from=workshop':home} {...external}>{t('制作二维码牌','3D tags')} <ArrowUpRight/></a>
        <a href={sponsor} {...external}><Heart/>{t('支持项目','Support')}</a>
        {!local&&location.hostname.endsWith('.deed.page')&&<a href="https://deed.page/privacy" {...external}>{t('托管说明','Hosting')}</a>}
      </div>
    </footer>
    {popup==='guide'&&<Panel t={t} close={close} title={t('图书二维码指南','Preparing your artwork')}><Help t={t}/></Panel>}
    {popup==='map'&&p&&<Panel t={t} close={close} title={t('文件索引 · '+count,'File index · '+count)}><Rows p={p} t={t} selected={current} pick={i=>{setRow(i);close()}}/></Panel>}
    {popup==='progress'&&<Panel t={t} title={t('逐张核对成品','Checking final artwork')}>
      <div class="progress"><div><LoaderCircle/><span class="mono">{progress} / {count*2}</span></div>
        <progress aria-label={t('核对进度','Scan progress')} max={count*2} value={progress}/>
        <p aria-live="polite">{progress<count*2?t('正在解码 SVG 和 PNG。不会打开网址。','Decoding the SVGs and PNGs without opening the links.'):t('正在整理核对单…','Assembling the print proof…')}</p>
        <button class="soft" onClick={()=>job.current?.abort()}>{t('取消','Cancel')}</button>
      </div>
    </Panel>}
    {popup==='result'&&p&&ready&&<Panel t={t} close={close} title={t('交付包已备好','Your print kit is ready')}>
      <div class="result">
        <div class="match"><FileCheck2/><div><b>{t(count*2+' 张图案全部匹配','All '+count*2+' graphics matched')}</b>
          <p>{t(count+' 组 SVG 和 PNG 与原表网址逐字节一致。',count+' SVG and PNG pairs matched the original URL bytes.')}</p></div>
        </div>
        <ul>
          <li><FileArchive/>{t('已编号的 SVG 和 PNG 及完整网址索引','Numbered SVGs and PNGs with a full URL index')}</li>
          <li><Printer/>{(opts.paper==='a4'?'A4':'US Letter')+t(' 实尺寸校样和 20 mm 标尺',' proof with a 20 mm scale')}</li>
          <li><ListOrdered/>{t('数字检查报告及空白人工核对表','Scan report and a blank manual checklist')}</li>
        </ul>
        <p>{t('程序没有打开网址。请核实链接内容，并按实际尺寸试印、扫码。','Destinations were not opened. Review their content, print at actual size and scan by phone.')}</p>
        <button class="primary" onClick={()=>{save(ready,'press-'+opts.prefix+'-'+count+'.zip');setSaved(true)}}><Download/>{t(saved?'再次下载':'下载 ZIP',saved?'Download again':'Download ZIP')}<span class="mono">{Math.ceil(ready.size/1024)} KB</span></button>
        <p class="proof-next"><a class="under" href={proofLink(lang)} {...external}>{local&&!inKit?t('下载印前对码工具','Get the offline PDF checker'):t('检查排版后的 PDF','Check the final layout PDF')} ↗</a></p>
        <div class="fund">
          <span><Heart/>{t('省下了排版时间？','Saved time on a job?')}</span>
          <p>{t('可自愿选择一次性 5 美元或自定金额支持贡献者。Royalty 另收手续费，结账时请核对总额。所有功能均免费。','Choose $5 one time or your own amount to support the contributor pool. Royalty adds a fee at checkout. All exports are free.')}</p>
          <a class="under" href={sponsor} {...external}>{t('去 Royalty 支持项目','Support QRKiln on Royalty')} ↗</a>
        </div>
      </div>
    </Panel>}
  </>
}

const root=document.getElementById('press')!
root.replaceChildren()
render(<Press/>,root)
