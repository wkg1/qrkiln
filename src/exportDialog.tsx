import {useRef,useState} from 'preact/hooks'
import {Check,Layers3,Box,FileImage,Image,Scissors,Printer,Download,TriangleAlert,Heart,LoaderCircle,CircleCheckBig} from 'lucide-preact'
import type {Plan,Job,Settings} from './types'
import {diagnose,makePlan} from './plan'
import {lettering} from './lettering'
import {readBack} from './check'
import {buildFile,formats,saveFile} from './output'
import type {ExportFile,Format,Paper} from './output'
import {explain,useCopy,mm} from './locale'
import type {PlateProps} from './plateDialog'
import {beds} from './plates'
import {Modal} from './ui'

const symbols={ '3mf':Layers3,stl:Box,svg:FileImage,cut:Scissors,png:Image,pdf:Printer }
const pause=()=>new Promise<void>(done=>setTimeout(done,0))
export function ExportDialog({jobs,settings,close,support,plate,setPlate}:PlateProps & {jobs:Job[],settings:Settings,close:()=>void,support:()=>void}){
  const t=useCopy()
  const [format,setFormat]=useState<Format>('3mf')
  const [paper,setPaper]=useState<Paper>('a4')

  const [phase,setPhase]=useState<'check'|'build'|'idle'>('idle')
  const [pct,setPct]=useState(0),[failed,setFailed]=useState('')
  const [file,setFile]=useState<ExportFile|null>(null)
  const [warning,setWarning]=useState('')
  const cache=useRef<Plan[]|null>(null),stop=useRef(false)
  const titles={'3mf':'3MF',stl:'STL',svg:'SVG',cut:t('激光 SVG','Cut SVG'),png:'PNG',pdf:'PDF'}
  const subtitles={
    '3mf':t('双材质','Two materials'),stl:t('单一实体','One solid'),svg:t('矢量图','Vector art'),
    cut:t('分色轮廓','Laser layers'),png:t('透明背景','Transparent'),pdf:t('实尺寸排版','Print sheet')
  }
  const hints={
    '3mf':t('每件包含底板和凸起两个实体。导入切片软件后，请核对耗材槽位。','Each tag has two parts for base and relief. Check the filament assignments in your slicer.'),
    stl:t('单体模型不含颜色。用单喷头打印时，在 '+mm(settings.base)+' mm 底板完成后切换深色耗材。','STL carries no color. Swap to dark filament immediately after the '+mm(settings.base)+' mm base.'),
    svg:t('成品矢量图，单位为毫米。所有文字都已转为轮廓。','Millimeter-scale vector art with all lettering converted to paths.'),
    cut:t('黑色填充用于雕刻，红线用于切割。导入后请设置工艺并检查切割顺序。','Engrave the black fill and cut the red outlines. Set the process and order in your software.'),
    png:t('长边 2400 像素，背景透明，适合在手机上校样。','Transparent image with a 2,400 px long edge, ready for a digital proof.'),
    pdf:t('按 100% 实际大小打印，关闭适应页面。用页脚的 20 mm 标尺确认比例。','Print at 100% actual size, with page fitting off. Check the 20 mm calibration line.')
  }
  const batch=jobs.length>1
  const busy=phase!=='idle'
  const count=jobs.length
  const plated=batch&&(format==='3mf'||format==='cut')
  const zip=batch&&format!=='pdf'
  function cancel(){stop.current=true}
  async function generate(){
    if(busy)return
    stop.current=false
    setFailed('');setPct(0)
    let row=0
    try{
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
      const result=await buildFile(cache.current,{format,paper,plate},(done,total)=>{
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
      <p>{count} {t('件','tag'+(batch?'s':''))} · {file.data.byteLength>1048576?(file.data.byteLength/1048576).toFixed(1)+' MB':Math.ceil(file.data.byteLength/1024)+' KB'}</p>
      <button class="text-btn" onClick={()=>saveFile(file)}><Download/>{t('再次下载','Download again')}</button>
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
      {plated&&<div class="row pack"><b>{t('方形平台','Square bed')}</b>
        <div class="switch">{beds.map(n=><button key={n} aria-pressed={n===plate} onClick={()=>{setPlate(n);setFailed('')}} disabled={busy}>{n}</button>)}</div><span>mm</span>
      </div>}
      {format==='pdf'&&<div class="row pack"><b>{t('纸张','Paper')}</b>
        <div class="switch">{(['a4','letter'] as const).map(k=><button key={k} aria-pressed={k===paper} onClick={()=>{setPaper(k);setFailed('')}} disabled={busy}>{k==='a4'?'A4':'US Letter'}</button>)}</div>
      </div>}
      <p class="format-tip">{hints[format]}{settings.shape==='keytag'?t(' 金属环仅用于展示。',' The metal ring is for preview only.'):''}{plated?t(' 自动分版，间距 3 mm，四周至少留 4 mm。',' Packed with 3 mm gaps and 4 mm margins.'):''}</p>
      {warning&&<p class="advisory"><TriangleAlert/><span>{warning}</span></p>}
      {failed&&<p class="error" role="alert">{failed}</p>}
      {busy?<div role="status" class="progress">
        <div class="row"><LoaderCircle class="spinning"/><span>{phase==='check'?t('逐件回读二维码','Checking every QR code'):t('正在生成文件','Building files')} · {pct}%</span><button class="text-btn" onClick={cancel}>{t('取消','Cancel')}</button></div>
        <progress max={100} value={pct}/>
      </div>:
        <button class="primary wide-btn" onClick={generate}><Download/>{warning?t('仍要下载','Download anyway'):t('下载 ','Download ')+(zip?'ZIP':titles[format])}{batch?' · '+count+t(' 件',' tags'):''}</button>}
    </>}
  </Modal>
}
