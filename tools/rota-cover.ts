/** npm dependencies installed, run from the repo via node --import tsx tools/rota-cover.ts */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { GlobalFonts, Image } from '@napi-rs/canvas'
import jsQR from 'jsqr'
import { createCanvas } from './canvas'
import { drawCard } from '../src/rota/cards'
import { personalLink, sample } from '../src/rota/share'

GlobalFonts.registerFromPath('node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2', 'Newsreader')
GlobalFonts.registerFromPath('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', 'IBM Plex Mono')
const { plan, base } = sample(false, '2027-01-04')
const mira = plan.staff[0]
mira.id = base!.staff[0].id = '0a4b2027cafe0001'
const link = personalLink(plan, mira, base, false)
const ticket = createCanvas(1080, 1800)
drawCard(plan, mira, base!.staff[0].days, false, link, ticket as unknown as HTMLCanvasElement)

const ink = '#20264c', lime = '#e6fa74', white = '#fffef9'
const poster = createCanvas(1200, 630)
const c = poster.getContext('2d')
c.fillStyle = ink
c.fillRect(0, 0, 1200, 630)
c.fillStyle = lime
c.fillRect(696, 0, 504, 630)
c.strokeStyle = '#20264c60'
c.lineWidth = 2
c.setLineDash([7, 8])
c.beginPath()
c.moveTo(733, 4)
c.lineTo(733, 629)
c.stroke()
c.setLineDash([])
for (const y of [0, 630]) {
  c.beginPath()
  c.arc(733, y, 17, 0, 2 * Math.PI)
  c.fillStyle = ink
  c.fill()
}

const logo = new Image(90, 90)
logo.src = readFileSync('src/rota/mark.svg')
await logo.decode()
c.drawImage(logo, 48, 44, 85, 85)
c.fillStyle = white
c.font = '800 39px Manrope'
c.letterSpacing = '-1.5px'
c.fillText('QRKiln', 133, 101)
c.font = '500 39px Manrope'
c.fillText('Rota', 264, 101)

c.font = '550 99px Newsreader'
c.letterSpacing = '-4px'
c.fillText('One shift card', 60, 256, 586)
c.fillStyle = lime
c.fillText('per person.', 60, 353, 586)
c.font = '520 29px Manrope'
c.fillStyle = '#e0e3f3'
c.letterSpacing = '-0.6px'
c.fillText('See what changed. Scan the code to', 64, 443, 570)
c.fillText('save shifts to your phone’s calendar.', 64, 484, 570)
c.fillStyle = white
c.font = '500 20px "IBM Plex Mono"'
c.letterSpacing = '1px'
c.fillText('FREE   /   OPEN SOURCE', 64, 572)

// Use the application's unmodified ticket and verify its personal link after scaling.
c.save()
c.translate(965, 315)
c.rotate(0.056)
c.shadowColor = '#10163650'
c.shadowBlur = 27
c.shadowOffsetX = 1
c.shadowOffsetY = 12
c.imageSmoothingQuality = 'high'
c.drawImage(ticket, -168, -280, 336, 560)
c.restore()
const code = jsQR(c.getImageData(0, 0, 1200, 630).data, 1200, 630)
assert.equal(code?.data, link)
mkdirSync('examples/rota', { recursive: true })
writeFileSync('examples/rota/rota-share.png', poster.toBuffer('image/png'))
