import {useRef,useState} from 'preact/hooks'
import {ArrowRight,ChevronDown,FolderOpen,LockKeyhole,Plus,Save,Trash2} from 'lucide-preact'
import {funding,useCopy,type Copy} from './locale'
import {IconButton,Modal} from './ui'
import {saveFile} from './output'
import {acceptEstimate,editProof,type Order} from './order'
import {duration,qty,totalRun,type Portion} from './costSource'
import {blankRates,estimate,money,readRates,saveRates,type Currency,type Estimate,type Material,type Work,type Rates} from './pricing'

function reason(e:unknown,t:Copy){
  const code=e instanceof RangeError?e.message:''
  const errors:Record<string,string>={
    empty:t('先输入整批用量与费率，或填写其他支出。','Enter quantities and rates, or other job costs.'),
    plates:t('缺少完整的分版数据，请先手填。','Check all plates first or enter totals manually.'),
    density:t('缺少重量。请填写对应材料的密度，大于 0，最多四位小数。','Weight missing. Supply each requested density in g/cm³, up to four decimals.'),
    weight:t('克重最多三位小数。','Use up to three decimals for grams.'),
    kg:t('请为用到的每种材料填写每公斤价格。','Enter a price per kg for each material in use.'),
    hours:t('机时请填非负整数小时。','Use whole hours for machine time.'),
    minutes:t('机时的分钟数应为 0 至 59 的整数。','Use 0 to 59 whole minutes alongside the hours.'),
    machine:t('请填写每小时机时成本。','Enter the machine cost per hour.'),
    laborMinutes:t('人工时间请填整数分钟。','Use whole minutes for hands-on work.'),
    labor:t('请填写每小时人工费。','Enter the labor rate per hour.'),
    percent:t('费率和利润率请各填非负数，总和须低于 100%。','Use nonnegative percentages adding up to less than 100%.'),
    overflow:t('建议单价超出校样单上限。请核对用量与费率。','The unit price exceeds the proof limit. Check your quantities and rates.'),
    currency:t('费率表与当前币种不符。请先切换币种。','Choose the currency of this rate card before loading it.'),
    price:t('请核对运费，最多两位小数。','Check shipping, up to two decimal places.'),
    extras:t('请核对其他支出，最多两位小数。','Check other costs, up to two decimal places.')
  }
  return errors[code]||t('费率表无效，请选择本工具保存的 JSON。','Choose a valid QRKiln rate card JSON file.')
}
export const portionText=(s:Portion)=>'T'+s.index+' · '+[s.g100?qty(s.g100)+' g':'',s.cm100?qty(s.cm100)+' cm³':''].filter(Boolean).join(' + ')

type InputProps={name:string,value:string,on:(value:string)=>void,integer?:boolean,required?:boolean}
function Input({name,value,on,integer,required}:InputProps){
  const t=useCopy()
  return <label>{name}<input inputMode={integer?'numeric':'decimal'} autoComplete="off" maxLength={12}
    aria-required={!!required} value={value} placeholder={required?t('必填','Required'):'0'}
    onInput={e=>on(e.currentTarget.value)}/></label>
}
function Summary({calc,currency}:{calc:Estimate,currency:Currency}){
  const t=useCopy()
  const {base,price}=calc
  return <div class="cost-summary">
    <div class="row"><span>{t('建议单价','Suggested unit price')}</span><strong>{currency} {money(price.unit)}</strong></div>
    <div class="row"><span>{t('含运费合计','Incl. shipping')}</span><b>{money(price.charge)}</b></div>
    <div class="row"><span>{t('整批成本','Job costs')}</span><b>{money(base.cost)}</b></div>
    <div class="row cost-parts"><span>{t('耗材','Material')} {money(calc.materials)}</span>
      <span>{t('机时','Machine')} {money(calc.machine)}</span><span>{t('人工','Labor')} {money(calc.labor)}</span>
      <span>{t('其他','Other')} {money(calc.extras)}</span></div>
    <div class="row"><span>{t('运费与手续费','Shipping and fees')}</span><b>{money(base.shipping)} + {money(price.fees)}</b></div>
    <div class="row"><span>{t('预计利润','Est. profit')}</span><b>{money(price.profit)} · {money(price.margin!)}%</b></div>
  </div>
}

