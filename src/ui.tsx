import {useEffect, useRef, useState} from 'preact/hooks'
import type {ComponentChildren} from 'preact'
import {X,Heart,ExternalLink,Info} from 'lucide-preact'
import {funding, useCopy} from './locale'
import type {Shape} from './types'

export function Logo(){
  return <svg viewBox="0 0 40 40" width="39" height="39" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="38" height="38" rx="11" fill="#ffce35"/>
    <path fill="currentColor" fillRule="evenodd" d="M8 8h11v11H8zm3 3v5h5v-5zM21 8h11v11H21zm3 3v5h5v-5zM8 21h11v11H8zm3 3v5h5v-5zM21 21h4v4h-4zM28 21h4v7h-4zm-7 7h7v4h-7zm7 0h4v4h-4z"/>
  </svg>
}

export function ShapeIcon({shape}:{shape:Shape}){
  const lines={
    keytag:'M6 10.4a2 2 0 0 1 .55-1.38l4.2-4.35A2.2 2.2 0 0 1 12.35 4h7.3a2.2 2.2 0 0 1 1.6.67l4.2 4.35c.36.38.55.84.55 1.38v15.1a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z',
    tile:'M8.5 4.8h15a3.8 3.8 0 0 1 3.8 3.8v14.8a3.8 3.8 0 0 1-3.8 3.8h-15a3.8 3.8 0 0 1-3.8-3.8V8.6a3.8 3.8 0 0 1 3.8-3.8Z',
    arch:'M5.5 14.2a10.5 10.5 0 0 1 21 0v11.6a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2Z',
    disc:'M28.2 16a12.2 12.2 0 1 1-24.4 0 12.2 12.2 0 1 1 24.4 0Z'
  }
  return <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
    <path d={lines[shape]}/>
    {shape==='keytag'&&<circle cx="16" cy="8.7" r="1.25" stroke-width="1.5"/>}
    <g transform={'translate(11,'+(shape==='keytag'?13:shape==='arch'?12:11)+')'} stroke="none" fill="currentColor">
      <path fillRule="evenodd" d="M0 0h4v4H0zm1.4 1.4v1.2h1.2V1.4zM6 0h4v4H6zm1.4 1.4v1.2h1.2V1.4zM0 6h4v4H0zm1.4 1.4v1.2h1.2V7.4zM6 6h2v2H6zm2 2h2v2H8z"/>
    </g>
  </svg>
}

export function IconButton({label,action,children,small=false,disabled=false}:{label:string,action:()=>void,children:ComponentChildren,small?:boolean,disabled?:boolean}){
  return <button type="button" title={label} aria-label={label} class={'icon-button'+(small?' small':'')} disabled={disabled} onClick={action}>{children}</button>
}

export function Modal({title,children,close,size='compact',locked=false}:{title:string,children:ComponentChildren,close:()=>void,size?:'compact'|'wide'|'jig',locked?:boolean}){
  const ref=useRef<HTMLDialogElement>(null),t=useCopy()
  useEffect(()=>{
    const el=ref.current
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    el?.showModal()
    return ()=>{el?.close();document.body.style.overflow=previous}
  },[])
  return <dialog ref={ref} aria-label={title} class={'modal '+size} onCancel={e=>{e.preventDefault();if(!locked)close()}}
    onClick={e=>{if(e.target===ref.current&&!locked)close()}}>
    <div class="modal-inner">
      <div class="modal-top"><h2>{title}</h2><IconButton label={t('关闭','Close')} action={close} disabled={locked}><X/></IconButton></div>
      {children}
    </div>
  </dialog>
}

export function NumberBox({value,onChange,min,max,step=1,label,unit='mm',id}:{value:number,onChange:(v:number)=>void,min:number,max:number,step?:number,label:string,unit?:string,id?:string}){
  const [draft,setDraft]=useState<string|null>(null)
  const normal=(text:string)=>Math.max(min,Math.min(max,+(Math.round(Number(text)/step)*step).toFixed(3)))
  return <span class="number-box">
    <input id={id} type="number" step={step} min={min} max={max} inputMode={step<1?'decimal':'numeric'} value={draft??value} aria-label={label}
      onInput={e=>{
        const raw=e.currentTarget.value
        setDraft(raw)
        if(raw!=='' && Number(raw)>=min && Number(raw)<=max)onChange(normal(raw))
      }}
      onBlur={()=>{if(draft!==null&&draft!=='')onChange(normal(draft));setDraft(null)}}
      onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
    {unit&&<span>{unit}</span>}
  </span>
}

export function SupportBox() {
  const t=useCopy()
  return <div class="support-box">
    <div class="support-heart"><Heart size={26}/></div>
    <h3>{t('一枚小牌，一点支持','Help keep QRKiln free')}</h3>
    <p>{t('QRKiln 开源免费。你可以将自己设计的成品用于销售。如果它帮你省下了排版或建模时间，可以在赞助页选择一次性支持 5 美元，也可以自定金额。','You can sell the tags you design here. If QRKiln saved you a round of modeling or layout work, consider a one-time $5 contribution or choose your own amount.')}</p>
    <a class="primary" href={funding} target="_blank" rel="noopener noreferrer">{t('去 Royalty 赞助','Support on Royalty')}<ExternalLink size={18}/></a>
    <p class="note"><Info size={16}/><span>{t('赞助由第三方 Royalty 收取并计入项目贡献者资金池。平台另收费用，以其结账页为准。赞助不会解锁额外功能。','Royalty handles payment into the project’s contributor pool and adds a fee shown at checkout. All features are free, with or without support.')}</span></p>
  </div>
}
