import {useLayoutEffect,useRef} from 'preact/hooks'
import {drawModel,home} from './render'
import type {Plan} from './types'
import type {ProofOptions} from './proof'
import type {Language} from './locale'
import {useCopy} from './locale'
import type {ExportFile} from './output'
export interface PhotoOptions { surface:'light'|'dark'|'none',ring:boolean }
export interface ProofForm {
  shop:string,reference:string,currency:ProofOptions['currency'],unit:string,shipping:string,showPrice:boolean
}
export function toQuote(input:ProofForm,lang:Language):ProofOptions {
  const price=(s:string,required:boolean)=>{
    const raw=s.trim()
    if(!raw&&!required)return 0
    if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw)) throw new RangeError('price')
    return Number(raw)
  }
  return {
    ...input,lang,
    unit:input.showPrice?price(input.unit,true):0,
    shipping:input.showPrice?price(input.shipping,false):0
  }
}

export function ProofFields({data,set,count,locked}:{data:ProofForm,set:(v:ProofForm)=>void,count:number,locked:boolean}){
  const t=useCopy()
  let total='—'
  try{
    const q=toQuote(data,'en')
    total=q.currency+' '+((Math.round(q.unit*100)*count+Math.round(q.shipping*100))/100).toFixed(2)
  }catch{}
  return <fieldset disabled={locked} class="proof-fields">
    <div class="proof-row">
      <label>{t('店铺名称','Shop name')}<input maxLength={36} value={data.shop} placeholder={t('选填','Optional')} autoComplete="off" onInput={e=>set({...data,shop:e.currentTarget.value})}/></label>
      <label>{t('订单编号','Reference')}<input maxLength={24} value={data.reference} placeholder={t('选填','Optional')} autoComplete="off" onInput={e=>set({...data,reference:e.currentTarget.value})}/></label>
    </div>
    <div class="checks-row"><label><input type="checkbox" checked={data.showPrice} onChange={e=>set({...data,showPrice:e.currentTarget.checked})}/>{t('在校样单中附上报价','Include pricing in the proof')}</label></div>
    {data.showPrice&&<>
      <div class="switch">
        {(['CNY','USD','EUR','GBP'] as const).map(currency=><button key={currency} aria-pressed={data.currency===currency} onClick={()=>set({...data,currency})}>{currency}</button>)}
      </div>
      <div class="proof-row">
        <label>{t('单价','Unit price')}<input inputMode="decimal" placeholder="0.00" autoComplete="off" maxLength={10} value={data.unit} onInput={e=>set({...data,unit:e.currentTarget.value})}/></label>
        <label>{t('运费','Shipping')}<input inputMode="decimal" placeholder="0.00" autoComplete="off" maxLength={10} value={data.shipping} onInput={e=>set({...data,shipping:e.currentTarget.value})}/></label>
      </div>
      <div class="row amount"><span>{count}{t(' 件 · 含运费',count===1?' item · Incl. shipping':' items · Incl. shipping')}</span><b>{total}</b></div>
    </>}
  </fieldset>
}

export function studioPhoto(c:HTMLCanvasElement,p:Plan,photo:PhotoOptions){
  const ctx=c.getContext('2d')
  if(!ctx)throw Error('Rendering unavailable')
  drawModel(ctx,photo.ring?p:{...p,hole:undefined},{...home,angle:-.26,zoom:.97})
  if(photo.surface==='none')return
  ctx.save()
  ctx.globalCompositeOperation='destination-over'
  const g=ctx.createLinearGradient(0,0,c.width,c.height)
  const light=photo.surface==='light'
  g.addColorStop(0,light?'#fcfcf9':'#484b4b')
  g.addColorStop(1,light?'#e5e6e1':'#272a2a')
  ctx.fillStyle=g
  ctx.fillRect(0,0,c.width,c.height)
  ctx.restore()
}

export async function photoFile(p:Plan,photo:PhotoOptions,index:number):Promise<ExportFile> {
  const c=document.createElement('canvas')
  c.width=c.height=2000
  studioPhoto(c,p,photo)
  const b=await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('PNG')),'image/png'))
  return {name:'qrkiln-studio-'+String(index+1).padStart(3,'0')+'.png',mime:'image/png',data:new Uint8Array(await b.arrayBuffer())}
}
export function PhotoFields({plan,photo,set,locked}:{plan:Plan,photo:PhotoOptions,set:(options:PhotoOptions)=>void,locked:boolean}){
  const t=useCopy()
  const image=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    if(image.current)studioPhoto(image.current,plan,photo)
  },[photo,plan])
  return <fieldset disabled={locked} class="photo-fields">
    <canvas ref={image} width={520} height={520} aria-label={t('效果图','Product render')}/>
    <div class="switch">{([['light',t('浅灰','Light')],['dark',t('炭灰','Dark')],['none',t('透明','Clear')]] as const).map(([surface,label])=>
      <button key={surface} aria-pressed={surface===photo.surface} onClick={()=>set({...photo,surface})}>{label}</button>)}</div>
    {plan.hole&&<div class="checks-row"><label><input type="checkbox" checked={photo.ring} onChange={e=>set({...photo,ring:e.currentTarget.checked})}/>{t('展示金属环','Show key ring')}</label></div>}
  </fieldset>
}
