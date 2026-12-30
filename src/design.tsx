import {useState} from 'preact/hooks'
import {Check,ChevronDown,SlidersHorizontal,Paintbrush,TriangleAlert} from 'lucide-preact'
import {useCopy,mm} from './locale'
import {PALETTES,diagnose} from './plan'
import {NumberBox,ShapeIcon} from './ui'
import type {Settings,Plan} from './types'

interface Props {value:Settings,patch:(p:Partial<Settings>)=>void}

export function StylePick({value:v,patch}:Props){
  const t=useCopy()
  return <div class="form-group shapes">
    <h3>{t('牌型','Shape')}</h3>
    <div class="shape-grid">
      {([['keytag',t('钥匙牌','Key tag')],['tile',t('方牌','Tile')],['arch',t('拱牌','Arch')],['disc',t('圆牌','Disc')]] as const).map(([id,label])=>
        <button key={id} aria-pressed={v.shape===id} onClick={()=>patch({shape:id})}>
          <ShapeIcon shape={id}/><span>{label}</span>
        </button>)}
    </div>
  </div>
}

export function Finish({value:v,patch}:Props) {
  const t=useCopy()
  const [custom,open]=useState(false)
  const names=[t('向日葵黄','Sunflower'),t('瓷白','Porcelain'),t('薄荷绿','Mint'),t('雾蓝','Sky'),t('蜜桃橘','Peach'),t('丁香紫','Lilac')]
  const chosen=PALETTES.findIndex(([paper,ink])=>v.paper===paper&&v.ink===ink)
  return <div class="form-group finish">
    <div class="row"><h3>{t('配色','Colorway')}</h3><span class="meta">{names[chosen]??t('自定义','Custom')}</span></div>
    <div class="palette">
      {PALETTES.map(([paper,ink],i)=><button aria-label={names[i]} title={names[i]} key={paper} class="swatch" style={{'--paper':paper,'--ink':ink}}
        aria-pressed={i===chosen} onClick={()=>{patch({paper,ink});open(false)}}>
        <span>{i===chosen&&<Check size={16} strokeWidth={3}/>}</span>
      </button>)}
      <button class="swatch custom" title={t('自定义颜色','Custom colors')} aria-label={t('自定义颜色','Custom colors')} aria-expanded={custom}
        onClick={()=>open(!custom)}><span><Paintbrush size={17}/></span></button>
    </div>
    {custom&&<div class="color-inputs">
      {([['paper',t('底色','Base')],['ink',t('图案','Relief')]] as const).map(([k,name])=><label key={k}>
        <input type="color" aria-label={name} value={v[k]} onInput={e=>patch({[k]:e.currentTarget.value})}/><span>{name}<b>{v[k].toUpperCase()}</b></span>
      </label>)}
    </div>}
    <div class="width-control">
      <div class="row"><label for="width-mm">{t('成品宽度','Width')}</label>
        <NumberBox id="width-mm" value={v.width} onChange={width=>patch({width})} min={32} max={160} label={t('成品宽度（毫米）','Width in millimeters')}/>
      </div>
      <input type="range" aria-label={t('调节宽度','Adjust width')} min={32} max={160} value={v.width} step="1" onInput={e=>patch({width:Number(e.currentTarget.value)})} style={{'--position':(v.width-32)*100/128+'%'}}/>
    </div>
    <details class="advanced">
      <summary><SlidersHorizontal/><span>{t('打印参数','Print settings')}</span><span class="meta">{mm(v.nozzle)} mm {t('喷嘴','nozzle')}</span><ChevronDown/></summary>
      <div class="number-row print-values">
        {([['base',t('底板厚度','Base'),1,8],['relief',t('凸起高度','Relief'),.2,2],['nozzle',t('喷嘴直径','Nozzle'),.2,1]] as const).map(([k,name,min,max])=>
          <label key={k}><span>{name}</span><NumberBox value={v[k]} min={min} max={max} step={.1} label={name} onChange={n=>patch({[k]:n})}/></label>)}
      </div>
      <div class="row ecc"><span>{t('纠错等级','QR recovery')}</span>
        <div class="switch">
          {(['L','M','Q','H'] as const).map(ecc=><button key={ecc} aria-pressed={ecc===v.ecc} onClick={()=>patch({ecc})}>{ecc}</button>)}
        </div>
      </div>
      <small>{t('从 L 到 H，纠错能力逐级增强，同等尺寸的码点也可能变小。','Higher recovery from L to H can make the individual QR modules smaller.')}</small>
    </details>
  </div>
}

export function Advisory({plan,verified,fix}:{plan:Plan,verified:boolean|null,fix:(width:number)=>void}){
  const t=useCopy()
  const d=diagnose(plan)
  if(!d.small&&!d.lowContrast&&!d.smallText&&verified!==false)return null
  return <div class="advisory">
    <TriangleAlert/>
    <div>
      {d.lowContrast&&<p>{t('建议底色更浅、图案更深。','Use a lighter base and a darker pattern.')}</p>}
      {d.small&&<p>{t('码点偏小。建议至少留出两倍喷嘴宽度。','Use at least two nozzle widths per module.')}
        {d.ideal<=160?<button class="inline-btn" onClick={()=>fix(d.ideal)}>{t('调至 ','Set to ')+d.ideal+' mm'}</button>:t('请缩短内容或换用小喷嘴。',' Shorten the content or use a smaller nozzle.')}</p>}
      {d.smallText&&<p>{t('字形偏小，请缩短牌面文字或增大尺寸。','Small lettering. Shorten the caption or make the tag wider.')}</p>}
      {verified===false&&<p>{t('自动回读未通过。请换用高对比配色或缩短内容，再用手机核对。','Scan check failed. Increase contrast or shorten the content, then try a phone scan.')}</p>}
    </div>
  </div>
}
