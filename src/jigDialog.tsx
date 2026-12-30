import {useState,useEffect,useRef,useMemo,useContext} from 'preact/hooks'
import {ArrowLeft,ArrowRight,Grid3X3,Download,FolderOpen,Heart,RotateCcw,LoaderCircle,CheckCircle2,TriangleAlert,ChevronDown,ArrowUpRight} from 'lucide-preact'
import type {Job,Plan,Settings} from './types'
import {Modal,IconButton} from './ui'
import {Locale,useCopy,explain} from './locale'
import {batchJobs} from './inputs'
import {makePlan} from './plan'
import {template} from './templates'
import {lettering} from './lettering'
import {saveFile,type ExportFile} from './output'
import {layoutJig,type Jig} from './jig'
import {initialJig,jigFields,jigDecimal as n,jigLimit,jigMessage,parseJig,repeats} from './jigSettings'
import {makeJigArchive,loadName} from './jigArchive'
import {JigCheckError} from './jigCheck'
import {JigView} from './jigView'
import './jig.css'

type Props={
  jobs:Job[],settings:Settings,saved?:Jig,demo?:boolean,
  remember?:(v:Jig)=>void,support:()=>void,close:()=>void,
}
type Draft=Record<keyof Jig,string>
function toDraft(jig:Jig):Draft{
  return Object.fromEntries(jigFields.map(key=>[key,n(jig[key])])) as Draft
}
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0))
const isWhole=(k:keyof Jig)=>['rows','columns','skip'].includes(k)
const validEntry=(k:keyof Jig,s:string)=>(isWhole(k)?/^\d+$/:/^(?:\d+|\d*\.\d{1,3})$/).test(s)&&s.length<=10
function fromDraft(draft:Draft){
  const entries=jigFields.map(key=>[key,Number(draft[key])])
  return Object.fromEntries(entries) as Jig
}

export function JigDemo({close,support}:Pick<Props,'close'|'support'>){
  const [kit]=useState(()=>template('inventory'))
  const [jobs]=useState(()=>batchJobs(kit.multi))
  return <JigDialog demo jobs={jobs} settings={kit.settings} close={close} support={support}/>
}

