/** Rebuild both Soundings galleys from the first eight Press records.
 * Every illustration and every line of prose is original to this sample.
 * Run with node --import tsx tools/proof-demo.ts. No network access. */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import QRCode from 'qrcode'

const source = new URL('../examples/press/chapters.csv', import.meta.url)
const directory = new URL('../examples/proof/', import.meta.url)
const rows = readFileSync(source, 'utf8').trim().split(/\r?\n/).slice(1, 9).map((line, i) => {
  const match = /^(https:\/\/example\.org\/audio\/\d{3}),([A-Za-z ]+)$/.exec(line)
  assert.ok(match && Number(match[1].slice(-3)) === i + 1, 'Unexpected sample CSV')
  return { url: match[1], title: match[2] }
})
assert.equal(rows.length, 8)

const notes = [
  {
    clock: '05:12', spot: 'South spit', track: '01:42',
    prose: 'In the dark I took the tide line for a length of rope. By sunrise I could pick out its separate threads. A gull feather. A strip of blue net. A thousand little shells, each holding a spoonful of sky. A plover walked the whole length of it without once stepping off.',
    cue: 'Catch the thin hiss behind each wave.',
  },
  {
    clock: '05:38', spot: 'East quay', track: '02:16',
    prose: 'Someone in the last house on the quay has put a kettle on. A square of kitchen light lies across the water. The boats rock so gently that the square stays whole until a loose oar turns in its rowlock and draws a line straight through the middle.',
    cue: 'Can you hear the oar turn twice?',
  },
  {
    clock: '06:10', spot: 'The narrows', track: '01:08',
    prose: 'At ten past six the first ferry comes round the point. For a moment I can see every window on the upper deck. One passenger lifts a hand. I wave back. Only when the boat is well past me do I feel the engine through the soles of my shoes.',
    cue: 'Feel the low note grow under the gulls.',
  },
  {
    clock: '08:24', spot: 'North point', track: '02:35',
    prose: 'There are two ways to find the tower in fog. You can wait for the white wall to show through, or you can stand at the foot of the cliff and clap. This morning the wall sent my hands back to me before I could see a single stone.',
    cue: 'Count the beats between clap and echo.',
  },
  {
    clock: '11:03', spot: 'Old salt pans', track: '01:57',
    prose: 'The salt worker lends me her rake. It is lighter than it looks. I pull it once across the pink water and a neat ridge of crystals gathers at my feet. She smooths out my crooked furrow with the side of her boot and we begin again.',
    cue: 'Listen for the rasp of wood on salt.',
  },
  {
    clock: '13:46', spot: 'The shallows', track: '03:04',
    prose: 'I lower the microphone over the side of the dinghy. Below the weeds a little silver fish is picking at a rock. The headphones fill with a dry crackle, like a log just catching fire. I take them off. Up here the boat is almost perfectly still.',
    cue: 'Follow the clicks from left to right.',
  },
  {
    clock: '16:22', spot: 'Signal hill', track: '01:21',
    prose: 'The flags fall against the mast all at once. In the pause I hear a bicycle bell from the village below. Then the cloth fills on the other side of the pole. Across the bay, one white sail after another swings round to meet the new wind.',
    cue: 'Find the bell in the gap between gusts.',
  },
  {
    clock: '19:51', spot: 'West cove', track: '02:48',
    prose: 'I choose a stone with a white belt and set it just within reach of the water. A wave rolls it over. Another takes it away. By the time I close my notebook, a stone with two white belts has come to rest in exactly the same place.',
    cue: 'Stay for the rattle as the water leaves.',
  },
]

// Local art coordinates run from (0, 0) to (620, 360), top left to bottom right.
// A small set of inks, cut shapes and fine overprinted lines join the plates.
const navy = '152f42', deep = '0e2639', blue = '245976', sea = '247d83', jade = '48a49a'
const aqua = '89c9bc', mint = 'c3dfcf', fog = 'dde7d9', paper = 'fffdf7', cream = 'fff1ce'
const gold = 'efaa2e', lemon = 'ffd45e', vermilion = 'd9593f', blush = 'f7ad85', sand = 'f2d7a0'
const n = (v: number) => String(+v.toFixed(4))
const shade = new Map<string, string>()
function rgb(hex: string) {
  if (!shade.has(hex)) {
    assert.match(hex, /^[0-9a-f]{6}$/)
    shade.set(hex, [0, 2, 4].map(i => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' '))
  }
  return shade.get(hex)!
}

