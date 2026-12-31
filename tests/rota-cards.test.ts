import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import jsQR from 'jsqr'
import QRCode from 'qrcode'
import { drawCard } from '../src/rota/cards'
import { personalLink, readLink, sample } from '../src/rota/share'

function ticket() {
  const canvas = createCanvas(1, 1)
  const context = canvas.getContext('2d')
  const copy: string[] = []
  const draw = context.fillText.bind(context)
  context.fillText = (s, x, y, w) => {
    copy.push(s)
    draw(s, x, y, w)
  }
  return { canvas, context, copy, element: canvas as unknown as HTMLCanvasElement }
}

function scan(png: Awaited<ReturnType<typeof loadImage>>, width: number) {
  const height = width * 5 / 3
  const ctx = createCanvas(width, height).getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(png, 0, 0, width, height)
  return jsQR(ctx.getImageData(0, 0, width, height).data, width, height)?.data
}

test('both the exported ticket and a phone-size copy recover only the selected row from the QR', async () => {
  const { plan, base } = sample(true, '2026-12-28')
  const person = plan.staff[1], prior = base!.staff[1].days
  // This matrix used to become unreadable when a 45 px margin was halved.
  person.id = base!.staff[1].id = '25d572511305efd6'
  const url = personalLink(plan, person, base, true)
  const { canvas, element, copy, context } = ticket()
  const safe = { ...plan, get staff(): never { throw Error('Read another employee') } }
  const initial = structuredClone({ person, prior })
  assert.equal(drawCard(safe, person, prior, true, url, element), element)
  assert.deepEqual({ person, prior }, initial)
  assert.deepEqual([canvas.width, canvas.height], [1080, 1800])
  assert.ok(copy.includes(person.name))
  assert.ok(!copy.some(s => s.includes(plan.staff[0].name) || s.includes(person.id)))
  for (const word of ['02', '2026年12月28日  –  2027年1月3日', '原班次   16:00 – 23:00',
    '37 小时 00 分', '共 5 个班次', '+1 表示次日下班', '扫码获取日历']) assert.ok(copy.includes(word))
  assert.equal(copy.filter(s => s === '+1').length, 2)
  assert.equal(copy.filter(s => s === '已调整').length, 1)
  assert.equal(context.getImageData(1, 1320, 1, 1).data[3], 0)
  const png = await loadImage(canvas.toBuffer('image/png'))
  for (const width of [1080, 540, 432, 324]) {
    const decoded = scan(png, width)
    assert.equal(decoded, url, 'PNG width ' + width)
    const record = readLink(new URL(decoded).hash)
    assert.equal(record.plan.staff.length, 1)
    assert.deepEqual(record.plan.staff[0].days, person.days)
    assert.deepEqual(record.base?.staff[0].days, prior)
  }
})

test('English date text does not interfere with the QR detector on the scaled card', async () => {
  const { plan, base } = sample(false, '2026-12-28')
  const person = plan.staff[1]
  person.id = base!.staff[1].id = 'a881c649d9b262cc'
  const url = personalLink(plan, person, base, false)
  const { canvas, element } = ticket()
  drawCard(plan, person, base!.staff[1].days, false, url, element)
  const png = await loadImage(canvas.toBuffer('image/png'))
  for (const width of [540, 432, 360, 324]) assert.equal(scan(png, width), url, 'PNG width ' + width)
})

test('preserves four white modules on every side and paints an integer grid', () => {
  const { plan } = sample(false, '2024-02-26')
  const person = plan.staff[0]
  person.id = 'a881c649d9b262cc'
  const url = personalLink(plan, person, null, false)
  const { element, context } = ticket()
  drawCard(plan, person, null, false, url, element)
  const bits = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules
  const side = 384, pitch = Math.floor(side / (bits.size + 8))
  const margin = Math.floor((side - bits.size * pitch) / 4) * 2
  assert.equal(margin % 2, 0)
  assert.ok(margin >= 4 * pitch)
  const image = context.getImageData(642, 1350, side, side).data
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const row = Math.floor((y - margin) / pitch), col = Math.floor((x - margin) / pitch)
    const dark = row >= 0 && col >= 0 && row < bits.size && col < bits.size && bits.get(row, col)
    const i = (y * side + x) * 4
    assert.equal(image[i], dark ? 32 : 255)
    assert.equal(image[i + 3], 255)
  }
})

test('shows previous overnight assignments, new shifts and cancellations without counting old hours', () => {
  const { plan } = sample(false, '2024-02-26')
  plan.revision = 9999
  const person = plan.staff[0]
  person.name = 'M'.repeat(24)
  person.days = ['', '13:15-19:45', '', '', '', '', '']
  const prior = ['21:30-02:00', '', '', '', '', '', '']
  const { element, copy, context } = ticket()
  drawCard(plan, person, prior, false, 'https://example.org/', element)
  assert.equal(copy.filter(s => /^M+$/.test(s)).join(''), person.name)
  for (const word of ['9999', 'Feb 29', 'Mar 3', 'Was   21:30 – 02:00  +1', 'Was   Off',
    '6h 30m', '1 shift', '+1 means next day']) assert.ok(copy.includes(word))
  assert.equal(copy.filter(s => s === 'CHANGED').length, 2)
  assert.deepEqual([...context.getImageData(40, 397, 1, 1).data], [230, 250, 116, 255])

  // Reusing a preview canvas must clear the prior person's name, QR and changes.
  copy.length = 0
  drawCard(plan, { ...person, name: 'Rae', days: Array(7).fill('') }, null, false, '', element)
  assert.ok(copy.includes('0h 00m') && copy.includes('0 shifts'))
  assert.equal(copy.filter(s => s === 'Off').length, 7)
  assert.doesNotMatch(copy.join(' '), /CHANGED|next day|Scan|MMMM/)
  assert.equal(jsQR(context.getImageData(642, 1350, 384, 384).data, 384, 384), null)
})