export function JigDialog({jobs,settings,saved,remember,close,support,demo}:Props){
  const t=useCopy()
  const lang=useContext(Locale)
  const [ready,setReady]=useState<{plans:Plan[],fallback:Jig}|null>(null)
  const [art,seeArt]=useState(false),[index,go]=useState(0)
  const [draft,setDraft]=useState<Draft|null>(null)
  const [accepted,accept]=useState(false)
  const [made,setMade]=useState<ExportFile|null>(null)
  const [error,fail]=useState(''),[jobError,bad]=useState('')
  const [reading,read]=useState(false),[count,setCount]=useState<number|null>(null)
  const stop=useRef(false),pick=useRef<HTMLInputElement>(null)
  const busy=count!==null||reading

  useEffect(()=>{
    let stale=false
    async function start(){
      const plans:Plan[]=[]
      for(const [i,job] of jobs.entries()){
        if(i%6===0)await pause()
        if(stale)return
        try{plans.push(makePlan(job,settings,lettering))}
        catch(e){bad(t('第 '+(i+1)+' 件 · ','Item '+(i+1)+' · ')+explain(e,t));return}
      }
      const fallback=initialJig(plans)
      setDraft(toDraft(saved??fallback))
      setReady({plans,fallback})
    }
    void start()
    return ()=>{stale=true;stop.current=true}
  },[settings,jobs])

  const {jig,pages,hint}=useMemo(()=>{
    if(!draft||!ready)return {jig:null,pages:[],hint:''}
    if(jigFields.some(k=>!validEntry(k,draft[k])))return {jig:null,pages:[],hint:t('请填完全部参数。毫米值最多三位小数，数量填整数。','Complete all fields. Use up to 3 decimals for mm and whole numbers for counts.')}
    const jig=fromDraft(draft)
    try{return {jig,pages:layoutJig(ready.plans,jig),hint:''}}
    catch(e){return {jig:null,pages:[],hint:jigMessage(e,t)}}
  },[draft,ready,lang])
  const page=pages[Math.min(index,pages.length-1)]
  const same=useMemo(()=>repeats(jobs),[jobs])
  useEffect(()=>{if(jig)remember?.(jig)},[jig])
  const names:Record<keyof Jig,string>={
    width:t('夹具宽','Width'),height:t('夹具高','Height'),
    columns:t('列数','Columns'),rows:t('行数','Rows'),
    firstX:t('首槽中心 X','First center X'),firstY:t('首槽中心 Y','First center Y'),
    pitchX:t('横向中心距','Pitch X'),pitchY:t('纵向中心距','Pitch Y'),
    skip:t('首版跳过的槽数','Skip on first load')
  }
  function update(fields:Draft){
    go(0);fail('');setDraft(fields);setMade(null)
  }
  async function open(f:File){
    if(busy)return
    read(true);fail('')
    try{
      if(f.size>jigLimit||!f.name.toLowerCase().endsWith('.json'))throw new RangeError()
      const jig=parseJig(await f.text())
      update(toDraft(jig))
    }catch(e){fail(jigMessage(e,t))}
    finally{read(false)}
  }
  async function download(){
    if(!ready||!jig||!page||busy||same.length&&!accepted)return
    if(made){saveFile(made);return}
    setCount(0);fail('');stop.current=false
    try{
      await pause()
      const file=await makeJigArchive(ready.plans,jobs,jig,lang,async current=>{
        setCount(current)
        await pause()
        if(stop.current)throw new JigCheckError('cancel')
      })
      if(!stop.current){saveFile(file);setMade(file)}
    }catch(e){
      if(!stop.current)fail(e instanceof JigCheckError&&e.code!=='memory'?
        (e.item?t('第 '+e.item+' 件 · ','Item '+e.item+' · '):'')+
        t('最终 SVG 的位置或码值未通过核对，未生成文件。请检查内容和牌型。','Could not verify the position or code in the final SVG. No file was exported. Check the data and shape.'):explain(e,t))
    }finally{setCount(null)}
  }
  const size=ready&&[Math.max(...ready.plans.map(p=>p.width)),Math.max(...ready.plans.map(p=>p.height))]
  return <Modal title={demo?t('20 件夹具示例','20-tag jig example'):t('激光夹具排版','Laser jig')} size="jig" locked={busy} close={close}>
    {jobError?<p class="error" role="alert">{jobError}</p>:!draft||!ready||!size?<div class="note" role="status"><LoaderCircle class="spinning"/>{t('正在生成牌面','Preparing artwork')}</div>:<>
      <div class="jig-brief">
        <b><Grid3X3/>{t(jobs.length+' 件 · '+size.map(n).join(' × ')+' mm 以内',jobs.length+' '+(jobs.length===1?'tag':'tags')+' · up to '+size.map(n).join(' × ')+' mm')}</b>
        <span>{demo?t('虚构库存编号，当前订单保持不变。','Sample bin IDs. Your job stays unchanged.'):t('适合预切好的牌。只刻黑色图案，不带切割线。','For pre-cut blanks. Black artwork only, no cut lines.')}</span>
      </div>
      <div class="jig-layout">
        <div class="jig-stage">
          <div class="jig-frame">
            <div class="jig-switch" role="group" aria-label={t('夹具预览','Jig preview')}>
              <button aria-pressed={!art} onClick={()=>seeArt(false)}>{t('件号','Items')}</button>
              <button aria-pressed={art} onClick={()=>seeArt(true)}>{t('图案','Artwork')}</button>
            </div>
            {jig&&page?<JigView plans={ready.plans} page={page} jig={jig} art={art}/>:<div class="jig-invalid"><TriangleAlert/>{t('请核对夹具尺寸','Check the jig dimensions')}</div>}
            <div class="jig-navigate">
              <IconButton label={t('上一版','Previous load')} action={()=>go(index-1)} disabled={!page||index===0}><ArrowLeft/></IconButton>
              <div aria-live="polite">
                {page?<><label class="jig-select">{t('第 ','Load ')}{page.page} / {pages.length}{t(' 版','')}<ChevronDown/>
                  <select value={String(index)} aria-label={t('选择版次','Choose a load')} onChange={e=>go(+e.currentTarget.value)}>
                    {pages.map((a,k)=><option key={k} value={k}>{t('第 '+a.page+' 版','Load '+a.page)} · #{a.slots[0].index+1}–{a.slots.at(-1)!.index+1}</option>)}
                  </select></label><div>{t(page.slots.length+' 件 · 空 '+(jig!.rows*jig!.columns-page.slots.length)+' 槽',page.slots.length+' loaded · '+(jig!.rows*jig!.columns-page.slots.length)+' empty')}</div></>:<span>—</span>}
              </div>
              <IconButton label={t('下一版','Next load')} action={()=>go(index+1)} disabled={!page||index>=pages.length-1}><ArrowRight/></IconButton>
            </div>
          </div>
        </div>
        <section class="jig-settings">
          <div class="row">
            <h3>{t('夹具参数','Fixture')} · mm</h3>
            <div class="jig-file">
              <input type="file" hidden disabled={busy} accept=".json,application/json" ref={pick} onChange={e=>{
                const f=e.currentTarget.files?.[0];e.currentTarget.value=''
                if(f)void open(f)
              }}/>
              <button class="text-btn" disabled={busy} onClick={()=>pick.current?.click()}><FolderOpen/>{t('载入 JSON','Load JSON')}</button>
              <IconButton label={t('重置为建议示例','Reset to example')} small disabled={busy} action={()=>update(toDraft(ready.fallback))}><RotateCcw/></IconButton>
            </div>
          </div>
          <p>{t('从左上角向右量 X、向下量 Y。先横后竖，依表格行序装料。','Measure X right and Y down from the top left. Fill left to right, then down in input order.')}</p>
          <div class="jig-fields">
            {jigFields.map(k=><label key={k}>{names[k]}
              <input type="text" inputMode={isWhole(k)?'numeric':'decimal'} autoComplete="off" spellcheck={false}
                aria-label={names[k]} disabled={busy} value={draft[k]} aria-invalid={!validEntry(k,draft[k])}
                onInput={e=>update({...draft,[k]:e.currentTarget.value.trim()})}/>
            </label>)}
          </div>
          {hint&&<p role="alert" class="error">{hint}</p>}
        </section>
      </div>
      {page&&<details class="jig-positions">
        <summary>{loadName(page.page)} <span>{t('图案边界与槽位表','Ink bounds & slots')}</span><ChevronDown/></summary>
        <p>{t('夹具左上角为原点。导入后可能重新居中，请选中图案并核对下列毫米值。','Origin at the jig’s top left. Imports can recenter the artwork. Select the full drawing and check these values in mm.')}</p>
        <div class="jig-coords">
          {[[t('左边','Left'),page.ink.x],[t('上边','Top'),page.ink.y],[t('图案宽','Width'),page.ink.width],[t('图案高','Height'),page.ink.height]].map(([a,b])=><span key={String(a)}>{a}<b>{n(+b)}</b></span>)}
        </div>
        <div class="jig-table">
          <table><thead><tr>{[t('件号','Item'),t('槽号','Slot'),t('行 · 列','Row · Col'),'X','Y'].map(s=><th key={s}>{s}</th>)}</tr></thead>
            <tbody>{page.slots.map(s=><tr key={s.index}><td>{s.index+1}</td><td>{s.slot}</td><td>{s.row} · {s.column}</td><td>{n(s.cx)}</td><td>{n(s.cy)}</td></tr>)}</tbody>
          </table>
        </div>
        <small>{t('件号不含表头和空行。X、Y 表示各槽中心。','Item numbers exclude headers and empty lines. X and Y mark the slot center.')}</small>
      </details>}
      {same.length>0&&<label class="jig-duplicates"><input type="checkbox" disabled={busy} checked={accepted} onChange={e=>{accept(e.currentTarget.checked);setMade(null)}}/>
        <span>{t('确认保留相同的二维码。涉及件号 ','Keep the repeated QR codes for items ')}{same.map(a=>a.join(', ')).join(' / ')}</span></label>}
      {error&&<p class="error" role="alert">{error}</p>}
      <div class="jig-footer">
        <p>{t('ZIP 内含每版雕刻 SVG、槽位与图案边界表、装料核对单和参数。请在导入后复核位置，先以实物试刻一件。','ZIP with engraving SVGs, two CSV maps, a loading checklist and jig settings. Verify placement after import and test one real blank.')}</p>
        {count!==null?<div class="jig-busy" role="status">
          <span><LoaderCircle class="spinning"/>{t('回读 SVG','Reading SVGs')} {count}/{jobs.length}</span>
          <progress max={jobs.length} value={count}/>
          <button class="text-btn" onClick={()=>{stop.current=true}}>{t('取消','Cancel')}</button>
        </div>:<button class="primary" disabled={!page||reading||!!same.length&&!accepted} onClick={download}>
          <Download/>{made?t('再次下载','Download again'):page?t('核对并导出 '+pages.length+' 版','Check & export '+pages.length+(pages.length===1?' load':' loads')):t('核对并导出','Check & export')}
        </button>}
      </div>
      {made&&<div class="jig-ok" role="status"><span><CheckCircle2/>{t('位置与码值均已核对','Positions and QR data checked')} · {jobs.length}/{jobs.length}</span>
        <button class="text-btn" onClick={support}><Heart/>{t('支持项目','Support QRKiln')}<ArrowUpRight/></button>
      </div>}
    </>}
  </Modal>
}
