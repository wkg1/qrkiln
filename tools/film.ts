/** Optional silent product demonstration. Requires FFmpeg with libx264.
 * Run after npm ci, with the same two demo slices as compare-slices.ts.
 * No photographs, external assets, credentials or uploaded customer data.
 */
import {createCanvas} from './canvas'
import {GlobalFonts} from '@napi-rs/canvas'
import {readFileSync,writeFileSync,statSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
import {drawFlat} from '../src/art'
import {lettering} from '../src/lettering'
import {drawModel,home} from '../src/render'
import {makePlan,defaults} from '../src/plan'
import {parseList} from '../src/batch'
import {onBed} from '../src/plates'
import {inspectSlice} from '../src/sliceScan'
import {expectedSheets} from '../src/sliceReport'
import {readToolpath,type Stroke} from '../src/gcode'
import {appUrl} from '../src/locale'

const [normal,tuned,lang,mode]=process.argv.slice(2)
if(!normal||!tuned||!['en','zh'].includes(lang)||!['frames','movie'].includes(mode))
  throw Error('Usage: node --import tsx tools/film.ts standard.gcode fill0.gcode en|zh frames|movie')
const t=(a:string,b:string)=>lang==='zh'?a:b
GlobalFonts.registerFromPath('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2','Mono')
const jobs=parseList(readFileSync('public/tables.csv','utf8'))
const setup={...defaults,width:47}
const make=(w:number)=>jobs.map(j=>makePlan(j,{...setup,width:w},lettering))
const plate=make(47), large=make(48)
const plate47=onBed(plate,220),plate48=onBed(large,220)
assert.deepEqual(plate47.map(p=>p.length),[12])
assert.deepEqual(plate48.map(p=>p.length),[8,4])
const studio=makePlan({payload:appUrl,label:'QRKILN'},defaults,lettering)
const [targets]=expectedSheets(jobs,setup,220)
const tag=plate[0],qr=tag.qr
const cx=targets[0].x+qr.x+3.5*qr.pitch,cy=targets[0].y+tag.height-qr.y-3.5*qr.pitch
const read=async(file:string,angle:number)=>{
  assert.ok(statSync(file).size<64*1024*1024)
  const g=readFileSync(file,'utf8')
  assert.ok(g.includes('; fill_angle = '+angle+'\n')||g.includes('; fill_angle = '+angle+'\r\n'))
  const result=await inspectSlice(g,targets,setup)
  const top=result.rows.filter(r=>r.top).length,stack=result.rows.filter(r=>r.stack).length
  assert.equal(stack,12)
  assert.equal(top,angle===45?0:12)
  const strokes:Stroke[]=[]
  readToolpath(g,.4,s=>{
    const r=qr.pitch*3.8
    if(s.z===3&&s.tool===1&&Math.abs(s.x0-cx)<=r&&Math.abs(s.x1-cx)<=r&&Math.abs(s.y0-cy)<=r&&Math.abs(s.y1-cy)<=r)strokes.push(s)
  })
  assert.ok(strokes.length>7)
  return {angle,top,stack,strokes}
}
const a=await read(normal,45),b=await read(tuned,0)
const fps=30,duration=16,width=1280,height=720
const stage=createCanvas(width,height),c=stage.getContext('2d')
const ctx=c as unknown as CanvasRenderingContext2D
const art=createCanvas(633,603)
const ink='#20221f',soft='#52574e',paper='#eff0ec',gold='#ffce35',snow='#fcfcf8',green='#156945'
const ease=(x:number)=>x<0?0:x>1?1:x*x*(3-2*x)
const lift=(s:number)=>1-(1-Math.min(Math.max(0,s),1))**4
const mix=(a:number,b:number,x:number)=>a+(b-a)*x
const rect=(x:number,y:number,w:number,h:number,color:string,r=0)=>{
  c.fillStyle=color
  if(!r)c.fillRect(x,y,w,h)
  else {c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
}
function text(s:string,x:number,y:number,size:number,color=ink,w=800,limit=1120,align:'left'|'center'|'right'='left'){
  c.font=w+' '+size+'px '+(w===500?'Mono, "Microsoft YaHei"':'Manrope, "Microsoft YaHei", sans-serif')
  c.letterSpacing=(w===500?.1:size*-.035)+'px'
  c.fillStyle=color
  c.textAlign=align
  const natural=c.measureText(s).width
  assert.ok(natural<limit*1.15,'Label too long: '+s+' '+natural)
  c.fillText(s,x,y,limit)
}
function brand(k:number,dark=false){
  c.save()
  c.translate(64,43)
  rect(0,0,46,46,gold,12)
  for(const [x,y] of [[8,8],[25,8],[8,25]]){rect(x,y,13,13,ink);rect(x+4,y+4,5,5,gold)}
  rect(25,25,5,5,ink);rect(33,25,5,13,ink);rect(25,33,9,5,ink)
  text('QRKiln',60,36,38,dark?snow:ink)
  c.restore()
  text(['01    /    CSV','02    /    3MF','03    /    G-CODE','04    /    MIT'][k],1216,76,21,dark?snow:soft,500,400,'right')
}
function words(lines:string[],s:number,y:number,size:number,max:number,color=ink){
  lines.forEach((line,i)=>{
    const v=lift((s-i*.095)/.55)
    c.save();c.globalAlpha=v
    text(line,63,y+i*size*1.13+32*(1-v),size,color,800,max)
    c.restore()
  })
}
function model(p:typeof studio,s:number,tilt:number,x=590){
  drawModel(art.getContext('2d') as unknown as CanvasRenderingContext2D,p,
    {...home,angle:s,tilt,zoom:1.013})
  c.drawImage(art,x,93)
}
function opening(s:number){
  rect(0,0,width,height,paper)
  for(let y=110;y<660;y+=19)for(let x=648;x<1230;x+=19){
    rect(x,y,2,2,'#cad0c6')
  }
  brand(0)
  words([t('一张表格','One CSV.'),t('12 个桌号','12 QR tags.')],s+.45,250,88,563)
  text(t('每一行都有自己的菜单链接。','A different menu link on every tag.'),65,416,29,soft,600,535)
  for(let j=0;j<3;j++){
    const v=lift((s-.12-j*.13)/.46)
    c.save();c.globalAlpha=v
    const y=465+j*55+12*(1-v)
    rect(65,y,486,47,j===0?gold:'#fff',8)
    text('0'+(j+1),81,y+31,20,ink,500)
    text('/menu?t=0'+(j+1),170,y+31,20,ink,500)
    text('TABLE 0'+(j+1),420,y+31,20,ink,500)
    c.restore()
  }
  model(tag,-.34+.31*ease(s/3.42),.27+.44*ease(s/3.3))
}
function bed(x:number,y:number,w:number){
  rect(x,y,w,w,'#343834',11)
  for(let i=10;i<220;i+=10){
    const color=i%50?'#484c48':'#606661'
    rect(x+w*i/220,y,1,w,color)
    rect(x,y+w*i/220,w,1,color)
  }
}
function layout(s:number){
  rect(0,0,width,height,snow)
  brand(1)
  const step=ease((s-1.13)/1.25)
  const picked=step>.52
  words(picked?[t('12 件','12 tags.'),t('一版打完','One plate.')]:[t('12 件','12 tags.'),t('需要两版','Two plates.')],s+.28,242,78,510)
  const w=mix(48,47,step).toFixed(1)
  rect(66,398,236,67,gold,12)
  text(w+' mm',184,443,34,ink,500,200,'center')
  text(t('220 毫米平台 · 间距 3 毫米','220 mm bed  /  3 mm gaps'),66,536,25,soft,600,460)
  text(t('调整尺寸后，先确认再生产。','Confirm the new size before printing.'),66,579,24,soft,600,470)
  const left=mix(556,657,step),top=mix(198,108,step),span=mix(306,526,step)
  bed(left,top,span)
  c.save();c.globalAlpha=1-step
  bed(898,198,306)
  c.restore()
  const old=plate48.flat(),fresh=plate47[0]
  for(let i=0;i<12;i++){
    const from=old.find(z=>z.index===i)!,to=fresh.find(z=>z.index===i)!
    const v=ease((s-1.15-(i%4)*.04)/1.16)
    const x=mix((i<8?556:898)+306*from.x/220,657+526*to.x/220,v)
    const y=mix(198+306*(220-from.y-large[i].height)/220,108+526*(220-to.y-plate[i].height)/220,v)
    c.save()
    c.translate(x,y)
    drawFlat(ctx,plate[i],mix(306/220*48/47,526/220,v))
    c.restore()
  }
  text('48 mm  >  47 mm',930,675,21,soft,500,460,'center')
}
function tile(sample:typeof a,x:number,s:number){
  const steady=ease(s/.25)
  const y=222+(1-steady)*22
  c.save();c.globalAlpha=steady
  rect(x,y,556,310,'#383c36',22)
  const unit=222/(qr.pitch*7.85)
  const px=x+142,py=y+149
  rect(px-113,py-113,226,226,snow,12)
  c.save()
  c.translate(px,py)
  c.scale(unit,-unit)
  c.lineCap='round'
  const n=Math.ceil(lift((s-.05)/1.65)*sample.strokes.length)
  for(let j=0;j<n;j++){
    const p=sample.strokes[j]
    c.strokeStyle=ink;c.lineWidth=p.width
    c.beginPath();c.moveTo(p.x0-cx,p.y0-cy);c.lineTo(p.x1-cx,p.y1-cy);c.stroke()
  }
  if(n&&n<sample.strokes.length){
    const p=sample.strokes[n-1]
    c.beginPath();c.arc(p.x1-cx,p.y1-cy,.24,0,2*Math.PI);c.fillStyle=gold;c.fill()
  }
  c.restore()
  text(sample.angle+'° '+t('填充','fill'),x+287,y+77,36,snow,750,230)
  text(t('顶层匹配','Top matches'),x+287,y+122,22,'#d2d5ce',600,226)
  const v=lift((s-1.20)/.48)
  c.globalAlpha=v*steady
  text(sample.top+'/12',x+282,y+211,76,sample.top===12?'#8be7be':'#ffae89',800,239)
  text(t('叠加 12/12','Stack 12/12'),x+287,y+265,23,snow,500,219)
  c.restore()
}
function scan(s:number){
  rect(0,0,width,height,ink)
  brand(2,true)
  words([t('切片后，再扫一次。','Scan the sliced nozzle paths.')],s+.25,173,57,1148,snow)
  tile(a,64,s);tile(b,660,s-.13)
  text(t('顶层定位图案 · 同一批 12 件 · PrusaSlicer 2.9.8 与 jsQR','Top-layer finder detail  /  Same 12 tags  /  PrusaSlicer 2.9.8 + jsQR'),67,600,24,snow,600,1144)
  text(t('路径模拟，仍需试打一件并扫码。','Simulation only. Print and scan one physical sample first.'),67,647,24,'#c2c8bc',600)
}
function end(s:number){
  rect(0,0,width,height,paper)
  brand(3)
  words([t('在本机制作','Make it offline.'),t('用自己的内容','Sell your own'),t('接单销售','finished tags.')],s+.18,223,73,610)
  text('3MF / STL / SVG / PNG / PDF',67,483,23,soft,500,544)
  rect(65,526,517,72,ink,11)
  text('github.com/wkg1/qrkiln',91,573,31,gold,500,470)
  text(t('免费开源 · 可自愿赞助','Free and open source. Optional support.'),67,646,24,green,700,555)
  model(studio,-.26+.26*ease(s/1.35),.48-.42*ease(s/1.3))
}
function render(time:number){
  if(time<3.3)opening(time)
  else if(time<7.25)layout(time-3.3)
  else if(time<12.25)scan(time-7.25)
  else end(time-12.25)
  for(const point of [3.3,7.25,12.25]){
    const v=(time-point)/.23
    if(Math.abs(v)<1)rect(0,0,width*(v<0?ease(1+v):1),height,gold)
    if(v>=0&&v<1){
      c.save();c.beginPath();c.rect(0,0,width*ease(v),height);c.clip()
      if(point===3.3)layout(v*.23)
      else if(point===7.25)scan(v*.23)
      else end(v*.23)
      c.restore()
    }
  }
  rect(0,height-6,width*time/duration,6,gold)
}
if(mode==='frames'){
  for(const time of [1.8,4.2,6.6,11,15.5]){
    render(time)
    writeFileSync('release/film-'+lang+'-'+time+'.png',stage.toBuffer('image/png'))
  }
}else{
  const destination='release/qrkiln-'+lang+'.mp4'
  const ffmpeg=spawn('ffmpeg',['-hide_banner','-v','error','-f','rawvideo','-pix_fmt','rgba','-s',width+'x'+height,
    '-r',String(fps),'-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','medium','-crf','17',
    '-pix_fmt','yuv420p','-movflags','+faststart','-n',destination],{windowsHide:true,stdio:['pipe','ignore','inherit']})
  const end=once(ffmpeg,'close')
  for(let frame=0;frame<duration*fps;frame++){
    render(frame/fps)
    if(!ffmpeg.stdin.write(stage.data()))await once(ffmpeg.stdin,'drain')
  }
  ffmpeg.stdin.end()
  assert.equal((await end)[0],0)
  console.log(destination)
}