function canvas(seed: number) {
  const ops: string[] = []
  const op = (line: string) => { ops.push(line) }
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
  function shape(col: string, path: string, stroke = 0) {
    op(rgb(col) + (stroke ? ' RG ' + n(stroke) + ' w ' : ' rg ') + path + (stroke ? ' S' : ' f'))
  }
  function rect(col: string, x: number, y: number, w: number, h: number) {
    shape(col, [x, y, w, h].map(n).join(' ') + ' re')
  }
  function line(col: string, width: number, ...xy: number[]) {
    shape(col, xy.map((v, i) => n(v) + (i === 1 ? ' m' : i % 2 ? ' l' : '')).join(' '), width)
  }
  function oval(col: string, x: number, y: number, rx: number, ry = rx, stroke = 0) {
    const a = rx * 0.552285, b = ry * 0.552285
    const c = (...p: number[]) => ' ' + p.map(n).join(' ') + ' c'
    shape(col, n(x + rx) + ' ' + n(y) + ' m' + c(x + rx, y + b, x + a, y + ry, x, y + ry) +
      c(x - a, y + ry, x - rx, y + b, x - rx, y) + c(x - rx, y - b, x - a, y - ry, x, y - ry) +
      c(x + a, y - ry, x + rx, y - b, x + rx, y) + ' h', stroke)
  }
  function place(x: number, y: number, scale: number, draw: () => void, angle = 0) {
    const a = scale * Math.cos(angle), b = scale * Math.sin(angle)
    op('q ' + [a, b, -b, a, x, y].map(n).join(' ') + ' cm')
    draw()
    op('Q')
  }
  function gull(x: number, y: number, size: number, angle = 0, color = navy) {
    place(x, y, size, () =>
      shape(color, '-22 -5 m -14 -9 -5 -6 0 -1 c 5 -6 15 -9 23 -6 c 12 -6 6 -1 0 4 c -8 -3 -15 -6 -22 -5 c'), angle)
  }
  function glints(y: number, bottom: number, count: number, col: string, length = 26, x = 0, w = 620) {
    for (let i = 0; i < count; ++i) {
      const u = x + rand() * w, v = y + (bottom - y) * rand()
      line(col, 0.65 + 1.4 * rand(), u, v, u + 2 + length * rand(), v)
    }
  }
  function cloud(x: number, y: number, s: number, color = paper) {
    place(x, y, s, () => {
      shape(color, '0 0 m 10 -4 22 -6 37 -6 c 44 -17 63 -24 74 -15 c 81 -15 88 -13 91 -7 c 103 -9 117 -7 132 0 c')
      line(color, 1.8, -23, 4, 77, 4)
      line(color, 1, 82, 4, 112, 4)
    })
  }
  function pebble(x: number, y: number, size: number, angle: number, color: string, stripe = false) {
    place(x, y, size, () => {
      shape(color, '-30 1 m -30 -10 -14 -19 1 -19 c 18 -20 31 -10 31 3 c 30 12 12 17 -3 17 c -20 18 -30 13 -30 1 c')
      if (stripe) shape(cream, '-15 -16 m -12 -17 -9 -18 -6 -18 c 0 -6 5 4 17 14 c 14 15 10 16 7 16 c -2 10 -10 -3 -15 -16 c')
      else shape(sand, '-22 -6 m -16 -12 -8 -15 1 -15 c -9 -13 -15 -11 -22 -6 c')
    }, angle)
  }
  return { ops, op, rand, shape, rect, line, oval, place, gull, glints, cloud, pebble }
}
type Art = ReturnType<typeof canvas>

function tide(a: Art) {
  const { rect, oval, line, shape, cloud, gull, glints, place, pebble, rand } = a
  rect(cream, 0, 0, 620, 160)
  oval(gold, 389, 95, 56)
  cloud(46, 78, 1.18, paper)
  cloud(451, 55, 0.9, paper)
  gull(255, 46, 0.92, -0.08)
  gull(220, 63, 0.55, 0.14)
  gull(294, 62, 0.42, -0.09)
  shape(aqua, '0 93 m 54 86 116 121 159 111 c 211 100 242 130 323 137 c 0 149 l')
  shape(blue, '622 73 m 585 91 567 78 536 107 c 517 123 471 118 444 140 c 622 140 l')
  shape(sea, '0 113 m 82 105 100 122 138 120 c 156 119 224 139 251 139 c 0 140 l')
  rect(jade, 0, 139, 620, 221)
  rect(sea, 0, 152, 620, 12)
  glints(142, 191, 49, mint)
  glints(141, 189, 28, cream, 37, 341, 79)
  shape(aqua, '0 218 m 136 169 338 214 461 183 c 526 166 562 163 620 165 c 620 360 l 0 360 l')
  shape(sea, '0 219 m 103 187 176 219 248 208 c 170 229 87 204 0 254 c')
  shape(paper, '0 300 m 110 219 350 266 457 220 c 504 201 588 171 620 175 c 620 360 l 0 360 l')
  shape(sand, '0 331 m 139 249 361 280 479 223 c 536 194 589 184 620 185 c 620 360 l 0 360 l')
  shape(cream, '0 355 m 181 266 387 292 512 220 c 534 209 585 194 620 194 c 620 360 l 0 360 l')
  shape(paper, '0 280 m 124 214 292 255 413 215 c 527 182 551 177 608 172 c', 2.2)
  shape(paper, '54 242 m 47 231 149 221 213 228 c 190 224 98 227 54 242 c')
  // The plover's reflection is broken by the last strip of water.
  place(366, 250, 1.14, () => {
    shape(sea, '-40 4 m -25 -1 8 -3 22 2 c 10 7 -15 8 -40 4 c')
    line(sea, 1.8, -30, 11, 6, 10)
    line(navy, 2.7, -8, -28, -11, -7, -5, 0, 2, 0)
    line(navy, 2.4, 6, -28, 12, -18, 25, -13, 29, -13)
    shape(navy, '-48 -37 m -30 -35 -9 -60 9 -54 c 15 -78 38 -68 37 -54 c 36 -48 25 -46 24 -38 c 21 -27 -2 -16 -19 -26 c')
    shape(paper, '-24 -33 m -7 -34 1 -45 14 -47 c 17 -45 25 -46 27 -47 c 20 -34 18 -18 -5 -21 c -12 -22 -20 -28 -24 -33 c')
    shape(navy, '6 -45 m 10 -47 l 22 -42 l 19 -36 l')
    shape(sand, '-37 -35 m -18 -42 -12 -55 11 -53 c 1 -41 -17 -33 -37 -35 c')
    oval(cream, 28, -58, 2.5)
    oval(navy, 28, -58, 1.1)
    shape(navy, '35 -57 m 56 -54 l 35 -52 l')
  })
  for (let i = 0; i < 45; i++) {
    const x = rand() * 620, y = 377 - x * 0.18 + rand() * 72 - 42
    if (i % 4) line(gold, 1.5 + rand(), x, y, x + rand() * 5, y)
    else pebble(x, y, 0.12 + rand() * 0.2, -0.4, i % 3 ? blue : vermilion)
  }
  // Wind-bent marram grass, cut in two inks.
  for (let i = 0; i < 21; i++) {
    place(568 + rand() * 75, 373, 0.67 + rand() * 0.66,
      () => shape(i % 4 ? navy : sea, '0 0 m -8 -46 -38 -86 -86 -103 c -61 -98 -3 -70 10 0 c'), rand() * 1.27 - 0.52)
  }
}

