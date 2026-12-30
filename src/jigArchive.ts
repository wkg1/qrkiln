import {strToU8,zipSync} from 'fflate'
import {jigCsv,jigSvg,layoutJig,type Jig,type JigPage} from './jig'
import {jigDecimal as n,jigSettings,repeats} from './jigSettings'
import {jigProof} from './jigProof'
import {checkJigPage,JigCheckError} from './jigCheck'
import type {Job,Plan} from './types'
import type {Language} from './locale'
import type {ExportFile} from './output'

export function loadName(page:number){
  return 'load-'+String(page).padStart(3,'0')+'.svg'
}

function loadCsv(pages:readonly JigPage[]){
  return ['file,first_item,last_item,verified,ink_left_mm,ink_top_mm,ink_width_mm,ink_height_mm',
    ...pages.map(({page,ink,slots})=>[
      loadName(page),slots[0].index+1,slots.at(-1)!.index+1,slots.length,n(ink.x),n(ink.y),n(ink.width),n(ink.height)
    ].join(','))].join('\r\n')+'\r\n'
}

function instructions(count:number,total:number,same:number[][]){
  const ids=same.map(list=>list.join(', ')).join(' / ')
  return [
    'QRKiln    /    Laser jig    /    '+count+' items    /    '+total+' loads','',
    'Start with checklist.pdf. Each load uses one SVG, in numerical order.',
    'All SVG marks are black fills. There is no profile, cut line or registration mark.',
    'Empty slots are deliberately blank. Never engrave the PDF or an alignment guide.',
    'Items count data records starting at 1, excluding the header and blank lines.',
    'slots.csv maps each item to a physical slot. loads.csv lists the actual ink bounds.',
    'Origin is the upper left of the fixture. X goes right, Y goes down. Units are mm.',
    'A design editor may recenter the artwork or discard the blank space on import.',
    'Check the selected artwork size and position against loads.csv for EVERY load,',
    'especially the last. Do not resize a partial batch to fill the bed.',
    'Only the design data and digital QR reads were checked. Verify placement, material,',
    'contrast and a physical sample with your own equipment before starting a full run.',
    'jig.json holds these fixture dimensions and first-load skip. Recheck both on reuse.',
    'Treat the SVGs as private. Anyone with the artwork can read the codes.',
    same.length?'Repeated QR content on items (kept as requested)   '+ids:'Each item has a different QR payload.',
    '',
    '码窑    /    激光夹具    /    '+count+' 件    /    '+total+' 版','',
    '先看 checklist.pdf 核对装料顺序。一版一个 SVG，按编号依次使用。',
    'SVG 只含黑色填充图案。没有切割轮廓或定位线，空槽没有图形。请勿把核对单当作雕刻文件。',
    '件号从数据第一条开始，不含表头与空白行。slots.csv 提供件号和槽位对应关系。',
    '以夹具左上角为原点，向右为 X 正向，向下为 Y 正向，单位毫米。',
    '导入后图形可能被居中或丢失页边空白。每版请选中所有图形，对照 loads.csv 核实图案左上角和宽高。',
    '末版尤其要复核，不能把零星几件放大铺满。仅核对过数字图形与码值，无法保证实物对位或扫码。',
    '请用实际设备与材料先核对位置、对比度和首件。jig.json 存有本次夹具尺寸和首版跳过的槽数，复用时请复核。',
    '拿到 SVG 的人能读取内容。请按订单隐私要求保管。',
    same.length?'以下件号的二维码内容相同，已按要求全部保留    '+ids:'这批二维码的内容各不相同。',
    '','https://github.com/wkg1/qrkiln',''
  ].join('\r\n')
}

/** Recompute the layout here instead of trusting a view's cached page.
 * Read each exact SVG before adding the original string to the archive. */
export async function makeJigArchive(plans:readonly Plan[],jobs:readonly Job[],jig:Jig,lang:Language,
  progress?:(current:number)=>Promise<void>):Promise<ExportFile>{
  if(plans.length!==jobs.length)throw new JigCheckError('structure')
  const pages=layoutJig(plans,jig)
  const files:Record<string,Uint8Array>={}
  let size=0,verified=0
  function add(name:string,body:string|Uint8Array){
    const data=typeof body==='string'?strToU8(body):body
    size+=data.byteLength
    if(size>96*1024*1024)throw new JigCheckError('memory')
    files[name]=data
  }
  for(const page of pages){
    const svg=jigSvg(plans,page)
    await checkJigPage(svg,jig,page,plans,jobs,progress)
    verified+=page.slots.length
    add(loadName(page.page),svg)
  }
  if(verified!==plans.length)throw new JigCheckError('structure')
  add('slots.csv',jigCsv(pages))
  add('loads.csv',loadCsv(pages))
  add('checklist.pdf',jigProof(jig,pages,lang))
  add('jig.json',jigSettings(jig))
  add('READ-ME.txt',instructions(plans.length,pages.length,repeats(jobs)))
  return {
    name:'qrkiln-jig-'+plans.length+'-'+pages.length+'-loads.zip',mime:'application/zip',
    data:zipSync(files,{level:5,mtime:new Date(2026,0,1)})
  }
}
