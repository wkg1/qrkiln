import QRCode from 'qrcode'
import { circle, mapRings, rounded, traceGrid } from './contours'
import type { Job, Settings, Plan, Ring, Shape } from './types'

export const PALETTES = [
  ['#ffcf36', '#22231f'], ['#f7f5ed', '#192025'], ['#b3edcf','#143c32'],
  ['#b6d8ff','#182e61'], ['#ffb399','#4b2026'], ['#d7c4fc','#3b2458']
] as const

export const defaults: Settings = {
  shape:'keytag', width:48, base:2.4, relief:.6,
  paper:PALETTES[0][0], ink:PALETTES[0][1], ecc:'M', nozzle:.4
}

export type Labeler = (text:string) => {rings:Ring[], width:number, height:number}

export class PlanError extends Error {
  constructor(public code: 'payload'|'long'|'shape'|'label'|'font'|'settings'|'link'|'network'|'password') {
    super(code)
  }
}

export function linkValue(raw:string) {
  const value=raw.trim()
  if (!value || /[\s\\]/.test(value)) throw new PlanError('link')
  let url: URL
  try {
    url = new URL(value)
  } catch { throw new PlanError('link') }
  if (!/^https?:\/\//i.test(value) || !url.hostname || url.username || url.password) throw new PlanError('link')
  return value
}

export function wifiValue(ssid:string,password:string,open:boolean,hidden:boolean) {
  if (!ssid.trim()) throw new PlanError('network')
  if (!open && !password) throw new PlanError('password')
  const quote=(s:string) => s.replace(/[\\;,":]/g,'\\$&')
  return 'WIFI:T:'+(open?'nopass':'WPA')+';S:'+quote(ssid)+';'+
    (open?'':'P:'+quote(password)+';')+(hidden?'H:true;':'')+';'
}

export function profile(shape:Shape, w:number, hasLabel:boolean) {
  let h:number, field:number, y:number, body:Ring[], hole:Plan['hole']
  const labelBand = hasLabel ? .205*w : 0
  let labelCenter:number, labelWidth=.8*w, labelMax=.115*w
  if (shape==='disc') {
    h=w
    field=w*(hasLabel?.604:.653)
    y=w*(hasLabel?.143:.1735)
    body=[circle(w/2,w/2,w/2,160)]
    labelCenter=w*.818
    labelWidth=.545*w
    labelMax=.092*w
  } else {
    field=w*.916
    if (shape==='keytag') {
      const top=Math.max(10,w*.23)
      y=top
      const shoulder=.212*w
      h=top+w+labelBand
      const r=.077*w
      body=[rounded([[0,shoulder],[shoulder,0],[w-shoulder,0],[w,shoulder],[w,h],[0,h]],[r,r,r,r,r*1.32,r*1.32])]
      hole={x:w/2,y:top*.519,r:Math.min(4,Math.max(2.6,w*.056))}
      body.push(circle(hole.x,hole.y,hole.r,64).reverse())
    } else if (shape==='tile') {
      y=(w-field)/2
      h=w+labelBand
      const r=.102*w
      body=[rounded([[0,0],[w,0],[w,h],[0,h]],[r,r,r,r])]
    } else if (shape==='arch') {
      y=.345*w
      h=y+field+.055*w+labelBand
      const r=.069*w
      const lower = rounded([[0,.5*w],[w,.5*w],[w,h],[0,h]],[r,r,r,r])
      body=[[...circle(w/2,w/2,w/2,80,Math.PI),...lower.filter(p=>p[1]>h-1.1*r)]]
    } else throw new PlanError('shape')
    labelCenter=y+field+.091*w
  }
  return {height:h,field,y,body,hole,labelCenter,labelWidth,labelMax}
}

export function makePlan(job: Job, config:Settings, outline?:Labeler): Plan {
  if (!job.payload.trim()) throw new PlanError('payload')
  if (new TextEncoder().encode(job.payload).length > 512) throw new PlanError('long')
  const {width:w,base,relief,nozzle,ecc} = config
  if (!(w>=32&&w<=160 && base>=1&&base<=8 && relief>=.2&&relief<=2 && nozzle>=.2&&nozzle<=1 &&
     ['L','M','Q','H'].includes(ecc) && [config.paper,config.ink].every(s=>/^#[a-f0-9]{6}$/i.test(s)))) throw new PlanError('settings')
  const label = job.label.trim()
  if (Array.from(label).length>32 || /[\x00-\x1f\x7f]/.test(label)) throw new PlanError('label')
  const p = profile(config.shape,w,!!label)
  let code: QRCode.QRCode
  try { code = QRCode.create(job.payload,{errorCorrectionLevel:ecc}) }
  catch {throw new PlanError('long')}
  const cells=code.modules.size, pitch=p.field/(cells+8)
  const qr={x:(w-cells*pitch)/2,y:p.y+4*pitch,size:cells*pitch,cells,pitch}
  const marks=mapRings(traceGrid(code.modules.data,cells,cells,.08),qr.x,qr.y,pitch)
  let labelHeight=0
  if (label) {
    if (!outline) throw new PlanError('font')
    const art = outline(label)
    if (!art.width || !art.height || !art.rings.length) throw new PlanError('font')
    const scale=Math.min(p.labelWidth/art.width,p.labelMax/art.height)
    labelHeight=art.height*scale
    marks.push(...mapRings(art.rings,(w-art.width*scale)/2,p.labelCenter-labelHeight/2,scale))
  }
  return {...config, height:p.height, body:p.body, marks, hole:p.hole, qr, label, labelHeight}
}

export function luminance(hex:string) {
  const [r,g,b]=[1,3,5].map(i=>{
    const c=parseInt(hex.slice(i,i+2),16)/255
    return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4
  })
  return r*.2126+g*.7152+b*.0722
}

export function diagnose(p:Plan) {
  const pitch=p.qr.pitch
  const contrast=(luminance(p.paper)+.05)/(luminance(p.ink)+.05)
  const small = pitch < p.nozzle*2 - 1e-7
  const lowContrast = contrast < 4.5
  const smallText = !!p.label && p.labelHeight < p.nozzle*(/[^\x20-\x7e]/.test(p.label)?16:9)
  const ideal = Math.ceil(p.width*p.nozzle*2/pitch-1e-7)
  return {small,lowContrast,smallText,contrast,ideal}
}