function harbour(a: Art) {
  const { rect, oval, line, shape, glints, place, rand } = a
  rect(navy, 0, 0, 620, 360)
  for (let i = 0; i < 29; i++) {
    const x = 620 * rand(), y = 125 * rand(), s = 0.6 + rand()
    line(cream, s, x, y, x + s, y)
  }
  oval(cream, 163, 79, 33)
  oval(navy, 180, 66, 33)
  shape(blue, '0 147 m 78 114 115 160 174 143 c 256 119 310 157 413 122 c 510 99 566 102 620 81 c 620 228 l 0 228 l')
  rect(sea, 0, 189, 620, 171)
  rect(aqua, 0, 191, 620, 7)
  shape(navy, '0 150 m 57 148 l 81 156 l 131 158 l 156 174 l 176 174 l 207 191 l 0 191 l')
  glints(198, 356, 74, blue, 65)
  glints(203, 353, 39, aqua, 26)
  glints(197, 266, 24, cream, 19, 118, 34)
  rect(deep, 314, 166, 306, 43)
  line(aqua, 2, 320, 171, 620, 171)
  for (let i = 0; i < 6; ++i) {
    const base = 346 + i * 48
    place(base, 167, i % 2 ? 0.91 : 1, () => {
      const h = [34, 54, 43, 74, 45, 61][i]
      rect(i === 3 ? cream : i % 2 ? sea : aqua, 0, -h, 44, h)
      rect(deep, 27, -h - 19, 6, 19)
      shape(deep, '-4 ' + (-h) + ' m 21 ' + (-h - 19) + ' l 48 ' + (-h) + ' l')
      rect(navy, 18, -18, 10, 18)
      for (let j = 0; j < 3; j++) rect((i + j) % 3 ? navy : lemon, 6 + j * 13, -h + 7, 6, 10)
      if (h > 48) for (const x of [6, 32]) rect(i === 3 ? gold : blue, x, -h + 24, 6, 10)
    })
    if (i === 3 || i === 1) glints(210, 311, 33, gold, 16, base + 7, 23)
    rect(blue, base, 176, 2, 28)
  }
  function skiff() {
    line(mint, 1, -57, -8, -5, -133, 60, -5)
    line(deep, 3.1, -5, -146, -5, -2)
    shape(vermilion, '-3 -144 m 32 -137 l -3 -131 l')
    line(navy, 3.2, -5, -34, 45, -34)
    rect(cream, -24, -22, 51, 16)
    rect(blue, -19, -19, 12, 8)
    rect(blue, -4, -19, 12, 8)
    shape(deep, '-75 -12 m -14 -3 44 -5 77 -14 c 64 5 l 43 14 l -46 14 l')
    shape(cream, '-75 -12 m -14 -3 44 -5 77 -14 c 75 -10 l 36 -1 -28 2 -71 -8 c')
    shape(blue, '-52 20 m -7 15 14 17 49 19 c 35 24 -41 25 -52 20 c')
  }
  place(116, 231, 0.81, skiff, 0.025)
  place(249, 254, 1.36, skiff, -0.028)
  shape(deep, '0 282 m 354 360 l 0 360 l')
  for (const [x, y] of [[10, 215], [114, 272], [575, 222], [502, 260]]) {
    rect(deep, x, y, 25, 140)
    oval(aqua, x + 12, y, 12.5, 3)
    line(blue, 2, x + 4, y + 7, x + 4, y + 78)
  }
  shape(cream, '15 235 m 68 323 121 307 135 290 c', 2)
  shape(deep, '505 276 m 542 297 595 285 632 225 c', 4)
}

