import {useRef, useState} from 'preact/hooks'
import {Link2,Wifi,Type,Eye,EyeOff,FileUp,Download,Hash,Table2,LockKeyhole,Info} from 'lucide-preact'
import {appUrl,useCopy} from './locale'
import {linkValue,wifiValue} from './plan'
import {parseList,series} from './batch'
import {IconButton,NumberBox} from './ui'
import {saveFile} from './output'
import type {Job} from './types'

export interface Single {
  type:'link'|'wifi'|'text'
  link:string
  label:string
  text:string
  network:string
  password:string
  open:boolean
  hidden:boolean
}
export interface Multiple {
  mode:'list'|'series'
  raw:string
  pattern:string
  caption:string
  start:number
  qty:number
  pad:number
}
export const example:Single={type:'link',link:appUrl,label:'STUDIO 08',text:'',network:'',password:'',open:false,hidden:false}
const starter='url,label\nhttps://example.com/menu?t=01,TABLE 01\nhttps://example.com/menu?t=02,TABLE 02\nhttps://example.com/menu?t=03,TABLE 03'
export const groupExample:Multiple={mode:'list',raw:starter,pattern:'https://example.com/menu?t={n}',caption:'TABLE {n}',start:1,qty:12,pad:2}
export function singleJob(v:Single):Job {
  return {label:v.label,payload:v.type==='link'?linkValue(v.link):v.type==='wifi'?wifiValue(v.network,v.password,v.open,v.hidden):v.text}
}
export function batchJobs(v:Multiple) {
  return v.mode==='list'?parseList(v.raw):series(v.pattern,v.caption,v.start,v.qty,v.pad)
}

