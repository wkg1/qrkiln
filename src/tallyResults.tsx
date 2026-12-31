import {useEffect,useMemo,useRef,useState} from 'preact/hooks'
import {ArrowLeft,ArrowRight,ChevronLeft,ChevronRight,CircleAlert,CircleCheck,Eye,EyeOff,Files,FileDown,Search,RotateCcw} from 'lucide-preact'
import type {T} from './proofCopy'
import {fineGroup,groupStatus} from './tallyCopy'
import {fileId,formatName} from './tallyJob'
import type {BatchAudit,Job,Options} from './tallyJob'
import type {TallyGroup} from './tallyTypes'
import type {Picked} from './tallyView'

function identity(group:TallyGroup,audit:BatchAudit){
  if(group.status==='unsupported')return ''
  if(group.row!=null)return audit.expected?.[group.row-1].code??''
  const loc=group.locations[0]
  return loc?audit.files[loc.file-1].scan?.hits[loc.hit-1].text??'':''
}

type ResultProps={
  t:T;job:Job;audit:BatchAudit;opts:Options;picked:Picked|null;select:(pick:Picked)=>void
  edit:()=>void;browse:()=>void;exportPanel:()=>void;retry:()=>void
}

export function CountResults({t,job,audit,opts,picked,select,edit,browse,exportPanel,retry}:ResultProps){
  const c=audit.check,hasList=c.mode==='manifest'
  const failures=c.files.filter(f=>f.failed).length
  const issues=c.groups.length-c.counts.match-c.counts.unique
  const [problems,setProblems]=useState(issues>0)
  const [visible,setVisible]=useState(!!job.sample)
  const [query,setQuery]=useState('')
  const [page,setPage]=useState(0)
  const empty=c.files.reduce((n,f)=>n+f.empty.length,0)
  const reduced=c.files.reduce((n,f)=>n+f.limited.length,0)
  const list=useRef<HTMLDivElement>(null)
  const selected=picked&&c.groups[picked.id-1]
  // B-20 comes from the public job plan. A customer order list cannot identify which copy is wrong.
  const fixtureGroup=job.sample==='stock'&&hasList&&opts.format==='Code128'&&c.complete?
    c.groups.find(g=>g.row===4&&g.status==='over'):undefined
  const fixturePos=fixtureGroup?.locations.findIndex(loc=>loc.file===2&&loc.hit===20&&audit.files[1].scan?.hits[19]?.text==='000418')??-1
  const batchSize=60
  const filtered=useMemo(()=>c.groups.filter(g=>
    (!problems||!fineGroup(g))&&(!query||identity(g,audit).includes(query))),[audit,problems,query])
  const pageCount=Math.ceil(filtered.length/batchSize)
  const shown=filtered.slice(page*batchSize,(page+1)*batchSize)
  useEffect(()=>{
    if(!selected)return
    const onlyIssues=problems&&!fineGroup(selected)
    const filter=query&&identity(selected,audit).includes(query)?query:''
    if(problems!==onlyIssues)setProblems(onlyIssues)
    if(query!==filter)setQuery(filter)
    // A preview click can clear both filters. Locate the item in the next
    // result set, not the list that was on screen before the click.
    const next=onlyIssues===problems&&filter===query?filtered:c.groups.filter(g=>
      (!onlyIssues||!fineGroup(g))&&(!filter||identity(g,audit).includes(filter)))
    setPage(Math.max(0,Math.floor(next.indexOf(selected)/batchSize)))
  },[picked])
  useEffect(()=>{
    const panel=list.current
    if(!panel)return
    const item=panel.querySelector<HTMLElement>('button[aria-current=true]')
    if(!item){panel.scrollTop=0;return}
    const b=item.getBoundingClientRect(),p=panel.getBoundingClientRect()
    if(b.bottom>p.bottom||b.top<p.top)panel.scrollTop+=b.top-p.top-10
  },[page,picked,problems,query])
  const title=!c.complete?t('整批尚未读完','Incomplete batch'):
    c.ok?(hasList?t('数量全部相符','Counts match'):t('未发现重复','No repeats found')):
    hasList&&(c.missing||c.excess)?t('数量有差异','Counts differ'):
    !hasList&&c.excess?t('发现重复码','Repeats found'):t('还需人工复核','Review needed')
  const metrics=hasList?
    [[t('共读到','Reads'),c.reads],[t('缺少','Short'),c.missing],[t('多出','Extra'),c.excess]] as const:
    [[t('共读到','Reads'),c.reads],[t('重复组','Groups'),c.counts.repeat],[t('多出','Repeats'),c.excess]] as const
  return <div class="tk-review">
    <div class="line">
      <button class="text" onClick={edit}><ArrowLeft/>{t('编辑整批','Edit batch')}</button>
      <button class="text" onClick={browse}><Files/>{t(c.files.length+' 份文件','Files ('+c.files.length+')')}{(failures+empty+reduced)>0&&<CircleAlert class="tk-alert"/>}</button>
    </div>
    <h1 tabIndex={-1} id="tk-heading" class={c.ok?'tk-safe':'tk-alert'}>
      {c.ok?<CircleCheck/>:<CircleAlert/>}{title}
    </h1>
    <p class="tk-sub">{formatName(opts.format)} · {t(c.pages+' 页',c.pages+(c.pages===1?' page':' pages'))} · {hasList?t('应交 '+c.expected+' 枚',c.expected+' ordered'):t('只查重复，无法发现漏码','Repeats only. Cannot find missing codes.')}</p>
    <div class="tk-metrics">{metrics.map(([label,value],i)=>
      <div key={label} class={i>0&&value?'tk-alert':''}><span>{label}</span><b>{value}</b></div>)}</div>
    {!c.complete&&<p class="error" role="alert">{t(failures+' 份未完成。统计仅含读完的文件，差额暂计。',failures+(failures===1?' file':' files')+' failed. Totals cover completed files only. Differences are provisional.')}</p>}
    {!!(empty+reduced)&&<button class="tk-warning" onClick={browse}>
      <CircleAlert/>{t('未读到 '+empty+' 页，降采样 '+reduced+' 页。查看页码',empty+(empty===1?' page':' pages')+' without reads, '+reduced+' reduced. See pages')}<ArrowRight/></button>}
    {!!c.unsupported&&<p class="flag">{t(c.unsupported+' 枚无法辨认，未计入多出数量。检查编码、间距或更换分辨率。',c.unsupported+(c.unsupported===1?' uncertain read':' uncertain reads')+' excluded from extras. Check encoding and gaps, or change resolution.')}</p>}
    <div class="tk-tabs">
      <button aria-pressed={problems} onClick={()=>{setProblems(true);setPage(0)}}>{t('异常','Issues')} {issues}</button>
      <button aria-pressed={!problems} onClick={()=>{setProblems(false);setPage(0)}}>{t('全部','All')} {c.groups.length}</button>
      <button class="text" aria-pressed={visible} onClick={()=>{setVisible(!visible);setQuery('');setPage(0)}}>
        {visible?<EyeOff/>:<Eye/>}{visible?t('隐藏原文','Hide codes'):t('显示原文','Show codes')}
      </button>
    </div>
    {visible&&<label class="tk-search"><Search/><input type="search" spellcheck={false} autoComplete="off" aria-label={t('搜索码值','Filter by code')}
      value={query} placeholder={t('按码值查找，区分大小写','Filter · case sensitive')} onInput={e=>{setQuery(e.currentTarget.value);setPage(0)}}/></label>}
    <div class="tk-rows" ref={list}>
      {!shown.length&&<p class="tk-sub">{query?t('没有搜索结果。','No codes match this search.'):t('本筛选下没有记录。','No codes in this view.')}</p>}
      {shown.map(g=>{
        const occurrence=g.id===picked?.id?picked.occurrence:0
        const first=g.locations[occurrence]
        const code=visible?identity(g,audit):''
        const label=g.row!=null?t('清单行 '+g.row,'Row '+g.row):t('组 '+g.id,'Group '+g.id)
        const location=first?fileId(first.file)+' · '+t('第 '+first.page+' 页','p. '+first.page):t('无对应位置','No location')
        return <button key={g.id} aria-current={g.id===picked?.id?'true':'false'}
          onClick={()=>select({id:g.id,occurrence})}>
          <span class={fineGroup(g)?'tk-safe':'tk-alert'}>{groupStatus(g.status,t)}</span>
          <span class="tk-identity"><bdi title={code||label}>{code||label}</bdi><small>{code?label+' · ':''}{location}</small></span>
          <span class="tk-ratio" title={hasList?t('读到 / 应交','Read / ordered'):t('读到','Read')}>{g.actual}{g.expected!==null?' / '+g.expected:''}</span>
          <ChevronRight/>
        </button>
      })}
    </div>
    {pageCount>1&&<div class="tk-paginate">
      <button class="icon" onClick={()=>setPage(page-1)} disabled={!page} aria-label={t('上一组结果','Previous results')}><ChevronLeft/></button>
      {page+1} / {pageCount}
      <button class="icon" onClick={()=>setPage(page+1)} disabled={page+1>=pageCount} aria-label={t('下一组结果','Next results')}><ChevronRight/></button>
    </div>}
    <p class="tk-sub">{hasList?t('右列为读到数 / 应交数。点选条目定位。','Read / ordered at right. Select a row to locate it.'):t('右列为读到次数。只比较解码内容。','Right column shows reads per code.')}</p>
    {fixtureGroup&&fixturePos>=0&&<button class="tk-warning" onClick={()=>select({id:fixtureGroup.id,occurrence:fixturePos})}>
      {t('按示例排版单，B-20 应是六角螺母。定位查看','Sample plan calls for a hex nut at B-20. Locate it')}<ArrowRight/>
    </button>}
    <button class="primary" onClick={exportPanel}><FileDown/>{t('导出核对单','Export report')}<ArrowRight/></button>
    {(job.sample==='trial'||job.sample==='stock'&&hasList)&&opts.format==='Code128'&&<button class="secondary" onClick={retry}><RotateCcw/>{t('再查修正版样稿','Recheck corrected set')}</button>}
    {!job.sample&&<p class="tk-sub">{t('按可见整页统计，可能包含裁切线外的码。请核对纸样，漏读不一定代表漏印。','Visible pages may include codes outside the trim. Check physical proofs. A missing read may still be printed.')}</p>}
  </div>
}