function ferry(a: Art) {
  const { rect, oval, line, shape, glints, cloud, gull, place, rand } = a
  rect(mint, 0, 0, 620, 360)
  oval(lemon, 465, 90, 60)
  cloud(302, 62, 0.85, cream)
  cloud(75, 93, 1.53)
  shape(jade, '0 132 m 38 114 l 66 110 l 116 130 l 191 145 l 358 168 l 492 121 l 513 125 l 576 95 l 628 83 l 620 197 l 0 197 l')
  shape(blue, '0 163 m 37 156 83 167 152 153 c 221 133 319 175 398 177 c 489 182 518 126 627 135 c 620 206 l 0 206 l')
  rect(sea, 0, 190, 620, 182)
  rect(jade, 0, 206, 620, 47)
  glints(196, 357, 62, aqua)
  glints(203, 345, 33, mint, 31, 421, 93)
  shape(navy, '55 248 m 157 247 208 231 315 254 c 378 259 420 237 478 244 c 440 280 325 285 203 267 c')
  shape(paper, '-10 245 m 73 251 129 239 208 236 c 157 246 94 258 18 265 c 63 266 174 254 200 256 c 125 272 42 279 -10 274 c')
  place(289, 199, 1, () => {
    // Rigging, pennants, exhaust stack and saloon.
    line(navy, 2, -83, -85, -83, 0)
    line(navy, 1.3, -83, -82, -139, 4)
    line(navy, 3.5, 76, -131, 76, -50)
    line(navy, 2, 57, -110, 96, -110)
    line(navy, 1.5, 76, -123, 165, -3)
    line(navy, 1.5, 76, -123, -17, -52)
    shape(vermilion, '74 -128 m 29 -121 l 74 -115 l')
    shape(vermilion, '-42 -45 m -53 -93 l -14 -93 l -4 -45 l')
    shape(navy, '-53 -93 m -14 -93 l -11 -82 l -50 -82 l')
    rect(cream, -101, -39, 213, 44)
    rect(navy, -109, -45, 231, 7)
    for (let i = 0; i < 12; ++i) rect(i % 3 ? navy : blue, -96 + 17.3 * i, -34, 13, 17)
    shape(paper, '24 -46 m 22 -73 l 108 -73 l 104 -46 l')
    rect(vermilion, 19, -77, 95, 5)
    for (let i = 0; i < 5; ++i) rect(navy, 29 + 15.4 * i, -68, 11.2, 13)
    line(navy, 2, -148, -13, 161, -13)
    for (let i = 0; i < 21; ++i) line(navy, 1.3, -145 + 15 * i, -13, -145 + 15 * i, 4)
    shape(navy, '-165 -1 m -88 6 89 13 183 -17 c 173 8 155 37 127 45 c -120 45 l')
    shape(vermilion, '-139 26 m -26 36 56 32 156 19 c 147 33 134 43 120 44 c -120 44 l')
    shape(cream, '-165 -1 m -88 6 89 13 183 -17 c 178 -10 l 68 16 -92 12 -160 4 c')
    for (let i = 0; i < 12; ++i) oval(cream, -97 + 17 * i, 18, 2.9)
    for (const x of [-66, 65]) {
      oval(vermilion, x, -6, 8.5)
      oval(cream, x, -6, 4.4)
    }
  })
  shape(cream, '377 245 m 435 243 418 230 454 219 c 444 236 473 234 518 235 c 458 245 427 247 377 245 c')
  glints(258, 320, 30, paper, 60, 29, 353)
  for (let i = 0; i < 22; i++) {
    const y = 292 + rand() * 73
    place(596 * rand(), y, 0.5 + 1.6 * rand(), () =>
      shape(navy, '0 0 m 19 -8 25 -5 44 -2 c 29 -2 21 -3 17 1 c'))
  }
  gull(135, 56, 1.3, -0.14)
  gull(186, 37, 0.58, 0.14)
  gull(535, 174, 0.56, -0.28, cream)
}

function tower(a: Art) {
  const { rect, line, shape, oval, glints, cloud, gull, place } = a
  rect(cream, 0, 0, 620, 360)
  oval(gold, 153, 123, 76)
  cloud(187, 125, 1.3)
  cloud(19, 71, 0.87)
  shape(jade, '0 158 m 80 153 93 190 183 192 c 225 195 241 220 301 214 c 302 249 l 0 249 l')
  rect(sea, 0, 224, 620, 140)
  glints(226, 360, 88, mint, 35)
  shape(blue, '0 276 m 125 304 190 243 302 256 c 338 257 363 287 459 259 c 417 332 l 0 370 l')
  shape(paper, '130 316 m 183 315 204 276 243 294 c 270 308 303 270 346 268 c 317 278 270 327 237 315 c 186 303 178 333 130 316 c')
  shape(navy, '620 174 m 537 182 l 449 191 l 399 208 l 390 234 l 343 257 l 328 278 l 283 312 l 296 324 l 240 363 l 630 368 l')
  shape(jade, '620 171 m 539 166 504 181 453 184 c 416 188 406 210 377 221 c 461 197 518 204 620 193 c')
  shape(sea, '378 223 m 464 191 565 206 620 191 c 620 224 l 466 218 l 407 232 l')
  shape(blue, '327 285 m 379 257 l 491 239 l 447 266 l 389 268 l 345 299 l')
  shape(blue, '497 362 m 537 299 l 587 253 l 631 250 l 620 275 l 553 321 l 533 361 l')
  for (let i = 0; i < 15; i++) line(sea, 1.9, 340 + i * 15, 341 - i * 5, 366 + i * 15, 308 - i * 5)
  // Lantern gallery and keeper's cottage.
  place(442, 193, 1.04, () => {
    rect(paper, 33, -39, 76, 36)
    shape(vermilion, '26 -39 m 51 -60 l 94 -60 l 117 -39 l')
    rect(navy, 55, -29, 10, 25)
    rect(blue, 77, -30, 11, 12)
    line(navy, 3, 92, -57, 92, -71)
    shape(navy, '-39 6 m -24 -112 l 25 -112 l 41 6 l')
    shape(paper, '-34 5 m -22 -111 l 20 -111 l 27 5 l')
    shape(mint, '9 -111 m 21 -111 l 36 5 l 15 5 l')
    rect(navy, -12, -80, 9, 16)
    rect(blue, -11, -44, 8, 15)
    rect(navy, -15, -14, 15, 20)
    rect(navy, -35, -116, 70, 7)
    rect(blue, -23, -129, 46, 13)
    rect(navy, -20, -149, 40, 21)
    rect(lemon, -15, -146, 30, 15)
    for (const x of [-7, 5]) rect(navy, x, -147, 2, 16)
    shape(vermilion, '-26 -148 m 0 -168 l 26 -148 l')
    line(navy, 2.5, 0, -160, 0, -178)
    line(navy, 2.5, -37, -134, 37, -134)
    for (let i = -3; i <= 3; i++) line(navy, 1.7, 11 * i, -134, 11 * i, -114)
  })
  gull(295, 66, 1.35, 0.21)
  gull(238, 42, 0.85, -0.2)
  gull(71, 192, 0.68, -0.15)
  shape(deep, '0 357 m 60 318 l 74 321 l 114 307 l 150 360 l')
}

