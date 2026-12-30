import { zlibSync } from 'fflate'
import { BatchError, layout } from './batch'
import type { Plan, Ring } from './types'

const PAPER = { a4: [210, 297], letter: [215.9, 279.4] } as const
const PT = 72 / 25.4
const SIDE = 6, TOP = 8, FOOT = 22, GAP = 2
const ascii = new TextEncoder()

// PDF numeric tokens cannot use scientific notation. 0.1 micron precision
// keeps the vector outlines far more accurate than a printer's resolution.
function num(value: number) {
  if (!Number.isFinite(value)) throw new RangeError('Invalid print geometry')
  return String(Math.round(value * 10000) / 10000)
}

function rgb(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new RangeError('Invalid print color')
  return [1, 3, 5].map(i => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ') + ' rg'
}

function path(rings: Ring[]) {
  const commands: string[] = []
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i]
      commands.push(num(x) + ' ' + num(y) + (i ? ' l' : ' m'))
    }
    commands.push('h')
  }
  return commands.join('\n')
}

// Only fixed ASCII instructions and page counts use PDF fonts. All user
// lettering is already outlined by the planner, including non-Latin glyphs.
function footer(w: number, format: keyof typeof PAPER, page: number, total: number) {
  const x = w / 2 - 3
  const label = format === 'a4' ? 'A4' : 'US Letter'
  const number = 'Page ' + page + ' of ' + total
  const numberX = w - 8 - 3.1 * (4.168 + 0.556 * (String(page).length + String(total).length))
  const labelX = numberX - 8 - 2.9 * (format === 'a4' ? 1.223 : 4.224)
  const commands = [
    '0.73 G 0.14 w',
    '8 19.5 m ' + num(w - 8) + ' 19.5 l S',
    '31.5 12 m 31.5 15.2 l S',
    num(numberX - 4) + ' 12 m ' + num(numberX - 4) + ' 15.2 l S',
    '0.16 g BT /B 3.1 Tf 8 12.5 Td (Print at 100%) Tj ET',
    '0.34 g BT /R 2.9 Tf 35.5 12.5 Td (Turn off "Fit to page") Tj ET',
    'BT /R 2.9 Tf ' + num(x - 12) + ' 12.5 Td (20 mm) Tj ET',
    'BT /R 2.9 Tf ' + num(labelX) + ' 12.5 Td (' + label + ') Tj ET',
    '0.16 g BT /B 3.1 Tf ' + num(numberX) + ' 12.5 Td (' + number + ') Tj ET',
    '0.22 G 0.18 w ' + num(x) + ' 12.3 m ' + num(x + 20) + ' 12.3 l S',
  ]
  for (let i = 0; i <= 20; i++) {
    const y = i % 10 === 0 ? 15.2 : i % 5 === 0 ? 14.2 : 13.3
    commands.push(num(x + i) + ' 12.3 m ' + num(x + i) + ' ' + y + ' l S')
  }
  return commands.join('\n')
}

/** Vector cut sheets with real-world dimensions and no external resources.
 * The PDF contains no source text, URI actions, filenames or document info. */
export function printSheet(items: Plan[], format: 'a4' | 'letter'): Uint8Array<ArrayBuffer> {
  if (!items.length) throw new BatchError('empty')
  const [w, h] = PAPER[format]
  const pages = layout(items, w - 2 * SIDE, h - TOP - FOOT, GAP, 0)
  let usedW = 0, usedH = 0
  for (const page of pages) {
    for (const { x, y, index } of page) {
      usedW = Math.max(usedW, x + items[index].width)
      usedH = Math.max(usedH, y + items[index].height)
    }
  }
  // Register the same grid across sheets, including sparse final pages.
  // Center a full grid. If the spare strip can fit another part, preserve
  // it as a single piece of stock instead of leaving two narrow offcuts.
  const inset = (spare: number, smallest: number) =>
    spare < smallest + GAP ? spare / 2 : Math.min(8, spare / 2)
  const left = SIDE + inset(w - 2 * SIDE - usedW, Math.min(...items.map(i => i.width)))
  const top = TOP + inset(h - TOP - FOOT - usedH, Math.min(...items.map(i => i.height)))

  const chunks: Uint8Array[] = []
  let bytes = 0
  const offsets = [0]
  function append(data: string | Uint8Array) {
    const chunk = typeof data === 'string' ? ascii.encode(data) : data
    chunks.push(chunk)
    bytes += chunk.length
  }
  function object(dictionary: string, stream?: Uint8Array) {
    const id = offsets.length
    offsets.push(bytes)
    append(id + ' 0 obj\n<< ' + dictionary + ' >>\n')
    if (stream) {
      append('stream\n')
      append(stream)
      append('\nendstream\n')
    }
    append('endobj\n')
  }

  append('%PDF-1.7\n%')
  append(Uint8Array.of(0xe2, 0xe3, 0xcf, 0xd3, 10))
  object('/Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None /Duplex /Simplex >>')
  const kids = pages.map((_, i) => (5 + i * 2) + ' 0 R').join(' ')
  object('/Type /Pages /Count ' + pages.length + ' /Kids [' + kids + ']' +
    ' /MediaBox [0 0 ' + num(w * PT) + ' ' + num(h * PT) + ']' +
    ' /Resources << /Font << /R 3 0 R /B 4 0 R >> >>')
  object('/Type /Font /Subtype /Type1 /BaseFont /Helvetica')
  object('/Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold')

  pages.forEach((page, i) => {
    const commands = ['q ' + PT + ' 0 0 ' + PT + ' 0 0 cm', '0.54 G 0.12 w 1 j']
    for (const { x, y, index } of page) {
      const item = items[index]
      // Use the packer's rows from the top down. Plan Y increases downwards,
      // while PDF Y increases upwards. Both QR and caption must stay upright.
      commands.push(
        'q 1 0 0 -1 ' + num(left + x) + ' ' + num(h - top - y) + ' cm',
        rgb(item.paper), path(item.body), 'B*',
        rgb(item.ink), path(item.marks), 'f*', 'Q',
      )
    }
    commands.push(footer(w, format, i + 1, pages.length), 'Q')
    const stream = zlibSync(ascii.encode(commands.join('\n')), { level: 4 })
    object('/Type /Page /Parent 2 0 R /Contents ' + (6 + i * 2) + ' 0 R')
    object('/Length ' + stream.length + ' /Filter /FlateDecode', stream)
  })
  const xref = bytes
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n')
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n')
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n')
  const result = new Uint8Array(bytes)
  let cursor = 0
  for (const chunk of chunks) {
    result.set(chunk, cursor)
    cursor += chunk.length
  }
  return result
}