type InputProps<T>={value:T,patch:(fields:Partial<T>)=>void}
export function SingleInput({value:v,patch}:InputProps<Single>){
  const [show,reveal]=useState(false)
  const t=useCopy()
  return <div class="form-group content-group">
    <h3>{t('二维码内容','QR content')}</h3>
    <div class="switch content-tabs">
      {([['link',Link2,t('链接','URL')],['wifi',Wifi,'Wi-Fi'],['text',Type,t('文本','Text')]] as const).map(([key,Icon,name])=>
        <button key={key} aria-pressed={v.type===key} onClick={()=>{patch({type:key});reveal(false)}}><Icon/>{name}</button>)}
    </div>
    {v.type==='link'?
      <input type="url" aria-label={t('目标网址','Destination URL')} placeholder="https://example.com" value={v.link} autoComplete="off" spellcheck={false}
        onInput={e=>patch({link:e.currentTarget.value})}
        onBlur={e=>{
          const x=e.currentTarget.value.trim()
          if(/^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?:[:/?#]|$)/u.test(x))patch({link:'https://'+x})
        }}/>:
      v.type==='text'?<textarea rows={3} autoComplete="off" spellcheck={false} aria-label={t('二维码文本','QR text')} placeholder={t('输入编号、联系方式或任意文字','ID, contact details or any text')} value={v.text}
        onInput={e=>patch({text:e.currentTarget.value})}/>:
      <div class="wifi-inputs">
        <input placeholder={t('网络名称 (SSID)','Network name (SSID)')} aria-label={t('网络名称','Network name')} value={v.network} autoComplete="off" spellcheck={false} onInput={e=>patch({network:e.currentTarget.value})}/>
        {!v.open&&<div class="password-field">
          <input {...(show?{type:'text' as const}:{type:'password' as const})} value={v.password} autoComplete="new-password" placeholder={t('Wi-Fi 密码','Wi-Fi password')} aria-label={t('Wi-Fi 密码','Wi-Fi password')} onInput={e=>patch({password:e.currentTarget.value})}/>
          <IconButton label={show?t('隐藏密码','Hide password'):t('显示密码','Show password')} action={()=>reveal(!show)} small>{show?<EyeOff/>:<Eye/>}</IconButton>
        </div>}
        <div class="checks-row">
          <label><input type="checkbox" checked={v.open} onChange={e=>patch({open:e.currentTarget.checked,password:''})}/>{t('开放网络','Open network')}</label>
          <label><input type="checkbox" checked={v.hidden} onChange={e=>patch({hidden:e.currentTarget.checked})}/>{t('隐藏网络','Hidden SSID')}</label>
        </div>
        {(v.network==='Example Guest'||v.password==='example-only')&&<p class="note"><Info/><span>{t('示例网络，请替换网络名称和密码。','Demo network. Replace the name and password.')}</span></p>}
        <p class="note"><LockKeyhole/><span>{t('仅在本机生成。拿到二维码的人可以读出网络信息，请使用访客网络。','Generated locally. Anyone with the code can recover the network details. Use a guest network.')}</span></p>
      </div>}
    <div class="caption-field">
      <label for="caption">{t('牌面文字','Caption')}<span>{t('选填','Optional')}</span></label>
      <div class="count-input"><input id="caption" placeholder={t('例：工作室 08','e.g. STUDIO 08')} value={v.label} autoComplete="off" maxLength={64} onInput={e=>patch({label:e.currentTarget.value})}/>
        <span class={Array.from(v.label).length>32?'over':''}>{Array.from(v.label).length}/32</span>
      </div>
    </div>
  </div>
}

export function BatchInput({value:v,patch,count}:InputProps<Multiple>&{count:number}){
  const t=useCopy(),file=useRef<HTMLInputElement>(null)
  const [err,bad]=useState(false)
  async function importFile(f:File|undefined) {
    if(!f)return
    try{
      if(f.size>280000)throw Error()
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
      patch({raw})
      bad(false)
    }catch{bad(true)}
  }
  return <div class="form-group content-group">
    <div class="row"><h3>{t('批量内容','Batch content')}</h3><span class="meta">{count} / 100 {t('件','tags')}</span></div>
    <div class="switch content-tabs">
      <button aria-pressed={v.mode==='list'} onClick={()=>patch({mode:'list'})}><Table2/>{t('导入列表','CSV / list')}</button>
      <button aria-pressed={v.mode==='series'} onClick={()=>patch({mode:'series'})}><Hash/>{t('连续编号','Series')}</button>
    </div>
    {v.mode==='list'?<>
      <textarea class="bulk-data" spellcheck={false} rows={4} value={v.raw} autoComplete="off" placeholder={starter} aria-label={t('批量列表','Batch list')}
        onInput={e=>{patch({raw:e.currentTarget.value});bad(false)}} onDragOver={e=>e.preventDefault()}
        onDrop={e=>{e.preventDefault();importFile(e.dataTransfer?.files[0])}}/>
      <div class="row file-buttons">
        <input ref={file} hidden type="file" accept=".csv,.tsv,.txt" onChange={e=>{importFile(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
        <button class="text-btn" onClick={()=>file.current?.click()}><FileUp/>{t('选择文件','Import file')}</button>
        <button class="text-btn muted" onClick={()=>saveFile({name:'qrkiln-sample.csv',data:new TextEncoder().encode('\uFEFF'+starter),mime:'text/csv;charset=utf-8'})}><Download/>{t('下载示例','Example CSV')}</button>
      </div>
      <small>{t('每行填写「内容,标签」，也可直接粘贴表格的两列。','One value per line, or paste two columns of content and caption from a spreadsheet.')}</small>
      {err&&<p class="error">{t('请导入 280 KB 以内的 UTF-8 文件。原列表未改变。','Use a UTF-8 file up to 280 KB. Your previous list is unchanged.')}</p>}
    </>:<>
      <input value={v.pattern} aria-label={t('内容模板','Content pattern')} placeholder={groupExample.pattern} spellcheck={false} onInput={e=>patch({pattern:e.currentTarget.value})}/>
      <input value={v.caption} aria-label={t('牌面文字模板','Caption pattern')} placeholder={groupExample.caption} onInput={e=>patch({caption:e.currentTarget.value})}/>
      <div class="number-row">{([['start',t('起始编号','Start'),0,9999999],['qty',t('数量','Quantity'),1,100],['pad',t('补齐位数','Digits'),0,16]] as const).map(([key,name,min,max])=>
        <label key={key}><span>{name}</span><NumberBox value={v[key]} min={min} max={max} label={name} unit="" onChange={n=>patch({[key]:n})}/></label>)}</div>
      <small>{t('第一行是内容，第二行是牌面文字。{n} 会替换成序号。','Content first, caption second. Every {n} becomes the serial number.')}</small>
    </>}
    {(v.mode==='list'?v.raw.includes('example.com'):v.pattern.includes('example.com'))&&<p class="note"><Info/><span>{t('示例链接仅用于演示，生产前请换成你的地址。','Demo links only. Replace example.com before production.')}</span></p>}
  </div>
}