function salt(a: Art) {
  const { rect, shape, line, glints, oval, cloud, gull, place, rand } = a
  rect(mint, 0, 0, 620, 130)
  oval(paper, 478, 68, 38)
  cloud(112, 54, 1.17, cream)
  shape(jade, '0 77 m 40 62 56 88 103 81 c 152 75 178 98 232 93 c 300 88 337 116 398 113 c 533 109 576 71 620 72 c 620 146 l 0 146 l')
  rect(sea, 0, 117, 620, 31)
  glints(118, 140, 37, mint)
  rect(sand, 0, 137, 620, 223)
  shape(blush, '0 144 m 241 141 l 158 187 l 0 190 l')
  shape(aqua, '256 141 m 410 141 l 475 177 l 195 186 l')
  shape(gold, '426 141 m 620 141 l 620 174 l 500 176 l')
  shape(jade, '0 198 m 138 195 l 0 270 l')
  shape(vermilion, '170 195 m 489 185 l 567 233 l 77 261 l')
  shape(blush, '173 200 m 491 189 l 558 231 l 87 256 l')
  shape(sea, '515 184 m 620 182 l 620 230 l 598 230 l')
  shape(aqua, '43 279 m 570 246 l 620 281 l 620 360 l 0 360 l 0 310 l')
  shape(jade, '58 282 m 567 251 l 612 278 l 615 282 l 564 258 l 51 288 l')
  shape(cream, '34 272 m 585 240 l 605 251 l 574 245 l 43 280 l')
  glints(204, 230, 41, cream, 16, 172, 286)
  glints(300, 348, 41, cream, 24, 10, 591)
  // Low piles of sea salt, the edge of the pan and a resting rake.
  function heap() {
    shape(paper, '-65 1 m -39 -5 -18 -44 -2 -42 c 21 -42 34 -3 74 0 c 43 5 -19 8 -65 1 c')
    shape(mint, '-2 -42 m 18 -42 34 -3 74 0 c 55 5 22 3 6 3 c 18 -5 4 -30 -2 -42 c')
    shape(sea, '-65 1 m -18 5 29 5 74 0 c 57 9 18 16 -65 1 c')
    for (let i = 0; i < 8; i++) {
      const x = -rand() * 25, y = -rand() * 14
      line(sand, 1.3, x, y, x + 1, y - 1)
    }
  }
  place(91, 142, 0.62, heap)
  place(165, 142, 0.94, heap)
  place(337, 186, 0.88, heap)
  place(464, 181, 0.63, heap)
  place(472, 242, 1.5, heap)
  shape(navy, '0 306 m 73 298 l 147 311 l 211 343 l 555 325 l 620 298 l 620 360 l 0 360 l')
  place(94, 309, 1.7, heap)
  place(233, 344, 1.31, heap)
  place(367, 346, 0.8, heap)
  place(461, 315, 1, () => {
    line(navy, 10, -80, 0, 83, 0)
    line(gold, 4, -80, -3, 83, -3)
    line(navy, 8, 0, 0, 0, -180)
    line(gold, 2.2, -2, -10, -2, -180)
    for (let i = -7; i < 8; i++) line(deep, 4, i * 10, 3, i * 10, 14)
    line(deep, 4, -43, 0, -2, -39, 42, 0)
  }, 0.56)
  gull(302, 61, 0.67, -0.1)
  gull(261, 68, 0.44, 0.2)
}

