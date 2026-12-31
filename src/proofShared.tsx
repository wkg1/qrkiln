import type {ComponentChildren} from 'preact'
import {useEffect,useRef,useState} from 'preact/hooks'
import {ArrowDownToLine,ArrowUpRight,CircleHelp,FileSpreadsheet,FileText,Heart,LockKeyhole,Repeat2,Upload,X} from 'lucide-preact'
import {releaseVersion} from 'proof:assets'
import type {T} from './proofCopy'

const home='https://github.com/wkg1/qrkiln'
const sponsor='https://app.royalty.dev/wkg1/qrkiln'
const offlineUrl=home+'/releases/download/v'+releaseVersion+'/QRKiln-'+releaseVersion+'-proof.html'
export const isLocal=location.protocol==='file:'
const inKit=new URLSearchParams(location.search).get('from')==='workshop'
const external={target:'_blank',rel:'noopener noreferrer'}

export function save(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30_000)
}
export const csvBlob=(v:string)=>new Blob([v],{type:'text/csv;charset=utf-8'})

function Logo(){
  return <svg viewBox="0 0 36 36" width="34" height="34" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="34" height="34" rx="7" fill="#ffcb3a"/>
    <path d="M7 7H28V11H11V28H7ZM15 15H21V21H15ZM25 15H29V29H15V25H25Z" fill="currentColor"/>
  </svg>
}

export function Panel({t,title,close,children}:{t:T;title:string;close:()=>void;children:ComponentChildren}){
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

export function FileSlot({t,kind,name,detail,onFile,disabled=false,actionLabel}:{t:T;actionLabel?:string;kind:'pdf'|'csv';name?:string;detail:string;onFile:(file:File)=>void;disabled?:boolean}){
  const button=useRef<HTMLInputElement>(null)
  const [over,setOver]=useState(false)
  const pdf=kind==='pdf',action=actionLabel??(pdf?t('选择 PDF 终稿','Choose PDF'):t('选择 CSV 清单','Choose CSV'))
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

export function ProofHeader({t,zh,setZh,openGuide}:{t:T;zh:boolean;setZh:(v:boolean)=>void;openGuide:()=>void}){
  return (
    <header class="header">
      <div class="brand"><Logo/>QRKiln <b>Proof</b></div>
      <nav>
        <button class="help" onClick={openGuide} aria-label={t('使用指南','Guide')}><CircleHelp/><span>{t('使用指南','Guide')}</span></button>
        <button class="lang" onClick={()=>setZh(!zh)}>{t('EN','中文')}</button>
        {!isLocal?<a class="download" href={offlineUrl} {...external}><ArrowDownToLine/>{t('离线版','Get offline')}</a>:<span class="offline"><LockKeyhole/>{t('离线版','Offline')}</span>}
      </nav>
    </header>
  )
}

export function ProofFooter({t,zh}:{t:T;zh:boolean}){
  return (
    <footer>
      <span class="micro">QRKILN PROOF &nbsp; {releaseVersion}</span>
      <div class="actions">
        <a href={isLocal&&!inKit?home+'/tree/main/examples/press':'./press.html?lang='+(zh?'zh':'en')+'&from=workshop'} {...external}>{t('制作图书码','Make book codes')} <ArrowUpRight/></a>
        <a href={sponsor} {...external}><Heart/>{t('支持项目','Support')}</a>
        {!isLocal&&location.hostname.endsWith('.deed.page')&&<a href="https://deed.page/privacy" {...external}>{t('托管说明','Hosting')}</a>}
      </div>
    </footer>
  )
}

export function ProofSupport({t}:{t:T}){
  return (
  <div class="support">
    <h3><Heart/>{t('支持码窑项目','Support the project')}</h3>
    <p>{t('全部检查和报告免费。若它帮你避免了错印，可在 Royalty 选择一次性 5 美元或自定金额支持贡献者。平台另收手续费，付款前请核对总额。','All checks and reports are free. If Proof saved you a reprint, you can choose $5 one time or another amount for the contributor pool. Royalty adds a fee. Check your total before paying.')}</p>
    <a class="text" href={sponsor} {...external}>{t('自愿支持 QRKiln','Support QRKiln on Royalty')} <ArrowUpRight/></a>
  </div>
  )
}

export function LicenseLinks({t}:{t:T}){
  return <div class="actions"><a class="text" href={home} {...external}>{t('开源项目','Source')} <ArrowUpRight/></a>
      <button class="text" onClick={()=>save(new Blob([document.getElementById('proof-licenses')?.textContent||''],{type:'text/plain;charset=utf-8'}),'QRKiln-Proof-notices.txt')}>{t('软件许可','Licenses')} <ArrowDownToLine/></button></div>
}

export type ProofMode='list'|'compare'|'tally'
export type ProofProps={zh:boolean;setZh:(v:boolean)=>void;switchMode:(mode:ProofMode)=>void}
export function ModeSwitch({t,mode,busy,edited,onChange}:{t:T;mode:ProofMode;busy:boolean;edited:boolean;onChange:(to:ProofMode)=>void}){
  const [destination,setDestination]=useState<ProofMode|null>(null)
  function change(to:ProofMode){
    if(to===mode||busy)return
    if(edited)setDestination(to)
    else onChange(to)
  }
  return <>
    <div class="mode-switch" role="group" aria-label={t('对照方式','Comparison method')}>
      <button disabled={busy} aria-pressed={mode==='list'} onClick={()=>change('list')}>{t('对照清单','Check a list')}</button>
      <button disabled={busy} aria-pressed={mode==='compare'} onClick={()=>change('compare')}>{t('对比两份 PDF','Compare PDFs')}</button>
      <button disabled={busy} aria-pressed={mode==='tally'} onClick={()=>change('tally')}>{t('批量对账','Batch counts')}</button>
    </div>
    {destination&&<Panel t={t} title={t('切换核对方式','Switch comparison method')} close={()=>setDestination(null)}>
      <div class="instructions">
        <p>{t('切换会清空此窗口中的文件和已粘贴的清单。磁盘上的原文件不会改变。','Switching clears the selected files and pasted data from this window. Your original files stay on disk.')}</p>
        <button class="primary" onClick={()=>onChange(destination)}>{t('清空并切换','Clear and switch')}</button>
        <button class="secondary" onClick={()=>setDestination(null)}>{t('保留当前内容','Stay here')}</button>
      </div>
    </Panel>}
  </>
}
