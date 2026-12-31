import QRCode from 'qrcode'
import { dateAt, minutes, overnight } from './model'
import type { Person, Plan } from './model'

type Pen = CanvasRenderingContext2D
const ink = '#20264c', lime = '#e6fa74', paper = '#fffef9', muted = '#525b70'
const sans = '"Manrope Variable", Manrope, "Microsoft YaHei", "PingFang SC", Arial, sans-serif'
const mono = '"IBM Plex Mono", Consolas, Menlo, monospace'
const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')

function label(c: Pen, value: string, x: number, y: number, width: number, size: number,
  color = ink, weight = 700, face = sans, align: CanvasTextAlign = 'left') {
  c.fillStyle = color
  c.font = `${weight} ${size}px ${face}`
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(value, x, y, width)
}

// Balance long names across two lines without splitting combining marks or emoji.
function nameplate(c: Pen, name: string) {
  c.font = `800 92px ${sans}`
  const width = (text: string) => c.measureText(text).width
  if (width(name) <= 935) {
    label(c, name, 52, 172, 690, 92, paper, 800)
    return
  }
  const parts = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter().segment(name), s => s.segment)
    : Array.from(name)
  let best = Infinity, split = 0
  for (let i = 1; i < parts.length; i++) {
    const a = parts.slice(0, i).join(''), b = parts.slice(i).join('')
    const penalty = /\s$/.test(a) || /^\s/.test(b) ? 0 : 160
    const score = Math.max(width(a), width(b)) + penalty
    if (score < best) { best = score; split = i }
  }
  for (const [i, line] of [parts.slice(0, split), parts.slice(split)].entries()) {
    label(c, line.join('').trim(), 54, 136 + i * 73, 690, 61, paper, 800)
  }
}

function date(iso: string, zh: boolean, year: boolean) {
  const [y, m, d] = iso.split('-').map(Number)
  if (zh) return (year ? y + '年' : '') + m + '月' + d + '日'
  return months[m - 1] + ' ' + d + (year ? ', ' + y : '')
}

function header(c: Pen, plan: Plan, name: string, zh: boolean) {
  c.fillStyle = ink
  c.fillRect(0, 0, 1080, 354)
  // Draw the ticket mark inline so the card is ready synchronously, even offline.
  c.fillStyle = lime
  c.fillRect(56, 42, 66, 44)
  c.fillStyle = ink
  for (const x of [56, 122]) {
    c.beginPath()
    c.arc(x, 64, 6.6, 0, 2 * Math.PI)
    c.fill()
  }
  c.strokeStyle = ink
  c.lineWidth = 5.7
  c.beginPath()
  c.moveTo(69, 64)
  c.lineTo(78, 73)
  c.lineTo(93, 55)
  c.stroke()
  for (let y = 42; y < 86; y += 13) c.fillRect(102, y, 6, 7)
  label(c, zh ? '码窑排班' : 'QRKiln Rota', 142, 65, 580, 40, lime, 800)
  nameplate(c, name)
  const range = [plan.week, dateAt(plan.week, 6)].map(day => date(day, zh, true)).join('  –  ')
  label(c, range, 55, 289, 682, 39, '#e2e5f4', 600)

  c.fillStyle = '#525978'
  c.fillRect(776, 48, 2, 258)
  label(c, zh ? '版本' : 'REVISION', 929, 95, 210, 31, paper, 700, sans, 'center')
  const rev = pad(plan.revision)
  label(c, rev, 925, 210, 215, rev.length > 2 ? 109 : 156, lime, 800, sans, 'center')
}

function shift(when: string, zh: boolean) {
  return when ? when.replace('-', ' – ') : zh ? '休息' : 'Off'
}

