import {strToU8,zipSync} from 'fflate'
import {pressPng,pressSvg} from './pressArt'
import {csvTable} from './pressInput'
import {pressProof} from './pressProof'
import type {PressPlan,PressGrid,PressCode,PressLang,PressPaper} from './pressTypes'

export type PressFormat='svg'|'png'
export type PressRead=(code:PressCode,grid:PressGrid,format:PressFormat,bytes:Uint8Array<ArrayBuffer>)=>Promise<boolean>
export class PressReadError extends Error{
  constructor(readonly row:number, readonly format:PressFormat){
    super('readback')
    this.name='PressReadError'
  }
}

function instructions(plan:PressPlan,paper:PressPaper,lang:PressLang){
  const {grid:g,codes}=plan
  const mm=g.mm+' mm',res=g.effectiveDpi.toFixed(1)+' ppi'
  const actual=paper==='letter'?'US Letter':'A4'
  const repeats=codes.filter(c=>c.item.firstRow).length
  const lines=lang==='zh'?[
    '二维码印刷交付包',
    '',
    codes.length+' 份图案，'+mm+'，版本 '+g.version+'，纠错等级 '+g.level+'。',
    '每个图案四边均含 4 个白色模块。请保留白边，不要裁切或拉伸。',
    '纸质排版首选 SVG。PNG 边长 '+g.pixels+' px，按所选边长放置时为 '+res+'。',
    '',
    'index.csv 含原网址和标签。请确认接收人有权看到这些资料。',
    'report.csv 只核对图像读回的内容。SVG 与 PNG 各经一次独立解码，MATCH 表示字节相符。',
    '重复网址有 '+repeats+' 行。first_row 记录相同网址首次出现的数据行，表头不计入。',
    'NOT_VISITED 表示软件没有访问网址，无法验证页面、媒体内容或后续跳转。',
    '',
    'proof.pdf 是 '+actual+' 实尺寸核对单。请按 100% 打印，关掉适应页面，量一下 20 mm 标尺。',
    '请用目标手机逐码扫描并核对最终排版。仅在确认网址可信时打开，检查目的页面是否与章节相符。',
    '在 manual-review.csv 记录实物扫码、目标页面、复核人和备注。不要把数字检查当成纸样验收。',
  ]:[
    'QR artwork for print',
    '',
    codes.length+' graphics at '+mm+'. QR version '+g.version+', error correction '+g.level+'.',
    'Keep the four white modules on every side. Do not crop or stretch the artwork.',
    'Use SVG for print layouts. Each PNG is '+g.pixels+' px square, or '+res+' at the requested size.',
    '',
    'index.csv contains the original URLs and labels. Share it only with the intended recipient.',
    'report.csv describes the images. A separate decoder checked the final SVG and PNG. MATCH means the bytes agree.',
    'There are '+repeats+' repeat rows. first_row points to the earliest data row with the same URL, excluding headers.',
    'NOT_VISITED means the software did not open the link, verify the page or follow any redirects.',
    '',
    'Print proof.pdf on '+actual+' at 100%. Disable fit to page and measure the 20 mm scale.',
    'Scan the final layout with a target phone. Open only trusted destinations and check their contents against each chapter.',
    'Log physical scans, content checks, reviewer and notes in manual-review.csv. Digital checks cannot certify a printed copy.'
  ]
  return lines.join('\r\n')+'\r\n'
}

/** Only called after every final graphic passes its own rasterized read.
 * Manual review columns deliberately start empty. No URL lookup is implied. */
function manifests({codes,grid:g}:PressPlan){
  const index=csvTable([['row','name','label','url','png','svg'],...codes.map(({item:i})=>
    [i.row,i.stem,i.label,i.url,'PNG/'+i.stem+'.png','SVG/'+i.stem+'.svg'])])
  const report=csvTable([['row','name','version','level','side_mm','module_mm','modules','quiet_modules','pixels','ppi','svg_read','png_read','first_row','link_check'],
    ...codes.map(({item:i})=>[i.row,i.stem,g.version,g.level,g.mm,g.pitch.toFixed(6),g.modules,4,g.pixels,g.effectiveDpi.toFixed(2),
      'MATCH','MATCH',i.firstRow??'','NOT_VISITED'])])
  const manual=csvTable([['row','name','printed_scan','destination_review','reviewed_by','notes'],...codes.map(({item:i})=>[i.row,i.stem,'','','',''])])
  return {'index.csv':strToU8(index),'report.csv':strToU8(report),'manual-review.csv':strToU8(manual)}
}

export async function pressBundle(plan:PressPlan,paper:PressPaper,lang:PressLang,scan:PressRead,
    progress?:(count:number)=>void,signal?:AbortSignal){
  const parts:Record<string,Uint8Array>={}
  const {codes,grid}=plan
  if(!codes.length||codes.length>100) throw new RangeError('count')
  for(const [k,code] of codes.entries()){
    const base=code.item.stem
    if(!/^[A-Za-z][A-Za-z0-9_-]{0,15}-[0-9]{3,4}$/.test(base)||k+1!==code.item.row||('PNG/'+base+'.png') in parts){
      throw new RangeError('name')
    }
    for(const format of ['svg','png'] as const) {
      signal?.throwIfAborted()
      const bytes=format==='png'?pressPng(code,grid):new TextEncoder().encode(pressSvg(code,grid))
      let matched=false
      try{matched=await scan(code,grid,format,bytes)}catch{matched=false}
      signal?.throwIfAborted()
      if(matched!==true) throw new PressReadError(code.item.row,format)
      parts[format.toUpperCase()+'/'+base+'.'+format]=bytes
      progress?.(k*2+(format==='png'?2:1))
    }
  }
  signal?.throwIfAborted()
  Object.assign(parts,manifests(plan))
  parts['proof.pdf']=pressProof(plan,paper,lang)
  parts['README.txt']=strToU8(instructions(plan,paper,lang))
  return zipSync(parts,{level:6,mtime:new Date(2026,0,1)})
}