function reef(a: Art) {
  const { rect, shape, line, glints, oval, place, rand } = a
  rect(jade, 0, 0, 620, 360)
  shape(aqua, '0 33 m 184 12 331 39 441 14 c 513 4 549 34 620 23 c 620 89 l 428 71 173 125 0 74 c')
  shape(mint, '122 0 m 218 0 l 40 247 l')
  shape(aqua, '232 0 m 433 0 l 171 301 l')
  shape(aqua, '474 0 m 548 0 l 384 186 l')
  shape(sea, '0 209 m 124 155 133 201 297 218 c 401 229 587 111 620 148 c 620 360 l 0 360 l')
  shape(blue, '0 222 m 124 203 210 305 375 268 c 469 232 579 144 620 206 c 620 360 l 0 360 l')
  glints(0, 36, 47, cream, 53)
  glints(21, 57, 32, mint, 25)
  function kelp(x: number, s: number, col: string) {
    place(x, 376, s, () => {
      shape(col, '0 0 m 28 -71 -52 -118 31 -191 c', 3.8)
      for (let i = 0; i < 7; i++) {
        const y = -43 - 19 * i
        const center = 7 - 16 * Math.sin(i * 0.5)
        const rx = 0.64 + rand() * 0.28
        place(center, y, rx, () => {
          shape(col, '0 0 m -43 -18 -4 -44 -29 -78 c 6 -57 -14 -34 0 0 c')
          shape(col, '0 0 m 16 -42 44 -28 51 -72 c 62 -25 17 -24 0 0 c')
        }, i * 0.086)
      }
    })
  }
  for (const x of [44, 137, 493, 591]) kelp(x, 0.51 + rand() * 0.63, navy)
  shape(deep, '0 236 m 39 211 81 284 119 256 c 166 230 196 293 211 303 c 363 254 395 375 497 263 c 526 213 585 232 620 245 c 620 370 l 0 370 l')
  kelp(130, 0.63, jade)
  kelp(545, 0.75, sea)
  function fish() {
    shape(navy, '-35 0 m -35 3 l -63 18 l -57 2 l -63 -19 l')
    shape(navy, '-15 -13 m 0 -26 l 26 -13 l')
    shape(cream, '-38 0 m 2 -29 31 -16 46 -3 c 26 19 1 20 -38 0 c')
    shape(gold, '-31 -4 m 6 -28 35 -12 46 -3 c 14 -10 -1 -10 -31 -4 c')
    for (const i of [-11, 2, 15]) {
      place(i, 0, 1, () => shape(blue, '-3 -11 m -8 -2 -5 5 -2 10 c 0 2 2 -6 -3 -11 c'))
    }
    oval(navy, 32, -4, 3)
  }
  for (const [x, y, s] of [[323, 154, 1.53], [451, 89, 1.01], [415, 230, 0.76],
    [218, 94, 0.63], [331, 61, 0.48], [190, 193, 0.87], [107, 120, 0.41]]) {
    place(x, y, s, fish, -0.16)
  }
  for (let i = 0; i < 42; i++) {
    const t = i * 2.4, r = 30 + rand() * 22
    line(vermilion, 2, 256, 319, 256 + r * Math.cos(t), 319 + r * Math.sin(t))
  }
  oval(vermilion, 256, 319, 25)
  for (let i = 0; i < 20; i++) oval(mint, 343 + rand() * 146, 269 + rand() * 72, 0.8 + rand() * 3.6, undefined, 1.1)
}

function wind(a: Art) {
  const { shape, rect, line, oval, gull, place, rand } = a
  rect(fog, 0, 0, 620, 360)
  oval(lemon, 199, 135, 57)
  shape(aqua, '0 0 m 608 0 l 576 34 493 20 453 47 c 392 90 335 47 266 67 c 201 85 195 134 127 122 c 64 111 36 122 0 129 c')
  shape(blue, '0 0 m 422 0 l 383 23 330 16 291 36 c 235 22 236 73 168 58 c 110 45 75 97 0 91 c')
  for (let i = 0; i < 42; ++i) {
    const x = rand() * 278, y = 40 + rand() * 115
    line(mint, 1.4, x, y, x - 37, y + 24)
  }
  shape(sea, '0 196 m 78 174 143 213 265 193 c 393 168 485 183 620 177 c 620 360 l 0 360 l')
  shape(blue, '0 232 m 91 216 123 251 188 240 c 358 214 408 261 620 198 c 620 360 l 0 360 l')
  shape(navy, '0 270 m 94 247 127 306 252 288 c 422 263 458 309 620 251 c 620 360 l 0 360 l')
  for (let i = 0; i < 53; i++) {
    place(rand() * 620, 203 + rand() * 160, 0.29 + rand() * 0.88,
      () => shape(i % 3 ? aqua : paper, '0 3 m 10 0 8 -13 26 -9 c 11 -12 11 1 50 0 c'), -0.08)
  }
  place(191, 223, 0.85, () => {
    line(navy, 2.8, 0, -106, 0, -1)
    shape(cream, '5 -106 m 70 -9 l 6 -13 l')
    shape(paper, '-3 -87 m -6 -10 l -44 -20 l')
    shape(vermilion, '6 -58 m 28 -70 l 35 -60 l 6 -46 l')
    shape(navy, '-56 -6 m 67 -4 l 43 10 l -27 10 l')
  }, -0.22)
  gull(330, 131, 1.47, -0.44)
  gull(248, 93, 0.74, 0.19)
  gull(276, 55, 0.55, -0.12)
  place(521, 364, 1, () => {
    rect(navy, -8, -345, 16, 382)
    rect(sand, -7, -345, 4, 382)
    oval(navy, 0, -341, 12)
    line(deep, 1.8, -5, -328, -139, 1)
    line(deep, 1.8, 1, -303, 122, -50)
    shape(vermilion, '-10 -320 m -80 -285 -106 -345 -180 -302 c -131 -306 l -166 -268 l -114 -311 -78 -246 -10 -276 c')
    shape(cream, '-62 -307 m -61 -294 -74 -279 -66 -268 c -87 -271 l -97 -286 -77 -292 -82 -309 c')
    shape(gold, '-11 -224 m -69 -206 -95 -255 -158 -215 c -98 -228 -71 -152 -11 -179 c')
    shape(navy, '-55 -220 m -62 -208 -56 -193 -66 -181 c -87 -188 l -79 -202 -88 -217 -82 -226 c')
    line(navy, 4, -12, -320, -12, -276)
    line(navy, 4, -12, -224, -12, -179)
  }, -0.11)
  shape(deep, '0 342 m 76 320 l 134 326 l 231 311 l 267 319 l 422 305 l 620 269 l 620 365 l 0 365 l')
  for (let i = 0; i < 32; i++) {
    place(rand() * 620, 384 - 0.1 * i, 0.17 + rand() * 0.75,
      () => shape(i % 4 ? sea : sand, '0 0 m -8 -41 -62 -59 -99 -66 c -64 -67 -3 -46 7 0 c'), 0.22 * rand())
  }
}