function row(c: Pen, i: number, iso: string, now: string, before: string | undefined, zh: boolean) {
  const y = 354 + 138 * i
  const changed = before !== undefined && now !== before
  if (changed) {
    c.fillStyle = lime
    c.fillRect(0, y, 1080, 138)
    c.fillStyle = ink
    c.fillRect(0, y, 10, 138)
  }
  if (i > 0) {
    c.fillStyle = '#22274c32'
    c.fillRect(54, y, 972, 2)
  }
  const mid = y + (changed ? 47 : 71)
  const weekday = zh ? '周' + '一二三四五六日'[i] : days[i]
  label(c, weekday, 54, mid, 110, 42, ink, 800)
  label(c, date(iso, zh, false), 188, mid, 159, 35, muted, 600)
  label(c, shift(now, zh), 378, mid, 505, now ? 63 : 49,
    now || changed ? ink : muted, 700, now ? mono : sans)
  if (now && overnight(now)) {
    c.beginPath()
    c.roundRect(920, mid - 30, 105, 60, 15)
    c.fillStyle = ink
    c.fill()
    label(c, '+1', 972, mid + 2, 84, 42, paper, 700, mono, 'center')
  }
  if (changed) {
    label(c, zh ? '已调整' : 'CHANGED', 54, y + 103, 272, 31, ink, 800)
    const old = shift(before, zh) + (before && overnight(before) ? '  +1' : '')
    label(c, (zh ? '原班次   ' : 'Was   ') + old, 378, y + 103, 645, 36, ink, 500)
  }
}

function calendar(c: Pen, qr: string, zh: boolean) {
  const { modules } = QRCode.create(qr, { errorCorrectionLevel: 'M' })
  // Keep a four-module quiet zone and align the origin to a whole pixel even
  // at half resolution. A half-pixel phase blurs every edge on the 6px grid.
  const side = 384, step = Math.floor(side / (modules.size + 8))
  const edge = Math.floor((side - modules.size * step) / 4) * 2
  c.fillStyle = '#fff'
  c.fillRect(642, 1350, side, side)
  c.fillStyle = ink
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) c.fillRect(642 + edge + x * step, 1350 + edge + y * step, step, step)
    }
  }
  label(c, zh ? '扫码获取日历' : 'Scan for calendar', 834, 1760, 402, 32, ink, 700, sans, 'center')
}

function stub(c: Pen, shifts: string[], previous: string[] | null, zh: boolean, qr: string) {
  c.fillStyle = '#f3f3ed'
  c.fillRect(0, 1320, 1080, 480)
  c.strokeStyle = '#83879a'
  c.lineWidth = 3
  c.setLineDash([13, 12])
  c.beginPath()
  c.moveTo(34, 1320)
  c.lineTo(1046, 1320)
  c.stroke()
  c.setLineDash([])

  const total = shifts.reduce((n, when) => n + minutes(when), 0)
  const count = shifts.filter(Boolean).length
  const h = Math.floor(total / 60), m = total % 60
  const duration = zh ? `${h} 小时 ${pad(m)} 分` : `${h}h ${pad(m)}m`
  const countText = zh ? `共 ${count} 个班次` : count === 1 ? '1 shift' : `${count} shifts`
  label(c, zh ? '本周排班时长' : 'WEEKLY TOTAL', 56, 1419, 540, 35, muted, 700)
  label(c, duration, 50, 1526, 552, zh ? 72 : 96, ink, 800)
  label(c, countText, 56, 1621, 540, 46, ink, 700)
  const crosses = (s: string) => s && overnight(s)
  if (shifts.some(crosses) || previous?.some(crosses)) {
    label(c, zh ? '+1 表示次日下班' : '+1 means next day', 56, 1725, 545, 37, muted, 600)
  }
  if (qr) calendar(c, qr, zh)
}

/** Render the preview and the exported PNG from the same personal schedule. */
export function drawCard(plan: Plan, person: Person, previous: string[] | null,
  zh: boolean, qr: string, canvas = document.createElement('canvas')): HTMLCanvasElement {
  canvas.width = 1080
  canvas.height = 1800
  const c = canvas.getContext('2d')
  if (!c) throw new Error('Canvas is unavailable')
  c.save()
  c.beginPath()
  c.roundRect(0, 0, 1080, 1800, 43)
  c.clip()
  c.fillStyle = paper
  c.fillRect(0, 0, 1080, 1800)
  header(c, plan, person.name, zh)
  person.days.forEach((day, i) => row(c, i, dateAt(plan.week, i), day, previous?.[i], zh))
  stub(c, person.days, previous, zh, qr)
  c.globalCompositeOperation = 'destination-out'
  for (const x of [0, 1080]) {
    c.beginPath()
    c.arc(x, 1320, 31, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
  return canvas
}