export function CostDialog({order,count,apply,close,demo=false}:{
  order:Order,count:number,apply:(v:Order)=>void|Promise<void>,close:()=>void,demo?:boolean
}){
  const t=useCopy()
  const [example,setExample]=useState<'ready'|'failed'|null>(null)
  const [rates,rate]=useState<Rates>(order.rates)
  const [work,edit]=useState<Work>(order.work)
  const [shipping,ship]=useState(order.proof.shipping)
  const [notice,note]=useState(''),[reading,read]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const {run}=order
  const usage=totalRun(run,count)
  const sliced=work.source==='slicer'&&!!usage
  const slots=sliced?usage.slots:work.weights.map((_,index)=>({index,g100:0,cm100:0}))
  const currency=rates.currency
  function change(c:Currency){
    if(currency===c)return
    setExample(null);rate(blankRates(c));edit({...work,extras:''});ship('')
    note(t('已清空金额和费率。未换算汇率。','Amounts and rates cleared. No currency conversion.'))
  }
  function material(i:number,s:Partial<Material>){
    const next={...(rates.materials[i]??{kg:'',density:''}),...s}
    rate({...rates,materials:{...rates.materials,[i]:next}})
  }
  function save(){
    try{
      const data=new TextEncoder().encode(saveRates(rates))
      saveFile({name:'qrkiln-rates-'+currency+'.json',mime:'application/json',data})
      note(t('已生成店内费率表。请妥善保管。','Private rate card ready. Keep it in a safe place.'))
    }catch(e){note(reason(e,t))}
  }
  async function load(f?:File){
    if(!f||reading)return
    read(true);note('')
    try{
      if(!f.size||f.size>32768)throw Error()
      const restored=readRates(await f.text(),currency)
      setExample(null);rate(restored)
      note(t('已载入费率。请逐项核对材料槽、密度和单价。','Rates loaded. Verify each slot, density and price.'))
    }catch(e){note(reason(e,t))}
    finally{read(false)}
  }
  let calc:Estimate|null=null,message=''
  try{calc=estimate(count,work,rates,shipping,usage)}
  catch(e){message=reason(e,t)}
  async function accept(){
    if(!calc||reading)return
    const changed=editProof(order,{...order.proof,currency})
    const value=acceptEstimate(changed,count,work,rates,shipping)
    if(!demo){apply(value);return}
    read(true);setExample(null)
    try{await apply(value);setExample('ready')}
    catch{setExample('failed')}
    finally{read(false)}
  }
  return <Modal title={demo?t('试算 12 桌样单','Try a 12-tag quote'):t('核算整批成本','Batch estimate')} close={close} locked={reading} size="wide">
    <fieldset disabled={reading} class="cost-fields" onInput={()=>setExample(null)}>
      {demo?<div class="cost-intro"><LockKeyhole/><span>{t('演示用切片数据和模拟费率。这里的修改只用于这份样单，客户订单不受影响。','Sample slice and fictional rates. Edits affect this sample only. Your job stays separate.')}</span></div>:
      <div class="cost-intro"><LockKeyhole/><span>{count}{t(' 件 · 仅单价及运费带入校样。关窗放弃未应用的修改。',count===1?' tag · Only the price and shipping go to the proof. Close to discard edits.':' tags · Only the price and shipping go to the proof. Close to discard edits.')}</span></div>}
      <div class="switch" role="group" aria-label={t('计价币种','Quote currency')}>
        {(['CNY','USD','EUR','GBP'] as const).map(c=><button key={c} aria-pressed={c===currency} onClick={()=>change(c)}>{c}</button>)}
      </div>
      <div>
        <div class="row rates-actions">
          <button class="text-btn" onClick={()=>file.current?.click()}><FolderOpen/>{t('载入费率','Load rates')}</button>
          <button class="text-btn" onClick={save}><Save/>{t('另存费率','Save rates')}</button>
          <input hidden ref={file} type="file" accept=".json,application/json" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';load(f)}}/>
        </div>
        <small>{t('费率表只保存在你下载的文件中，不含客户资料和用量。切换币种将清空金额与费率。','Downloaded rate cards omit customer data and quantities. Changing currency clears amounts and rates.')}</small>
        {notice&&<p class="rate-note" role="status">{notice}</p>}
      </div>
      <section>
        <h3>{t('整批耗材与机时','Materials and machine time')}</h3>
        {usage&&run?<div class="switch" role="group" aria-label={t('用量来源','Quantity source')}>
          <button aria-pressed={sliced} onClick={()=>{setExample(null);edit({...work,source:'slicer'})}}>{t('切片 · '+run.sizes.length+' 版',run.sizes.length===1?'Slice · 1 plate':'Slices · '+run.sizes.length+' plates')}</button>
          <button aria-pressed={!sliced} onClick={()=>{setExample(null);edit({...work,source:'manual'})}}>{t('手动输入','Manual')}</button>
        </div>:<small>{t('填整批总用量。也可以先做切片回读，逐版确认后带入。未填用量的项目按零计。','Enter totals for the whole job or check and accept each plate under G-code. Blank quantities count as zero.')}</small>}
        {!sliced&&usage&&<small>{t('手填模式不计入切片用量。请填写整批总量，未填按零计。','Manual mode ignores the slice. Enter full job totals. Blank quantities count as zero.')}</small>}
        {sliced&&run&&<details class="plate-cost">
          <summary><ChevronDown/>PrusaSlicer · {run.bed} mm · {duration(usage.seconds)}</summary>
          <div>{run.sizes.map((n,i)=>{
            const p=run.plates[i]
            return <div class="plate-line" key={i}><b>{t('第 '+(i+1)+' 版 · '+n+' 件','Plate '+(i+1)+' · '+n+(n>1?' tags':' tag'))}</b><span>{duration(p.seconds)}</span>
              <small>{p.slots.map(portionText).join('　')}</small></div>
          })}</div>
        </details>}
        {sliced&&<small>{t('按相同槽号合并各版。请核实材料及密度在各版一致。若有变化请手填，已知重量不会重复折算。','Slots are grouped across plates. Use manual totals if materials changed. Density applies only where weight is missing.')}</small>}
        {slots.map((s,i)=>{
          const r=rates.materials[s.index]??{kg:'',density:''}
          const line=calc?.lines[i]
          const label='T'+s.index
          return <div class="cost-material" key={s.index}>
            <div class="row"><b>{sliced?portionText(s):label}</b>
              {line&&line.ug>0n&&<span>{s.cm100?'≈ '+Number((Number(line.ug)/1e6).toFixed(3))+' g · ':''}{money(line.amount)}</span>}
              {!sliced&&i>0&&i===slots.length-1&&<IconButton label={t('移除最后一种耗材','Remove last material')} small action={()=>{setExample(null);edit({...work,weights:work.weights.slice(0,-1)})}}><Trash2/></IconButton>}
            </div>
            <div class="proof-row">
              {sliced?(s.cm100?<Input name={label+t(' 密度',' density')+' · g/cm³'} required value={r.density} on={density=>material(s.index,{density})}/>:null):
                <Input name={label+t(' 用量',' weight')+' · g'} value={work.weights[i]} on={v=>edit({...work,weights:work.weights.map((n,j)=>i===j?v:n)})}/>}
              <Input name={label+t(' 每公斤价格',' price per kg')} required={sliced||Number(work.weights[i])>0} value={r.kg} on={kg=>material(s.index,{kg})}/>
            </div>
          </div>
        })}
        {!sliced&&work.weights.length<8&&<button class="text-btn add-material" onClick={()=>edit({...work,weights:[...work.weights,'']})}><Plus/>{t('添加耗材','Add material')}</button>}
        <div class="proof-row machine-fields">
          {sliced?<div><b>{t('切片预估时长','Slicer time')}</b><strong>{duration(usage.seconds)}</strong></div>:
            <div class="proof-row">
              <Input integer name={t('机时 · 时','Hours')} value={work.hours} on={hours=>edit({...work,hours})}/>
              <Input integer name={t('分','Minutes')} value={work.minutes} on={minutes=>edit({...work,minutes})}/>
            </div>}
          <Input name={t('机时成本 / 时','Machine / hour')} value={rates.machine} required={sliced||Number(work.hours)>0||Number(work.minutes)>0} on={machine=>rate({...rates,machine})}/>
        </div>
      </section>
      <section>
        <h3>{t('人工与整单支出','Labor and order costs')}</h3>
        <div class="proof-row">
          <Input integer name={t('人工 · 分钟','Labor · minutes')} value={work.laborMinutes} on={laborMinutes=>edit({...work,laborMinutes})}/>
          <Input name={t('人工费 / 时','Labor / hour')} value={rates.labor} required={Number(work.laborMinutes)>0} on={labor=>rate({...rates,labor})}/>
          <Input name={t('包装等其他支出','Other costs')} value={work.extras} on={extras=>edit({...work,extras})}/>
          <Input name={t('运费 · 实收实付','Shipping at cost')} value={shipping} on={ship}/>
          <Input name={t('手续费率 · %','Selling fee · %')} value={rates.fee} on={fee=>rate({...rates,fee})}/>
          <Input name={t('目标利润率 · %','Target margin · %')} value={rates.target} on={target=>rate({...rates,target})}/>
        </div>
        <small>{t('手续费按含运费总额计算。利润率按商品小计计算，未计税。各项成本和手续费向上取整到分。','Fees use the full amount including shipping. Margin uses goods only, before tax. Costs and fees round up to cents.')}</small>
      </section>
      <div role="status">{calc?<Summary calc={calc} currency={currency}/>:<p class="cost-message">{message}</p>}</div>
      <button class="primary" disabled={!calc} onClick={accept}>{demo?(reading?t('生成中…','Building…'):t('下载模拟校样 PDF','Download demo proof PDF')):t('将单价和运费带入校样','Use price and shipping')}<ArrowRight/></button>
      {demo&&example==='ready'&&<div class="rate-note" role="status">
        {t('样单已生成。成本与利润未写入 PDF。','Sample ready. Costs and profit are omitted.')}
        <a href={funding} class="text-btn" target="_blank" rel="noopener noreferrer">{t('自愿支持开源项目 · Royalty 另收手续费','Optional project support · Royalty adds a fee')} ↗</a>
      </div>}
      {demo&&example==='failed'&&<p class="error" role="alert">{t('样单生成失败。请检查可用字体和浏览器下载权限。','Could not build this example. Check fonts and browser download permissions.')}</p>}
    </fieldset>
  </Modal>
}