function beach(a: Art) {
  const { rect, line, shape, oval, gull, glints, pebble, rand } = a
  rect(blush, 0, 0, 620, 160)
  oval(cream, 311, 123, 58)
  shape(vermilion, '0 41 m 74 36 123 42 151 55 c 237 40 247 74 312 74 c 274 78 70 65 0 81 c')
  line(gold, 2, 38, 89, 282, 89)
  line(gold, 1.6, 355, 106, 605, 106)
  shape(blue, '0 102 m 96 89 156 139 247 141 c 263 147 l 0 147 l')
  shape(blue, '636 86 m 516 76 497 124 416 134 c 384 146 l 620 148 l')
  rect(sea, 0, 145, 620, 215)
  rect(jade, 0, 161, 620, 23)
  glints(149, 225, 56, aqua)
  for (let i = 0; i < 45; i++) {
    const y = rand() * 95, x = 301 + (rand() - 0.5) * (y + 74)
    line(i % 3 ? cream : gold, 1 + rand() * 1.5, x, y + 146, x + 25 * rand(), y + 146)
  }
  shape(mint, '0 212 m 102 242 208 193 319 226 c 454 265 534 211 620 215 c 620 360 l 0 360 l')
  shape(cream, '0 225 m 97 253 220 214 331 238 c 440 264 499 227 620 224 c 620 360 l 0 360 l')
  shape(blue, '0 245 m 169 253 221 234 327 250 c 470 269 530 237 620 243 c 620 360 l 0 360 l')
  gull(387, 56, 0.77, -0.12)
  gull(428, 62, 0.6, 0.13)
  gull(460, 46, 0.45, -0.22)
  gull(489, 58, 0.33, 0.16)
  const stones = [jade, navy, deep, blush, sea, blue, deep]
  for (let row = 0; row < 5; row++) {
    let x = -18
    while (x < 671) {
      const s = 0.5 + 0.19 * row + rand() * 0.24
      pebble(x, 253 + 17 * row + row * row * 2 + Math.sin(x / 46) * 7, s,
        (rand() - 0.5) * 0.67, stones[Math.floor(rand() * stones.length)], rand() < 0.11)
      x += s * 49
    }
  }
  pebble(298, 306, 1.6, 0.21, navy, true)
  shape(cream, '307 277 m 316 277 l 328 295 325 313 337 325 c 328 330 l 316 310 313 291 307 277 c')
}

const art = [tide, harbour, ferry, tower, salt, reef, wind, beach]
const PT = 72 / 25.4
const seq = (p: number) => String(p).padStart(2, '0')
// ISO A5, portrait. Letterpress-style palettes, real text, no image assets.
const pageW = 148, pageH = 210
const times = [
  250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,
  500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,
  921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,
  556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,
  333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,
  500,500,333,389,278,500,500,722,500,500,444,480,200,480,541,
]

function lengthOf(s: string) {
  let width = 0
  for (const c of s) width += times[c.charCodeAt(0) - 32]
  return width / 1000
}

function wrap(prose: string, mm: number) {
  const lines: string[] = []
  for (const word of prose.split(' ')) {
    const next = lines.length ? lines.at(-1) + ' ' + word : word
    if (!lines.length || mm * lengthOf(next) > 124) lines.push(word)
    else lines[lines.length - 1] = next
  }
  // Carry the final phrase together instead of leaving a single word.
  const tail = lines.length - 1
  if (lines[tail].length < 14) {
    const previous = lines[tail - 1].split(' ')
    while (lines[tail].length < 18) lines[tail] = previous.pop()! + ' ' + lines[tail]
    lines[tail - 1] = previous.join(' ')
  }
  return lines
}

function symbol(url: string) {
  const code = QRCode.create(url, { version: 3, errorCorrectionLevel: 'Q' })
  const { size, data } = code.modules
  const pitch = String(+(26 / (size + 8)).toFixed(10))
  const out = ['q ' + pitch + ' 0 0 ' + pitch + ' 109 164 cm', '0 g']
  for (let y = 0; y < size; ++y) {
    let x = 0
    while (x < size) {
      if (!data[y * size + x]) { x++; continue }
      const start = x++
      while (x < size && data[y * size + x]) x++
      out.push((start + 4) + ' ' + (y + 4) + ' ' + (x - start) + ' 1 re')
    }
  }
  return [...out, 'f', 'Q'].join('\n')
}

