import {useContext,useRef,useState} from 'preact/hooks'
import {Check,Layers3,Box,FileImage,Image,Scissors,Printer,Download,TriangleAlert,Heart,LoaderCircle,CircleCheckBig,ClipboardList,Camera,ScanLine,Grid3X3,ChevronRight} from 'lucide-preact'
import type {Plan,Job,Settings} from './types'
import {diagnose,makePlan} from './plan'
import {lettering} from './lettering'
import {readBack} from './check'
import {buildFile,formats,saveFile} from './output'
import type {ExportFile,Format,Paper} from './output'
import {Locale,explain,useCopy,mm} from './locale'
import type {PlateProps} from './plateDialog'
import {beds} from './plates'
import {Modal} from './ui'
import {photoFile,toQuote,ProofFields,PhotoFields} from './merchant'
import type {PhotoOptions} from './merchant'
import {editProof,type Order} from './order'
import {proofSheet} from './proof'
import type {Slicer} from './print'

const symbols={ '3mf':Layers3,stl:Box,svg:FileImage,cut:Scissors,png:Image,pdf:Printer }
const pause=()=>new Promise<void>(done=>setTimeout(done,0))
type ExportProps=PlateProps & {
  jobs:Job[],settings:Settings,index:number,plan:Plan,close:()=>void,support:()=>void,inspect:()=>void,
  order:Order,update:(order:Order)=>void,calculate:()=>void,proof:boolean,jig:()=>void
}
export function ExportDialog({jobs,settings,close,support,plate,setPlate,index,plan,inspect,order,update,calculate,proof,jig}:ExportProps){
  const t=useCopy()
  const lang=useContext(Locale)
  const [format,setFormat]=useState<Format|'proof'|'mock'>(proof?'proof':jobs.length===1?'stl':'3mf')
  const draft=order.proof
  const [photo,setPhoto]=useState<PhotoOptions>({surface:'light',ring:true})
  const [slicer,setSlicer]=useState<Slicer>('core')
  const [paper,setPaper]=useState<Paper>('a4')

  const [phase,setPhase]=useState<'check'|'build'|'idle'>('idle')
  const [pct,setPct]=useState(0),[failed,setFailed]=useState('')
  const [file,setFile]=useState<ExportFile|null>(null)
  const [warning,setWarning]=useState('')
  const cache=useRef<Plan[]|null>(null),stop=useRef(false)
  const titles={'3mf':'3MF',stl:'STL',svg:'SVG',cut:t('激光 SVG','Cut SVG'),png:'PNG',pdf:'PDF',proof:t('校样 PDF','Proof PDF'),mock:'PNG'}
  const subtitles={
    '3mf':t('双材质','Two materials'),stl:t('单一实体','One solid'),svg:t('矢量图','Vector art'),
    cut:t('分色轮廓','Laser layers'),png:t('透明背景','Transparent'),pdf:t('实尺寸排版','Print sheet')
  }
  const hints={
    proof:t('校样单按序列出每件图案和尺寸，供客户核对。请仅与有权读取这些码的人分享。','A customer proof with numbered designs and dimensions. Share only with people who may read the codes.'),
    mock:t('只导出当前一件的 2000 × 2000 像素渲染图，便于展示设计。','A 2,000 × 2,000 px product rendering of the current tag only.'),
    '3mf':(slicer==='core'?t('PrusaSlicer 用户请选专用格式。OrcaSlicer 请在通用版手动分配耗材。','Choose the dedicated variant for PrusaSlicer. In OrcaSlicer, assign the standard parts manually. '):t('底板为耗材 1，凸起为耗材 2。','Base uses slot 1, relief uses slot 2. '))+t('底板和凸起须对齐，分别指定耗材。确认凸起从 '+mm(settings.base)+' mm 开始，切片总高 '+mm(settings.base+settings.relief)+' mm。两部分同时落到平台时请改用 STL。','Assign filaments and check that the relief starts above '+mm(settings.base)+' mm and reaches '+mm(settings.base+settings.relief)+' mm. If both parts drop to the bed, use STL.'),
    stl:t('单体模型不含颜色。用单喷头打印时，在 '+mm(settings.base)+' mm 底板完成后切换深色耗材。','STL carries no color. Swap to dark filament immediately after the '+mm(settings.base)+' mm base.'),
    svg:t('成品矢量图，单位为毫米。所有文字都已转为轮廓。','Millimeter-scale vector art with all lettering converted to paths.'),
    cut:t('黑色填充用于雕刻，红线用于切割。导入后请设置工艺并检查切割顺序。','Engrave the black fill and cut the red outlines. Set the process and order in your software.'),
    png:t('长边 2400 像素，背景透明，适合在手机上校样。','Transparent image with a 2,400 px long edge, ready for a digital proof.'),
    pdf:t('按 100% 实际大小打印，关闭适应页面。用页脚的 20 mm 标尺确认比例。','Print at 100% actual size, with page fitting off. Check the 20 mm calibration line.')
  }
  const batch=jobs.length>1
  const busy=phase!=='idle'
  const count=format==='mock'?1:jobs.length
  const plated=batch&&(format==='3mf'||format==='cut')
  const zip=batch&&format!=='pdf'&&format!=='proof'&&format!=='mock'
  function cancel(){stop.current=true}
  async function generate(){
    if(busy)return
    stop.current=false
    setFailed('');setPct(0)
    let row=0
    try{
      if(format==='proof')toQuote(draft,lang)
      if(format==='mock'){
        setPhase('build');await pause()
        if(stop.current)return
        const mock=await photoFile(plan,photo,index)
        if(!stop.current){saveFile(mock);setFile(mock)}
        return
      }
      if(!cache.current){
        setPhase('check')
        const plans:Plan[]=[],bad:number[]=[],risk:number[]=[]
        for(let i=0;i<count;i++){
          row=i+1;setPct(Math.floor(i/count*100))
          await pause()
          if(stop.current)return
          const plan=makePlan(jobs[i],settings,lettering)
          if(!readBack(plan,jobs[i].payload))bad.push(row)
          const d=diagnose(plan)
          if(d.small||d.smallText||d.lowContrast)risk.push(row)
          plans.push(plan)
        }
        cache.current=plans
        if(bad.length||risk.length){
          const list=(items:number[])=>items.slice(0,8).join(', ')+(items.length>8?' …':'')
          setWarning((bad.length?t('未自动读回的序号 ','Scan not verified for ')+list(bad)+'. ':'')+
            (risk.length?t('请复核以下序号的细节尺寸或对比度 ','Check detail size or contrast for ')+list(risk)+'. ':'')+
            t('建议先打样扫码。','Test a sample before the full run.'))
          return
        }
      }
      row=0
      setPhase('build');setPct(0)
      await pause()
      if(stop.current)return
      const result:ExportFile=format==='proof'?
        {name:'qrkiln-proof.pdf',mime:'application/pdf',data:proofSheet(cache.current,toQuote(draft,lang))}:
        await buildFile(cache.current,{format,paper,plate,slicer},(done,total)=>{
        if(stop.current)throw Error('Canceled')
        setPct(Math.floor(100*done/total))
      })
      if(stop.current)return
      saveFile(result)
      setFile(result)
    }catch(e){if(!stop.current)setFailed((row&&batch?t('第 '+row+' 件 · ','Tag '+row+' · '):'')+explain(e,t))}
    finally{setPhase('idle')}
  }
  return <Modal title={file?t('文件已生成','Your file is ready'):t('导出文件','Export files')} close={close} locked={busy}>
    {file?<div class="done">
      <span class="success-icon"><CircleCheckBig size={36}/></span>
      <h3>{file.name}</h3>
      <p>{count} {t('件',count===1?'tag':'tags')} · {file.data.byteLength>1048576?(file.data.byteLength/1048576).toFixed(1)+' MB':Math.ceil(file.data.byteLength/1024)+' KB'}</p>
      <button class="text-btn" onClick={()=>saveFile(file)}><Download/>{t('再次下载','Download again')}</button>
      {(format==='3mf'||format==='stl'&&!batch)&&<button class="text-btn" onClick={()=>inspect()}><ScanLine/>{t('检查切片后的 G-code','Check sliced G-code')}</button>}
      <div class="tip-card">
        <h3>{t('帮你省下了建模时间？','Saved a bit of workshop time?')}</h3>
        <p>{t('可自行销售做出的成品。欢迎赞助开源工具，让更多人免费制作。','Sell your own finished pieces. Optional contributions help support the open-source tool.')}</p>
        <button class="primary" onClick={support}><Heart/>{t('支持 QRKiln','Support QRKiln')}</button>
      </div>
      <button class="text-btn muted" onClick={()=>setFile(null)}>{t('选择其他格式','Choose another format')}</button>
    </div>:<>
      <div class="format-grid">
        {formats.map(f=>{
          const Icon=symbols[f]
          return <button key={f} aria-pressed={f===format} onClick={()=>{setFormat(f);setFailed('')}} disabled={busy}>
            <Icon/><b>{titles[f]}</b><span>{subtitles[f]}</span>{f===format&&<Check class="chosen"/>}
          </button>
        })}
      </div>
      <div class="extras">
        <button disabled={busy} aria-pressed={format==='proof'} onClick={()=>{setFormat('proof');setFailed('')}}><ClipboardList/>{t('报价与校样','Quote & proof')}</button>
        <button disabled={busy} aria-pressed={format==='mock'} onClick={()=>{setFormat('mock');setFailed('')}}><Camera/>{t('商品效果图','Product render')}</button>
        <button class="jig-opener" aria-haspopup="dialog" disabled={busy} onClick={jig}><Grid3X3/>{t('激光夹具','Laser jig')}<span>{t('固定槽位 · 仅雕刻','Fixed slots · engrave only')}</span><ChevronRight/></button>
      </div>
      {format==='proof'&&<ProofFields order={order} calculate={calculate} set={v=>{update(editProof(order,v));setFailed('')}} count={count} locked={busy}/>}
      {format==='mock'&&<PhotoFields plan={plan} photo={photo} set={setPhoto} locked={busy}/>}
      {format==='3mf'&&<div class="switch slicers" role="group" aria-label={t('切片软件','Slicer')}>
        <button disabled={busy} aria-pressed={slicer==='core'} onClick={()=>setSlicer('core')}>{t('通用 3MF','Standard 3MF')}</button>
        <button disabled={busy} aria-pressed={slicer==='prusa'} onClick={()=>setSlicer('prusa')}>PrusaSlicer</button>
      </div>}
      {plated&&<div class="row pack"><b>{t('方形平台','Square bed')}</b>
        <div class="switch">{beds.map(n=><button key={n} aria-pressed={n===plate} onClick={()=>{setPlate(n);setFailed('')}} disabled={busy}>{n}</button>)}</div><span>mm</span>
      </div>}
      {format==='pdf'&&<div class="row pack"><b>{t('纸张','Paper')}</b>
        <div class="switch">{(['a4','letter'] as const).map(k=><button key={k} aria-pressed={k===paper} onClick={()=>{setPaper(k);setFailed('')}} disabled={busy}>{k==='a4'?'A4':'US Letter'}</button>)}</div>
      </div>}
      <p class="format-tip">{hints[format]}{settings.shape==='keytag'&&format!=='mock'?t(' 金属环仅用于展示。',' The metal ring is for preview only.'):''}{plated?t(' 自动分版，间距 3 mm，四周至少留 4 mm。',' Packed with 3 mm gaps and 4 mm margins.'):''}</p>
      {warning&&format!=='mock'&&<p class="advisory"><TriangleAlert/><span>{warning}</span></p>}
      {failed&&<p class="error" role="alert">{failed}</p>}
      {busy?<div role="status" class="progress">
        <div class="row"><LoaderCircle class="spinning"/><span>{phase==='check'?t('逐件回读二维码','Checking every QR code'):t('正在生成文件','Building files')}{pct>0?' · '+pct+'%':''}</span><button class="text-btn" onClick={cancel}>{t('取消','Cancel')}</button></div>
        <progress max={100} value={pct||undefined}/>
      </div>:
        <button class="primary wide-btn" onClick={generate}><Download/>{warning&&format!=='mock'?t('仍要下载','Download anyway'):t('下载 ','Download ')+(zip?'ZIP':titles[format])}{count>1?' · '+count+t(' 件',' tags'):''}</button>}
    </>}
  </Modal>
}
