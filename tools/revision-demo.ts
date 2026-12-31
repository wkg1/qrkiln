/** Three original Yarofell tea press sheets. Run: node --import tsx tools/revision-demo.ts
 * Add --preview to render the approved sheet to labels.png with Poppler's pdftoppm.
 * Only QR graphics change in the reprint. No network, links, images or font files. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import QRCode from 'qrcode'

const destination = fileURLToPath(new URL('../examples/revision/', import.meta.url))
const teas = [
  { name: 'Dew Path',   type: 'GREEN',  farm: 'Larch Hollow', notes: 'Snow pea & sweet grass', ink: '103f37', scene: morning },
  { name: 'Ember Tor',  type: 'BLACK',  farm: 'Cinder Ridge', notes: 'Red plum & toasted malt', ink: '642637', scene: summit },
  { name: 'Bellflower', type: 'WHITE',  farm: 'Quill Brook',  notes: 'Pear skin & wild honey', ink: '59324d', scene: blooms },
  { name: 'Pine Veil',  type: 'OOLONG', farm: 'Moss Stair',   notes: 'Orchid & fresh pine', ink: '153e4a', scene: mist },
  { name: 'Goldwing',   type: 'YELLOW', farm: 'Kite Bluff',   notes: 'Apricot & warm chestnut', ink: '5a301f', scene: autumn },
  { name: 'Blue Tarn',  type: 'OOLONG', farm: 'Wren Basin',   notes: 'Cacao & black cherry', ink: '222b53', scene: night },
]
const seq = (i: number) => String(i).padStart(2, '0')
const mm = 72 / 25.4
const n = (x: number) => String(+x.toFixed(5))
const xy = (...points: number[]) => points.map(n).join(' ')
const colors = new Map<string, string>()
function rgb(hex: string) {
  if (!colors.has(hex)) {
    assert.match(hex, /^[a-f0-9]{6}$/)
    colors.set(hex, xy(...[0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)))
  }
  return colors.get(hex)!
}

const ivory = 'fff9e8', cream = 'fff3ce', honey = 'f4b641', vermilion = 'ed5933'
const plum = '56273d', fir = '103d38', spruce = '115650', midnight = '122342'

// The sheet uses millimetres from the top left. Each landscape has a 600 x 360
// drawing grid. Coordinates never determine the expected location in the verifier.
function press(seed: number) {
  const out: string[] = []
  const pdf = (cmd: string) => { out.push(cmd) }
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function shape(col: string, path: string, width = 0) {
    pdf(rgb(col) + (width ? ' RG ' + n(width) + ' w ' : ' rg ') + path + (width ? ' S' : ' f'))
  }
  function rect(col: string, x: number, y: number, w: number, h: number, stroke = 0) {
    shape(col, xy(x, y, w, h) + ' re', stroke)
  }
  function line(col: string, width: number, ...points: number[]) {
    shape(col, points.map((p, i) => n(p) + (i === 1 ? ' m' : i % 2 ? ' l' : '')).join(' '), width)
  }
  function round(col: string, x: number, y: number, w: number, h = w, stroke = 0) {
    const a = w * 0.552285, b = h * 0.552285
    const c = (...p: number[]) => ' ' + xy(...p) + ' c'
    shape(col, xy(x + w, y) + ' m' + c(x + w, y + b, x + a, y + h, x, y + h) +
      c(x - a, y + h, x - w, y + b, x - w, y) + c(x - w, y - b, x - a, y - h, x, y - h) +
      c(x + a, y - h, x + w, y - b, x + w, y) + ' h', stroke)
  }
  function place(x: number, y: number, size: number, draw: () => void, angle = 0) {
    const a = Math.cos(angle) * size, b = Math.sin(angle) * size
    pdf('q ' + xy(a, b, -b, a, x, y) + ' cm')
    draw()
    pdf('Q')
  }
  function type(s: string, x: number, y: number, em: number, font: 'R' | 'I' | 'H' | 'B', color: string, space = 0) {
    assert.match(s, /^[\x20-\x7e]+$/)
    pdf(rgb(color) + ' rg BT /' + font + ' ' + n(em) + ' Tf ' + n(space) + ' Tc 1 0 0 -1 ' +
      xy(x, y) + ' Tm (' + s.replace(/[()\\]/g, '\\$&') + ') Tj ET')
  }
  function wisps(x: number, y: number, scale: number, col = ivory) {
    place(x, y, scale, () => {
      shape(col, '-8 0 m 42 -6 36 -4 67 -13 c 106 -25 119 -8 149 -7 c 168 -7 180 -3 199 0 c')
      line(col, 1.6, 36, 5, 163, 5)
      line(col, 1.4, 9, 9, 79, 9)
    })
  }
  function birds(x: number, y: number, scale: number, col: string) {
    for (const [dx, dy, s, a] of [[0, 0, 1, -0.2], [46, 17, 0.66, 0.32], [78, 3, 0.42, 0.12]]) {
      place(x + scale * dx, y + scale * dy, s * scale, () => {
        shape(col, '-25 -7 m -13 -6 -6 -5 0 1 c 5 -6 12 -10 24 -13 c 16 -7 7 -4 1 7 c -6 1 -12 -2 -25 -7 c')
      }, a)
    }
  }
  function pine(x: number, y: number, size: number, col: string) {
    place(x, y, size, () => {
      shape(col, '0 -99 m 5 -77 l 3 -79 l 10 -61 l 5 -64 l 15 -43 l 9 -46 l 21 -27 l 13 -32 l 25 -10 l 2 -14 l 2 0 l -2 0 l -2 -13 l -24 -8 l -14 -30 l -20 -25 l -8 -49 l -14 -43 l -6 -65 l -10 -62 l -2 -80 l -5 -77 l')
    })
  }
  function ripples(x: number, y: number, w: number, h: number, count: number, color: string) {
    for (let i = 0; i < count; i++) {
      const u = Math.round(x + rand() * w), v = Math.round(y + rand() * h)
      line(color, i % 4 ? 1.35 : 2.9, u, v, u + 3 + Math.round(27 * rand()), v)
    }
  }
  function leaf(x: number, y: number, size: number, angle: number, base: string, shade: string, vein: string) {
    place(x, y, size, () => {
      shape(base, '0 0 m 13 -55 68 -37 106 -52 c 88 -30 89 16 0 0 c')
      shape(shade, '0 0 m 51 -27 65 -19 106 -52 c 88 -30 89 16 0 0 c')
      shape(vein, '-6 3 m 45 -26 68 -23 95 -43 c', 1.7)
      line(vein, 1.05, 27, -13, 43, -29)
      line(vein, 1.05, 43, -18, 65, -12)
      line(vein, 1.05, 59, -25, 72, -35)
    }, angle)
  }
  return { out, pdf, rand, shape, rect, line, round, place, type, wisps, birds, pine, ripples, leaf }
}
type Plate = ReturnType<typeof press>

// Dawn on the plucking rows. The different curves on the two sides meet
// at a distant drying house, leaving a long path in the colour of the sky.
function morning(a: Plate) {
  const { rect, round, shape, line, place, wisps, pine, birds, rand } = a
  rect('faf1cf', 0, 0, 600, 360)
  round('f7bb53', 390, 118, 63)
  round('f6b955', 390, 118, 72, 72, 1.35)
  wisps(63, 98, 0.98)
  wisps(432, 119, 0.75)
  birds(253, 98, 0.65, fir)
  shape('abc9a5', '0 123 m 53 142 84 120 134 135 c 227 161 245 98 325 143 c 382 174 412 161 458 131 c 507 103 558 126 600 99 c 600 360 l 0 360 l')
  shape('6ca895', '0 153 m 87 113 155 170 209 178 c 237 182 334 130 413 162 c 475 187 550 153 600 147 c 600 360 l 0 360 l')
  shape('39796a', '0 166 m 159 142 179 213 338 185 c 425 170 508 148 600 169 c 600 360 l 0 360 l')
  shape('c2d89c', '0 183 m 129 158 182 203 263 200 c 379 196 455 153 600 189 c 600 360 l 0 360 l')
  // Open timber sheds and the conifers behind the roofs.
  for (const [x, s] of [[147, 0.48], [158, 0.64], [170, 0.42], [221, 0.53], [231, 0.35], [243, 0.29]]) pine(x, 198, s, fir)
  for (const [x, y, s] of [[194, 199, 1], [239, 203, 0.72], [120, 193, 0.57]]) {
    place(x, y, s, () => {
      rect(ivory, -23, -20, 45, 19)
      rect('d59958', -23, -19, 15, 19)
      shape(fir, '-32 -17 m -15 -34 l 13 -34 l 29 -17 l')
      shape(vermilion, '-15 -34 m 15 -34 l 30 -19 l 0 -19 l')
      rect(fir, 4, -12, 7, 11)
      rect(fir, -20, -12, 5, 5)
      line(ivory, 1.6, -30, -18, -15, -33, 0, -18)
    })
  }
  shape(cream, '0 201 m 96 170 170 220 299 202 c 304 198 520 173 600 201 c 600 360 l 0 360 l')
  shape('4d9454', '0 194 m 96 171 186 225 291 201 c 425 243 84 252 302 360 c 0 360 l')
  shape('91b954', '600 182 m 469 183 382 217 299 201 c 454 239 118 257 345 360 c 600 360 l')
  // Parallel contours on the two hills. Each print uses a single clip for all rows.
  a.pdf('q 0 193 m 92 170 190 225 291 201 c 425 243 84 252 302 360 c 0 360 l h W n')
  for (let i = -1; i < 11; ++i) {
    const y = 200 + i * 12 + (i * i) * 0.54
    const arc = xy(-23, y) + ' m ' + xy(112, y - 28 - i * 2, 173, 237 + i * 7, 371, 193 + i * 11) + ' c'
    shape(fir, arc, 4.8 + i * 0.64)
    shape('bad467', arc, 1.5)
  }
  a.pdf('Q')
  a.pdf('q 600 182 m 469 183 382 217 299 201 c 454 239 118 257 345 360 c 600 360 l h W n')
  for (let i = 0; i < 11; ++i) {
    const y = 185 + i * 12 + (i * i) * 0.6
    const arc = xy(613, y) + ' m ' + xy(463, y - 5, 408, 227 + i * 10, 216, 210 + i * 17) + ' c'
    shape('276841', arc, 6 + i * 0.8)
    shape('488945', arc, 2.8 + i * 0.4)
  }
  a.pdf('Q')
  for (let i = 0; i < 76; ++i) {
    const x = Math.round(rand() * 199), y = 304 + Math.round(67 * rand())
    line('e6d977', 1.55, x, y, x + 2, y - 4)
  }
  shape(fir, '373 360 m 428 337 481 352 531 323 c 558 311 575 311 600 312 c 600 360 l')
  for (const [x, y, s, angle] of [[565, 327, 1.08, -2.1], [560, 335, 0.73, -0.67], [555, 351, 1.14, -2.4], [480, 356, 0.75, -1.8], [467, 358, 0.65, -0.18]]) {
    a.leaf(x, y, s, angle, fir, '256c4d', 'a1bd65')
  }
}

// Snow on the east wall catches the very last of the sun.
function summit(a: Plate) {
  const { rect, shape, round, wisps, birds, line, pine, rand } = a
  rect('ffd7ad', 0, 0, 600, 360)
  round('f46737', 180, 169, 85)
  wisps(-40, 127, 1.17, 'ffe6c2')
  wisps(397, 99, 0.73, 'ffe6c2')
  line('ffd7ad', 2, 80, 165, 202, 165)
  birds(292, 93, 0.68, plum)
  shape('f49362', '0 147 m 54 182 l 95 178 l 190 223 l 364 165 l 500 169 l 548 132 l 577 146 l 600 134 l 600 360 l 0 360 l')
  shape('cc5140', '0 221 m 94 175 l 164 226 l 216 168 l 232 171 l 251 158 l 273 169 l 322 121 l 337 124 l 386 58 l 404 80 l 435 106 l 457 148 l 486 134 l 529 170 l 551 174 l 600 220 l 600 360 l 0 360 l')
  shape('893039', '386 58 m 404 80 l 435 106 l 457 148 l 486 134 l 529 170 l 551 174 l 600 220 l 600 282 l 463 217 l 464 238 l 412 199 l 420 222 l 360 165 l 349 166 l 373 120 l 356 125 l')
  shape('ffb564', '135 265 m 100 244 l 216 168 l 232 171 l 178 213 l 244 184 l 367 84 l 342 147 l 361 146 l 286 231 l 299 194 l 233 227 l 249 208 l')
  shape('fb7550', '322 122 m 332 123 l 284 180 l 289 156 l 215 202 l')
  shape(ivory, '244 198 m 322 121 l 337 124 l 386 58 l 404 80 l 435 106 l 457 148 l 428 129 l 417 112 l 419 133 l 394 98 l 384 101 l 375 92 l 345 171 l 349 144 l 317 168 l 327 138 l')
  shape('ffd19f', '386 58 m 404 80 l 435 106 l 457 148 l 428 129 l 416 111 l 419 133 l 395 98 l 384 101 l 375 92 l')
  shape('f9a767', '382 94 m 390 103 l 393 126 l 419 164 l 388 139 l 380 127 l 367 144 l')
  shape('572440', '449 169 m 488 200 l 473 171 l 524 211 l 498 201 l 585 265 l 503 231 l')
  shape('a43637', '251 158 m 267 166 l 225 187 l 234 176 l')
  for (let i = 0; i < 11; ++i) {
    line('fab56a', 1.65, 354 - i * 2, 144 + i * 7, 316 - i * 4, 196 + i * 6)
    line('cc5444', 1.35, 405 + i * 4, 118 + i * 4, 432 + i * 5, 172 + i * 6)
  }
  shape('e96540', '0 192 m 72 195 134 258 221 239 c 359 211 477 263 600 202 c 600 360 l 0 360 l')
  shape('fca663', '72 227 m 146 231 226 276 340 238 c 402 218 457 242 496 245 c 389 247 310 302 212 294 c')
  shape('9f3341', '0 199 m 118 205 138 291 300 272 c 375 265 487 210 600 194 c 600 360 l 0 360 l')
  shape('672539', '0 275 m 171 292 342 343 600 211 c 600 360 l 0 360 l')
  shape(plum, '0 219 m 89 222 173 321 381 338 c 474 346 526 292 600 282 c 600 360 l 0 360 l')
  for (let i = 0; i < 22; i++) {
    const x = Math.floor(rand() * 276)
    pine(x, 236 + Math.floor(x / 2.45), 0.1 + 0.03 * Math.floor(rand() * 10), plum)
  }
  const shade = '301e32'
  shape(shade, '0 283 m 78 290 153 341 255 360 c 480 360 l 600 255 l 600 360 l 0 360 l')
  for (const [x, s] of [[460, 0.51], [473, 0.43], [498, 0.9], [526, 1.39], [552, 1], [577, 0.77], [594, 1.47]]) {
    pine(x, 373 - 0.52 * (x - 460), s, shade)
  }
}

// A flowering branch, cut from four inks, over a bend of Quill Brook.
function blooms(a: Plate) {
  const { rect, round, shape, place, line, leaf, ripples, wisps } = a
  const pine = '19434a', moss = '427768', rose = 'c64b69', shell = 'ffc0b8'
  rect('f9ded4', 0, 0, 600, 360)
  round('ffaba0', 219, 135, 54)
  wisps(64, 149, 0.9)
  shape('d8a5ac', '0 147 m 119 88 154 215 252 168 c 299 146 337 117 391 153 c 477 207 533 105 600 83 c 600 360 l 0 360 l')
  shape('a27590', '0 156 m 122 160 106 211 213 197 c 285 187 325 131 390 164 c 467 203 563 182 600 134 c 600 360 l 0 360 l')
  shape('776887', '0 233 m 147 232 230 227 309 183 c 405 128 511 253 600 177 c 600 360 l 0 360 l')
  shape('476278', '0 167 m 116 179 149 242 285 232 c 334 226 395 188 453 192 c 536 201 567 234 600 226 c 600 360 l 0 360 l')
  rect('e4a4ab', 0, 231, 600, 129)
  ripples(114, 234, 195, 87, 26, 'ffdbb8')
  shape('a87690', '0 231 m 93 228 147 241 205 241 c 95 248 81 235 0 246 c')
  shape(pine, '0 236 m 90 228 143 273 201 260 c 159 274 74 264 49 279 c 0 284 l')
  shape('655579', '0 271 m 115 275 307 310 379 254 c 479 172 556 272 600 243 c 600 360 l 0 360 l')
  shape(pine, '0 301 m 179 352 237 241 417 264 c 515 276 550 308 600 247 c 600 360 l 0 360 l')

  function flower(x: number, y: number, s: number, angle: number) {
    place(x, y, s, () => {
      for (let i = 0; i < 6; i++) {
        place(0, 0, 1, () => {
          shape(i % 2 ? ivory : 'ffecd7', '0 0 m -24 -6 -44 -47 -17 -54 c -8 -56 -7 -52 -3 -50 c 9 -62 35 -53 31 -34 c 27 -11 11 -8 0 0 c')
          shape(shell, '0 0 m -14 -4 -22 -21 -10 -38 c -13 -27 -3 -23 -3 -16 c 6 -28 19 -25 23 -37 c 23 -15 11 -7 0 0 c')
          line(rose, 1.15, 2, -6, 7, -20)
        }, i * Math.PI / 3)
      }
      round(rose, 0, 0, 13.5)
      round(honey, 0, 0, 9.5)
      for (let i = 0; i < 11; i++) {
        const theta = i * 2 * Math.PI / 11
        const u = 19 * Math.cos(theta), v = 19 * Math.sin(theta)
        line(rose, 1.25, u / 3, v / 3, u, v)
        round(i % 2 ? honey : 'f49037', u, v, 3.65)
      }
    }, angle)
  }
  shape(pine, '610 344 m 470 273 448 85 332 96 c 452 109 481 302 603 384 c')
  shape(pine, '604 337 m 490 263 252 313 153 257 c 275 333 504 262 600 353 c')
  for (const [x, y, s, angle] of [
    [397, 141, 0.92, -2.15], [402, 139, 0.86, -1.05], [431, 182, 1.26, -2.52],
    [466, 208, 1.09, -0.62], [480, 235, 1.26, 0.12], [514, 267, 1.22, -0.31],
    [379, 296, 1.2, -2.1], [365, 296, 1.05, -2.57], [311, 297, 1.21, 2.99],
    [235, 284, 0.84, -2.32], [200, 275, 0.8, -2.96], [531, 307, 1.6, -2.95],
    [14, 328, 0.84, -0.54], [12, 326, 1.11, 0.33], [90, 363, 0.95, -0.34],
  ]) leaf(x, y, s, angle, pine, moss, 'a4c29a')
  flower(432, 202, 1.26, 0.35)
  flower(354, 302, 0.87, -0.28)
  flower(571, 270, 0.73, -0.44)
  flower(347, 103, 0.54, 0.14)
  // A swallowtail, wings just opening.
  place(137, 122, 0.94, () => {
    shape(plum, '0 0 m -4 -32 -21 -32 -40 -33 c -37 -11 -30 -6 -18 -4 c -27 11 -17 19 -33 25 c -14 24 4 13 0 0 c')
    shape(rose, '-2 0 m -9 -16 -17 -25 -32 -26 c -28 -14 -24 -8 -2 0 c')
    shape(plum, '0 4 m 9 -16 9 -25 31 -30 c 27 -16 26 -10 14 -6 c 26 4 7 10 19 22 c 3 16 4 14 0 4 c')
    shape(rose, '0 2 m 7 -9 10 -18 23 -23 c 21 -11 17 -9 0 2 c')
    round(plum, 0, -3, 2.4, 12)
    line(plum, 1.2, -8, -24, 0, -10, 5, -25)
    round(ivory, -14, 7, 3)
    round(ivory, 11, 3, 2.5)
  }, 0.32)
}

function mist(a: Plate) {
  const { rect, round, shape, line, wisps, birds, place, rand, pine } = a
  const fog = 'e1efe0', cyan = '74b9b0', teal = '27757b', slate = '144052'
  rect(fog, 0, 0, 600, 360)
  round(vermilion, 420, 104, 43)
  shape('a5d2be', '0 157 m 95 177 158 126 210 152 c 249 173 266 96 298 104 c 324 108 326 154 360 165 c 392 176 446 127 482 143 c 531 168 549 86 600 94 c 600 360 l 0 360 l')
  shape(cyan, '0 176 m 76 181 111 169 155 182 c 214 205 216 144 251 136 c 300 126 292 211 339 194 c 381 179 355 129 380 135 c 410 139 395 204 445 191 c 496 175 478 98 532 98 c 581 97 592 160 600 170 c 600 360 l 0 360 l')
  wisps(296, 170, 0.86, fog)
  shape('b9ded0', '0 200 m 137 155 148 250 299 205 c 117 297 507 165 600 208 c 600 360 l 0 360 l')
  shape(teal, '0 145 m 68 145 91 228 154 215 c 225 199 210 290 269 269 c 322 251 302 173 343 159 c 373 151 369 238 416 237 c 455 235 455 141 503 133 c 549 132 527 224 600 158 c 600 360 l 0 360 l')
  shape('438d89', '342 159 m 315 208 358 226 321 274 c 357 266 357 235 398 243 c 364 219 382 161 342 159 c')
  shape('579c92', '507 133 m 465 133 464 241 408 237 c 455 247 493 217 493 164 c')
  for (let i = 0; i < 18; ++i) {
    const x = 468 + Math.round(rand() * 56), y = 135 + Math.round(Math.abs(x - 504) ** 1.33 / 3)
    pine(x, y, 0.1 + Math.round(rand() * 17) / 100, teal)
  }
  for (let i = 0; i < 5; i++) line(cyan, 1.4, 500 - i * 4, 146 + i * 7, 497 - i * 5, 182 + i * 7)
  shape('9bcebc', '0 237 m 89 210 279 262 382 237 c 468 217 534 276 600 217 c 600 360 l 0 360 l')
  shape(fog, '0 253 m 171 218 311 322 535 248 c 597 228 590 255 600 254 c 600 360 l 0 360 l')
  wisps(349, 241, 0.74, fog)
  shape('4b958c', '0 256 m 116 229 295 346 425 289 c 517 248 499 318 600 225 c 600 360 l 0 360 l')
  shape(slate, '600 197 m 556 204 561 296 499 291 c 427 284 373 368 198 359 c 600 360 l')
  for (let i = 0; i < 23; i++) {
    const x = 346 + Math.round(rand() * 220)
    pine(x, 335 - (x - 340) * 0.23, 0.15 + Math.round(rand() * 29) / 100, slate)
  }
  birds(283, 103, 0.97, slate)
  // An old pine leans into the view.
  const trunk = '0 346 m 168 347 55 194 200 158 c 203 156 204 151 207 143 c 205 159 200 163 187 171 c 93 231 176 290 74 368 c 0 362 l'
  shape(slate, trunk)
  shape(slate, '80 315 m 116 276 101 132 86 104 c 126 172 126 209 121 266 c')
  shape(slate, '99 276 m 163 207 222 251 250 211 c 238 264 171 219 103 293 c')
  shape(slate, '131 238 m 163 171 208 214 234 176 c 227 216 170 187 134 251 c')
  shape(slate, '6 233 m 62 224 45 275 103 275 c 35 292 57 233 6 235 c')
  shape(teal, '70 339 m 70 339 103 316 112 290 c 146 195 100 171 95 140 c 121 239 84 309 70 339 c')
  shape(slate, '0 274 m 42 257 63 327 146 308 c 193 297 208 361 324 360 c 0 360 l')
  for (const [x, y, s] of [[46, 130, 1.3], [120, 113, 0.92], [197, 146, 1.14],
    [235, 181, 0.79], [21, 225, 1.14], [243, 211, 0.91], [189, 226, 0.69], [82, 196, 0.81]]) {
    place(x, y, s, () => {
      shape(slate, '-68 6 m -65 -1 -53 -3 -44 -4 c -41 -14 -33 -16 -20 -15 c -11 -29 9 -26 21 -16 c 39 -16 45 -10 43 -5 c 57 -4 65 3 67 5 c 29 3 26 17 0 7 c -22 21 -49 8 -68 6 c')
      shape(teal, '-44 -4 m -41 -14 -33 -16 -20 -15 c -11 -29 9 -26 21 -16 c 39 -16 45 -10 43 -5 c 21 -16 9 -4 -3 -6 c -21 -10 -31 1 -44 -4 c')
      line(cyan, 1.15, -31, -10, -25, -13, -16, -13, -8, -17)
      line(teal, 2, 6, 0, 29, -3)
    })
  }
  shape(teal, '0 282 m 57 256 61 331 133 312 c 163 305 190 330 201 344 c 136 307 64 347 0 282 c')
}

function autumn(a: Plate) {
  const { rect, round, shape, line, wisps, place, rand, leaf } = a
  const bark = '54232b', russet = 'a83d27', gold = 'ffb928', black = '2d2230'
  rect('ffe5a1', 0, 0, 600, 360)
  round('fff5d2', 217, 161, 78)
  wisps(55, 155, 0.93)
  wisps(324, 103, 0.65)
  shape('f9b83e', '0 180 m 65 171 100 112 174 189 c 234 254 372 88 455 147 c 507 185 528 100 600 122 c 600 360 l 0 360 l')
  shape('eb872b', '0 144 m 60 131 194 240 277 209 c 435 152 469 223 600 153 c 600 360 l 0 360 l')
  shape('cc5524', '0 174 m 126 171 127 232 209 249 c 324 273 499 132 600 203 c 600 360 l 0 360 l')
  shape(russet, '0 205 m 132 164 208 307 350 277 c 419 263 481 192 600 194 c 600 360 l 0 360 l')
  for (let i = 0; i < 10; i++) {
    const y = 201 + i * 9
    shape('ea7826', xy(0, y) + ' m ' + xy(118, y - 30, 183, y + 78, 282, y + 80) + ' c', 2)
  }
  shape(bark, '0 270 m 105 256 118 330 232 338 c 325 341 490 234 600 246 c 600 360 l 0 360 l')
  shape(black, '0 303 m 140 300 144 369 335 354 c 408 348 420 309 600 298 c 600 360 l 0 360 l')
  // A fruiting shrub and the bird that gives Goldwing its name.
  shape(black, '160 281 m 113 352 536 196 600 308 c 593 307 590 316 590 316 c 539 223 102 370 160 281 c')
  shape(black, '183 391 m 217 346 230 288 266 261 c 232 304 239 346 213 367 c')
  shape(black, '415 272 m 523 246 534 142 606 115 c 540 152 538 249 436 277 c')
  for (const [x, y, s, angle] of [
    [542, 190, 0.79, -1.26], [518, 211, 1.01, 0.06], [477, 258, 0.88, -1.7],
    [489, 256, 0.94, 0.31], [423, 275, 1.02, 1.33], [249, 289, 0.8, -2.39],
    [225, 321, 0.94, 3.23], [125, 357, 1.32, -1.83], [61, 344, 0.91, -0.42],
  ]) leaf(x, y, s, angle, black, bark, 'da7d30')
  for (const [x, y] of [[142, 276], [152, 281], [140, 288], [495, 192], [505, 175], [517, 182], [453, 287], [441, 298], [458, 302]]) {
    line(bark, 2, x, y, x + 11, y - 20)
    round('f0572a', x, y, 9)
    round('ffd161', x - 2, y - 3, 2)
  }
  place(336, 203, 1.06, () => {
    line(black, 3, -8, 32, -15, 74, -27, 79)
    line(black, 3, 8, 33, 17, 69, 5, 73)
    shape(black, '43 11 m 141 35 l 126 45 l 152 59 l 60 42 l 30 29 l')
    shape(cream, '65 27 m 127 39 l 112 41 l')
    shape(gold, '-62 -25 m -63 -57 -39 -67 -16 -59 c -5 -57 -3 -44 10 -35 c 35 -27 40 -2 82 24 c 38 32 21 52 -3 50 c -42 48 -52 3 -62 -25 c')
    shape(ivory, '-58 -16 m -51 11 -23 33 8 28 c 33 25 39 27 62 29 c 7 67 -38 56 -58 -16 c')
    shape(black, '-86 -44 m -62 -42 l -57 -49 l -59 -34 l')
    shape(black, '-61 -39 m -56 -63 -35 -69 -14 -57 c -1 -48 -1 -39 9 -35 c -15 -38 -28 -15 -45 -19 c -51 -24 -55 -33 -61 -39 c')
    shape(ivory, '-61 -31 m -43 -25 -39 -8 -26 -18 c -10 -31 -3 -36 9 -35 c -5 -28 -9 -16 -29 -8 c -46 -3 -53 -15 -61 -31 c')
    round(honey, -43, -42, 6)
    round(black, -43, -42, 4.6)
    round(ivory, -45, -44, 1.7)
    shape(black, '-21 -19 m 14 -48 54 8 90 24 c 60 23 56 30 26 21 c 10 16 0 1 -21 -19 c')
    shape('e97829', '-21 -19 m 2 -40 31 -14 46 1 c 28 -1 -9 -4 -21 -19 c')
    shape(gold, '-16 -14 m 9 -6 21 -10 46 1 c 18 -6 22 0 7 0 c')
    for (let i = 0; i < 5; i++) line(i % 2 ? gold : ivory, 1.4, 15 + i * 6, i, 37 + i * 8, 14 + i * 1.7)
  })
  for (let i = 0; i < 24; i++) {
    const x = Math.round(rand() * 180), y = 305 + Math.round(60 * rand())
    line(honey, 1.65, x, y, x + 2, y - 4)
  }
}

function night(a: Plate) {
  const { rect, round, shape, line, pine, rand, ripples } = a
  const sky = '203260', blue = '325796', lake = '457db3', ice = 'c0e3e5'
  rect(sky, 0, 0, 600, 360)
  for (let i = 0; i < 71; ++i) {
    const x = Math.round(rand() * 600), y = 8 + Math.round(rand() * 163)
    if ((x < 314 && y < 90) || ((x - 357) ** 2 + (y - 88) ** 2 < 2850)) continue
    if (i % 11) rect(i % 3 ? cream : ice, x, y, 1.85, 1.85)
    else {
      line(cream, 1.6, x - 3, y, x + 3, y)
      line(cream, 1.6, x, y - 4, x, y + 4)
    }
  }
  round(cream, 357, 88, 41)
  round(sky, 375, 73, 37)
  shape('58659e', '0 98 m 95 141 l 126 139 l 187 104 l 220 141 l 247 159 l 324 188 l 438 123 l 452 141 l 505 124 l 600 102 l 600 360 l 0 360 l')
  shape('a196bd', '185 105 m 220 141 l 247 159 l 324 188 l 294 189 l 214 160 l 213 168 l 206 149 l')
  shape(blue, '0 119 m 64 130 l 117 88 l 188 169 l 219 156 l 246 181 l 279 141 l 348 202 l 393 183 l 466 109 l 500 155 l 554 174 l 600 159 l 600 360 l 0 360 l')
  shape(ice, '62 135 m 117 88 l 188 169 l 131 127 l 135 152 l 107 119 l')
  shape(ice, '236 194 m 279 141 l 315 176 l 289 165 l 292 179 l 270 159 l')
  shape(ice, '393 183 m 466 109 l 500 155 l 467 134 l 460 154 l 451 136 l 428 171 l 430 160 l')
  shape('748ac0', '466 109 m 434 168 l 447 166 l 425 193 l 438 196 l 468 158 l 458 160 l 478 138 l')
  shape(sky, '0 141 m 90 152 128 248 210 209 c 267 182 299 228 346 216 c 495 179 556 106 600 134 c 600 360 l 0 360 l')
  rect(lake, 0, 218, 600, 142)
  shape(blue, '0 220 m 90 216 138 273 216 248 c 265 231 295 236 334 229 c 293 242 281 258 228 257 c 107 260 82 299 0 275 c')
  shape(blue, '600 220 m 509 218 454 256 418 255 c 483 262 503 286 600 288 c')
  shape('8198c2', '326 218 m 347 222 388 212 388 220 c 371 232 360 248 412 315 c 380 295 377 282 361 358 c 327 305 280 350 289 330 c 366 222 314 240 326 218 c')
  ripples(0, 219, 600, 135, 44, '689bcc')
  ripples(294, 277, 113, 84, 32, ice)
  ripples(321, 221, 48, 62, 40, cream)
  ripples(281, 242, 140, 110, 26, blue)
  shape(midnight, '0 136 m 112 202 117 230 275 247 c 183 253 132 240 84 252 c 0 257 l')
  shape(midnight, '600 132 m 568 204 504 202 432 229 c 496 240 529 214 600 235 c')
  const dark = '101e35'
  shape(dark, '0 240 m 48 233 109 265 159 266 c 181 294 252 289 262 307 c 178 302 117 331 0 317 c')
  shape(dark, '600 216 m 551 232 497 330 385 344 c 454 368 557 305 600 349 c')
  for (let i = 0; i < 32; i++) {
    const x = Math.round(rand() * 160), s = 0.16 + Math.round(rand() * 47) / 100
    pine(x, 178 + x * 0.39, s, midnight)
    pine(600 - x, 171 + x * 0.38, s, midnight)
  }
  for (const [x, y, s] of [[8, 282, 1.7], [37, 275, 1.1], [64, 275, 1.64], [91, 287, 1.27],
    [111, 284, 0.87], [142, 296, 0.66], [153, 292, 0.45], [210, 301, 0.37],
    [463, 343, 0.57], [494, 330, 0.76], [515, 315, 0.91], [556, 301, 1.52], [585, 300, 2.12]]) {
    pine(x, y, s, dark)
  }
  shape(dark, '0 300 m 120 297 155 354 337 369 c 514 359 516 314 600 280 c 600 360 l 0 360 l')
  for (const [x, y, s] of [[167, 332, 0.8], [183, 349, 1.1], [258, 340, 0.55], [338, 329, 0.28], [419, 317, 0.36]]) {
    a.place(x, y, s, () => {
      shape(dark, '-47 0 m -39 -11 l -17 -21 l 10 -23 l 36 -13 l 47 -3 l')
      shape(lake, '-47 0 m -39 -11 l -17 -21 l 10 -23 l -16 -17 l -8 -13 l -27 -12 l')
    })
  }
}

function label(a: Plate, i: number) {
  const { place, type, rect, shape, line, round, pdf } = a
  const { ink, name, type: style, farm, notes, scene } = teas[i]
  const reverse = scene === night
  const mark = reverse ? ivory : ink
  rect('fcf8ed', 0, 0, 90, 87)
  place(0, 0, 0.15, () => {
    pdf('0 0 600 360 re W n 1 J 1 j')
    scene(a)
  })
  // Two leaves and a summit, a small series number hanging from the top.
  shape(mark, '4.3 10.7 m 4.4 8.2 6.2 6.5 8.1 6 c 8.2 8.6 6.7 10.4 4.3 10.7 c')
  shape(mark, '8.9 6 m 9.3 8.5 10.4 10.2 12.7 10.7 c 12.7 8.5 11 6.5 8.9 6 c')
  shape(mark, '8.48 5.98 m 7.33 4.6 7.92 3.2 8.5 2.6 c 9.41 3.72 9.26 5.1 8.48 5.98 c')
  shape(mark, '6.51 10.7 m 8.5 8.51 l 10.45 10.7 l')
  type('YAROFELL', 14.3, 7.16, 3.77, 'B', mark, 0.74)
  type('MOUNTAIN TEA    /    50 g', 14.47, 10.63, 2.05, 'H', mark, 0.24)
  shape(mark, '75 0 m 85.1 0 l 85.1 8.4 l 85.1 14.9 75 14.9 75 8.4 c')
  type(seq(i + 1), 77.45, 9.27, 5.1, 'R', reverse ? ink : ivory)
  line(reverse ? ink : ivory, 0.18, 77.8, 3.59, 82.3, 3.59)
  type(name, 4.54, 66.7, 10.75, 'R', ink, -0.19)
  type(style + ' TEA', 5.12, 73.26, 2.67, 'B', ink, 0.28)
  round(ink, 29.15, 72.27, 0.48)
  type(farm, 31.79, 73.34, 3.46, 'R', ink)
  type(notes, 5, 80.95, 4.16, 'I', ink)
  type('BREW NOTES', 66.14, 83.54, 2.02, 'B', ink, 0.22)
  rect(ink, 0.09, 0.09, 89.82, 86.82, 0.18)
}

function qr(a: Plate, id: number, x: number, y: number) {
  const url = 'https://example.org/tea/' + seq(id)
  const { size, data } = QRCode.create(url, { version: 3, errorCorrectionLevel: 'Q' }).modules
  const pitch = String(+(22 / (size + 8)).toFixed(10))
  a.rect('ffffff', x - 11, y - 11, 22, 22)
  a.pdf('q ' + pitch + ' 0 0 ' + pitch + ' ' + xy(x - 11, y - 11) + ' cm 0 g')
  for (let r = 0; r < size; ++r) {
    let c = 0
    while (c < size) {
      if (!data[r * size + c]) { c++; continue }
      const start = c++
      while (c < size && data[r * size + c]) c++
      a.pdf(xy(start + 4, r + 4, c - start, 1) + ' re')
    }
  }
  a.pdf('f Q')
}

function sheet(edition: 'approved' | 'reprint' | 'corrected') {
  const a = press(0x8929055)
  const { pdf, type, place, line } = a
  pdf('q ' + xy(mm, 0, 0, -mm, 0, 297 * mm) + ' cm')
  type('YAROFELL    /    MOUNTAIN TEA', 12, 6.79, 2.63, 'B', midnight, 0.34)
  type('RETAIL LABELS    /    50 g    /    SIX DESIGNS', 132.04, 6.79, 2.51, 'H', midnight, 0.3)
  type('PRESS SAMPLE     /     FICTIONAL COLLECTION', 12, 292.37, 2.48, 'H', midnight, 0.28)
  type('90 x 87 mm     /     A4     /     ' + (edition === 'corrected' ? 'REV 02' : 'REV 01'), 148.38, 292.37, 2.48, 'B', midnight, 0.24)
  for (let i = 0; i < 6; ++i) {
    const left = i % 2 ? 108 : 12, top = 12 + Math.floor(i / 2) * 93
    place(left, top, 1, () => label(a, i))
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x = sx < 0 ? left : left + 90, y = sy < 0 ? top : top + 87
      line(midnight, 0.13, x + sx * 0.65, y, x + sx * 2.49, y)
      line(midnight, 0.13, x, y + sy * 0.65, x, y + sy * 2.49)
    }
  }
  const ids = edition === 'reprint' ? [1, 5, 3, 4, 2, 6] : [1, 2, 3, 4, 5, 6]
  ids.forEach((id, i) => {
    const shift = edition === 'reprint' && i === 5 ? -6 : 0
    qr(a, id, (i % 2 ? 182 : 86) + shift, 81 + Math.floor(i / 2) * 93)
  })
  pdf('Q')
  return deflateSync(a.out.join('\n'), { level: 9 })
}

function document(stream: Buffer) {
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
  object('/Type /Pages /Count 1 /Kids [7 0 R]')
  for (const font of ['Times-Roman', 'Times-Italic', 'Helvetica', 'Helvetica-Bold']) {
    object('/Type /Font /Subtype /Type1 /BaseFont /' + font + ' /Encoding /WinAnsiEncoding')
  }
  object('/Type /Page /Parent 2 0 R /MediaBox [0 0 ' + xy(210 * mm, 297 * mm) +
    '] /Resources << /Font << /R 3 0 R /I 4 0 R /H 5 0 R /B 6 0 R >> >> /Contents 8 0 R')
  object('/Length ' + stream.length + ' /Filter /FlateDecode', stream)
  const start = size
  add('xref\n0 ' + offsets.length + '\n' + offsets.join('\n') + '\ntrailer\n<< /Root 1 0 R /Size ' +
    offsets.length + ' >>\nstartxref\n' + start + '\n%%EOF\n')
  return Buffer.concat(chunks)
}

const editions = ['approved', 'reprint', 'corrected'] as const
const sheets = editions.map(id => document(sheet(id)))
assert.ok(sheets.reduce((sum, s) => sum + s.length, 0) < 150 * 1024, 'Inline demo size budget exceeded')
mkdirSync(destination, { recursive: true })
editions.forEach((edition, i) => {
  writeFileSync(destination + edition + '.pdf', sheets[i])
  console.log(edition, sheets[i].length, 'bytes')
})
if (process.argv.includes('--preview')) {
  for (const [input, out] of [['approved.pdf', 'labels'], ['reprint.pdf', 'reprint']]) {
    execFileSync('pdftoppm', ['-singlefile', '-png', '-scale-to-x', '1200', '-scale-to-y', '-1',
      input, out], { cwd: destination, windowsHide: true })
  }
}