function draw(index: number, code: number) {
  const a = canvas(0x050d513 + index)
  const { op, ops, rect, line, place, rand } = a
  const note = notes[index], chapter = rows[index]
  function text(s: string, x: number, y: number, em: number, font = 'F', spacing = 0, color = navy) {
    assert.match(s, /^[\x20-\x7e]+$/)
    const literal = s.replace(/[()\\]/g, '\\$&')
    op(rgb(color) + ' rg BT /' + font + ' ' + n(em) + ' Tf ' + n(spacing) + ' Tc 1 0 0 -1 ' +
      n(x) + ' ' + n(y) + ' Tm (' + literal + ') Tj ET')
  }
  op('q ' + PT + ' 0 0 -' + PT + ' 0 ' + n(pageH * PT) + ' cm')
  rect(paper, 0, 0, pageW, pageH)
  text('SOUNDINGS', 12, 12, 3.55, 'B', 0.92)
  text('A COASTAL JOURNAL', 99.2, 12, 2.9, 'M', 0.45)
  line(navy, 0.22, 12, 15, 136, 15)

  place(12, 20.5, 0.2, () => {
    op('0 0 620 360 re W n 1 j 1 J')
    art[index](a)
  })

  rect(gold, 12, 99.7, 8, 1.3)
  text('CHAPTER ' + seq(index + 1), 23, 101.6, 3.4, 'B', 0.45)
  const site = note.spot.toUpperCase() + '  /  ' + note.clock
  text(site, 136 - site.length * (3.1 * 0.6 + 0.18), 101.6, 3.1, 'M', 0.18)
  text(chapter.title, 11.55, 118, Math.min(12.75, 124 / lengthOf(chapter.title)))
  let em = 5.1
  while (wrap(note.prose, em).length > 5 && em > 4.35) em -= 0.05
  const lines = wrap(note.prose, em)
  assert.ok(lines.length <= 5 && lines.every(s => lengthOf(s) * em <= 124))
  lines.forEach((s, i) => text(s, 12, 128.1 + 6.1 * i, em))

  line(navy, 0.22, 12, 159.5, 136, 159.5)
  text('LISTEN  /  ' + seq(index + 1), 12, 169.8, 3.3, 'B', 0.32)
  text(note.track, 88, 169.8, 3.2, 'M', 0.1)
  text(note.cue, 12, 178.1, 4.7, 'I')
  // Each chapter gets a different miniature sound-wave ornament.
  for (let i = 0; i < 104; i++) {
    const f = Math.sin(0.16 * i + 0.8 * index) * Math.sin(0.07 * i + 1.1)
    const h = 0.22 + Math.abs(f) * (0.5 + 2.6 * rand())
    const x = 12.3 + i * 0.83
    line(i < 8 ? gold : sea, 0.41, x, 186.4 - h, x, 186.4 + h)
  }
  // The missing illustration leaves the same quiet white mount in place.
  rect('d7d8ce', 108.65, 163.65, 26.7, 26.7)
  rect('ffffff', 109, 164, 26, 26)
  if (code !== 0) op(symbol(rows[code - 1].url))
  line(navy, 0.19, 57, 199.8, 68, 199.8)
  text(String(index + 1), 72.56, 201.35, 4.8, 'M')
  line(navy, 0.19, 80, 199.8, 91, 199.8)
  op('Q')
  return ops.join('\n')
}

function book(order: number[]) {
  const chunks: Buffer[] = []
  let size = 0
  const offsets = ['0000000000 65535 f ']
  function add(data: string | Buffer) {
    const b = typeof data === 'string' ? Buffer.from(data, 'latin1') : data
    size += b.length
    chunks.push(b)
  }
  function object(spec: string, data?: Buffer) {
    const id = offsets.length
    offsets.push(String(size).padStart(10, '0') + ' 00000 n ')
    add(id + ' 0 obj\n<< ' + spec + ' >>\n')
    if (data) {
      add('stream\n')
      add(data)
      add('\nendstream\n')
    }
    add('endobj\n')
  }
  add('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')
  object('/Type /Catalog /Pages 2 0 R /Lang (en-GB) /ViewerPreferences << /PrintScaling /None >>')
  const kids = order.map((_, i) => (7 + 2 * i) + ' 0 R').join(' ')
  object('/Type /Pages /Count 8 /Kids [' + kids + '] /MediaBox [0 0 ' + n(pageW * PT) + ' ' + n(pageH * PT) +
    '] /Resources << /Font << /F 3 0 R /I 4 0 R /B 5 0 R /M 6 0 R >> >>')
  for (const font of ['Times-Roman', 'Times-Italic', 'Helvetica-Bold', 'Courier-Bold']) {
    object('/Type /Font /Subtype /Type1 /BaseFont /' + font + ' /Encoding /WinAnsiEncoding')
  }
  order.forEach((code, i) => {
    const stream = deflateSync(draw(i, code), { level: 9 })
    object('/Type /Page /Parent 2 0 R /Contents ' + (8 + 2 * i) + ' 0 R')
    object('/Length ' + stream.length + ' /Filter /FlateDecode', stream)
  })
  const start = size
  add('xref\n0 ' + offsets.length + '\n' + offsets.join('\n') + '\ntrailer\n<< /Root 1 0 R /Size ' +
    offsets.length + ' >>\nstartxref\n' + start + '\n%%EOF\n')
  assert.ok(size < 100_000)
  return Buffer.concat(chunks)
}

const expected = ['page,url,label', ...rows.map(({ url, title }, i) => [i + 1, url, title].join(','))].join('\r\n') + '\r\n'
const galley = book([1, 3, 2, 4, 0, 6, 6, 8])
const fixed = book([1, 2, 3, 4, 5, 6, 7, 8])
mkdirSync(directory, { recursive: true })
writeFileSync(new URL('expected.csv', directory), expected)
writeFileSync(new URL('galley.pdf', directory), galley)
writeFileSync(new URL('fixed.pdf', directory), fixed)
console.log('Soundings', fileURLToPath(directory), { galley: galley.length, fixed: fixed.length })
