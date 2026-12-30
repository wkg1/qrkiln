import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, truncateSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { strFromU8, unzipSync, unzlibSync } from 'fflate'
import QRCode from 'qrcode'

const marker = 'private-test-4235'
const one = 'payload,label\nWIFI:T:WPA;S:Example;P:' + marker + ';;,Lobby\n'
const two = '\uFEFFlabel\turl\r\nNorth\thttps://example.org/' + marker + '\r\nSouth\t茶室 18\r\n'

function files(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'qrkiln-cli-'))
  t.after(() => {
    for (const file of readdirSync(dir)) unlinkSync(join(dir, file))
    rmdirSync(dir)
  })
  return (name: string) => join(dir, name)
}

function invoke(args: string[], status = 0, input: string | Buffer = one) {
  const child = spawnSync(process.execPath, ['--import', 'tsx', 'tools/cli.ts', ...args], {
    input, encoding: 'utf8', timeout: 30000, windowsHide: true,
  })
  assert.ifError(child.error)
  assert.equal((child.stdout + child.stderr).includes(marker), false, 'Private value in output')
  assert.equal(child.status, status, child.stderr || child.stdout)
  if (status === 0 || status === 3) assert.equal(child.stderr, '')
  else assert.notEqual(child.stderr.trim(), '')
  return child.stdout
}

test('CLI help and piped scan mode support UTF-8 tables with no raw content in the summary', () => {
  assert.match(invoke(['--help']), /--check/)
  assert.deepEqual(JSON.parse(invoke(['-', '--check'], 0, two)), {
    tags: 2, verified: 2, failed: [], smallModules: [], smallLabels: [], lowContrast: [], written: false,
  })
  assert.equal(JSON.parse(invoke(['public/tables.csv', '--check'])).verified, 12)
})

test('the CLI defaults to a two-material 3MF and handles local paths, spaces and custom colors', t => {
  const path = files(t)
  const input = path('收件 ' + marker + '.csv')
  const output = path('桌牌 1.3MF')
  writeFileSync(input, one)
  const result = JSON.parse(invoke([input, '--background', 'f8f8f8', '--ink=#004422', '--width', '66.5',
    '--shape', 'arch', '--ecc', 'q', '--base', '3', '--relief', '.8', '--out', output]))
  assert.equal(result.written, true)
  const model = strFromU8(unzipSync(readFileSync(output))['3D/3dmodel.model'])
  assert.ok(!model.includes(marker))
  assert.match(model, /displaycolor="#F8F8F8"/)
  assert.match(model, /displaycolor="#004422"/)
  assert.match(model, /z="3.8"/)
  assert.equal(model.match(/<component /g)?.length, 2)
})

test('3MF and cut SVG batches include placement maps and respect the requested bed', t => {
  const path = files(t)
  const source = path('table.tsv')
  writeFileSync(source, two)
  for (const format of ['3mf', 'cut']) {
    const output = path(format + '.zip')
    invoke([source, '--out', output, '--format', format, '--plate', '90'])
    const batch = unzipSync(readFileSync(output))
    const suffix = format === 'cut' ? '-cut.svg' : '.3mf'
    assert.deepEqual(Object.keys(batch).sort(), ['placement.csv', 'qrkiln-plate-001' + suffix, 'qrkiln-plate-002' + suffix])
    assert.equal(strFromU8(batch['placement.csv']), 'row,plate,x_mm_from_left,y_mm_from_bottom\r\n1,1,4,4\r\n2,2,4,4\r\n')
    if (format === 'cut') assert.match(strFromU8(batch['qrkiln-plate-001' + suffix]), /stroke="#ff0000"/)
  }
})

test('the CLI keeps PrusaSlicer volume hints exclusive to 3MF', t => {
  const path = files(t)
  const out = path('prusa.3mf')
  invoke(['--prusa', '--out', out])
  const packageFiles=unzipSync(readFileSync(out))
  const config=strFromU8(packageFiles['Metadata/Slic3r_PE_model.config'])
  assert.ok(!config.includes(marker))
  assert.equal(config.match(/<volume /g)?.length, 2)
  assert.match(config,/key="extruder" value="2"/)
  invoke(['--prusa','--format','svg','--check'],2)
})

test('STL, SVG, PNG and multi-tag PDF use their advertised file types', t => {
  const path = files(t)
  function create(format: string, input: string, extra: string[] = []) {
    const out = path('result.' + format)
    invoke(['--format', format, '--shape', 'tile', '--out', out, ...extra], 0, input)
    const data = readFileSync(out)
    assert.equal(data.includes(marker), false)
    return data
  }
  const stl = create('stl', one)
  assert.equal(stl.length, stl.readUInt32LE(80) * 50 + 84)
  assert.match(create('svg', one).toString(), /<svg .*width="48mm"/)
  const png = create('png', 'HELLO\n')
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), 2400)
  assert.equal(png.readUInt32BE(20), 2400)
  const pdf = create('pdf', two, ['--paper', 'letter'])
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.match(pdf.toString('latin1'), /\/MediaBox \[0 0 612 792\]/)
})

test('failed scans and strict warnings block the entire export', t => {
  const path = files(t)
  const failed = JSON.parse(invoke(['--out', path('blank.zip'), '--ink', 'ffcf36'], 3, two))
  assert.deepEqual(failed.failed, [1, 2])
  assert.equal(failed.written, false)
  const small = ['--nozzle', '1', '--width', '32']
  assert.deepEqual(JSON.parse(invoke(['--check', ...small])).smallModules, [1])
  const blocked = JSON.parse(invoke(['--out', path('strict.3mf'), '--strict', ...small], 3))
  assert.equal(blocked.verified, 1)
  assert.equal(blocked.written, false)
  assert.deepEqual(readdirSync(path('.')), [])
})

test('bad arguments, malformed tables and unsafe paths produce no file or private trace', t => {
  const path = files(t)
  const out = ['--out', path(marker + '.3mf')]
  const cases = [
    [...out, '--check'], [...out, '--width', '42px'], [...out, '--shape', 'round'],
    [...out, '--out', path('other.3mf')], [...out, '--password=' + marker],
    ['--out', path('NUL.3mf')], ['--out', path('file:secret.3mf')], ['--out', path('wrong.zip')],
  ]
  for (const args of cases) invoke(args, 2)
  for (const data of [Buffer.from([0xff, 0xff]), '"' + marker, marker.repeat(40), 'X\n'.repeat(101)]) {
    invoke(out, 2, data)
  }
  assert.deepEqual(readdirSync(path('.')), [])
})

test('existing files are never overwritten and missing folders are not created', t => {
  const path = files(t)
  const existing = path(marker + '.3mf')
  writeFileSync(existing, 'preserve me')
  invoke(['-', '--out', existing], 1)
  assert.equal(readFileSync(existing, 'utf8'), 'preserve me')
  invoke(['--out', path('missing/result.3mf')], 1)
  assert.deepEqual(readdirSync(path('.')), [marker + '.3mf'])
})
test('G-code review is plate-specific, read-only and excludes file contents', t => {
  const path = files(t)
  const slice = path('工作台 ' + marker + '.gcode')
  writeFileSync(slice, '; ' + marker + '\nG21\nG90\nM83\n;TYPE:Perimeter\n;WIDTH:0.45\n' +
    'G0 Z2.4\nG0 X10 Y10\nG1 X14 E0.1\nT1\nG0 Z3\nG1 X18 E0.1\nG0 Z3.2\nG1 X20 E0.1\n')
  const args = ['-', '--check', '--gcode', slice, '--plate', '90', '--plate-index', '2']
  const result = JSON.parse(invoke(args, 3, two))
  assert.equal(result.verified, 2)
  assert.equal(result.written, false)
  assert.equal(result.slice.review, true)
  assert.equal(result.slice.heightRisk, true)
  assert.equal(result.slice.checkTools, false)
  assert.equal(result.slice.plate, 2)
  assert.equal(result.slice.plates, 2)
  assert.deepEqual(result.slice.above, [2])
  assert.deepEqual(result.slice.noBase, [])
  assert.deepEqual(result.slice.rows, [{row: 2, match: 'unreadable', top: false, stack: false, tools: [1]}])
  const shifted = JSON.parse(invoke([...args, '--centered'], 3, two))
  assert.deepEqual(shifted.slice.noBase, [2])
  assert.equal(shifted.slice.rows[0].match, 'missing')
  assert.equal(shifted.slice.reliefTop, null)
  assert.equal(readdirSync(path('.')).length, 1)
})

test('invalid G-code options, data and nonexistent plate fail without exporting or leaking values', t => {
  const path = files(t)
  const slice = path(marker + '.gcode')
  const args = ['-', '--check', '--gcode', slice]
  const out = path('out.3mf')
  for (const call of [
    ['-', '--check', '--centered'], ['-', '--check', '--plate-index', '1'],
    ['-', '--out', out, '--gcode', slice], ['-', '--check', '--gcode', '-'],
    [...args, '--plate-index', '2'], [...args, '--plate-index', '0'], [...args, '--format', 'pdf'],
  ]) invoke(call, 2)
  invoke(args, 1)
  for (const text of ['; ' + marker, 'G2 X1 Y2\n; ' + marker, 'GCDE\0' + marker]) {
    writeFileSync(slice, text)
    invoke(args, 2)
  }
  assert.equal(readdirSync(path('.')).length, 1)
})

// An independent, simple raster fill for the center of one 47 mm tile.
// This exercises the real scanner without committing printer files.
function tilePaths(value: string) {
  const {modules} = QRCode.create(value, {errorCorrectionLevel:'M'})
  const pitch = 1.2, start = (47 - modules.size * pitch) / 2
  const lines = [
    '; generated by PrusaSlicer 2.9.8', '; private ' + marker, 'G21', 'G90', 'M83',
    ';TYPE:Solid infill', ';WIDTH:0.44', 'G0 Z2.4', 'G0 X1 Y1', 'G1 X46 E.2', 'T1',
  ]
  for (const z of [2.6, 2.8, 3]) {
    lines.push('G0 Z' + z)
    for (let row=0; row<modules.size; row++) {
      for (let col=0; col<modules.size;) {
        if (!modules.get(row,col)) {
          col++
          continue
        }
        const x = start + col * pitch + 0.2
        while (col<modules.size && modules.get(row,col)) col++
        const end = start + col * pitch - 0.2
        for (let j=0; j<3; j++) {
          const y = 47 - start - row * pitch - j * 0.4 - 0.2
          lines.push('G0 X' + x.toFixed(3) + ' Y' + y.toFixed(3), 'G1 X' + end.toFixed(3) + ' E.1')
        }
      }
    }
  }
  return [...lines, 'M84', '; filament used [cm3] = 4.50, 1.20', '; total filament used [g] = 0.00',
    '; estimated printing time (normal mode) = 32m 5s', '; prusaslicer_config = begin',
    '; filament_density = 0', '; filament_settings_id = ' + marker, '; prusaslicer_config = end'].join('\n')
}

test('usage is opt-in, numeric and gated on this plate and the requested checks', t => {
  const path = files(t)
  const file = path(marker + '.gcode')
  const data = tilePaths(marker)
  writeFileSync(file, data)
  const args = ['-', '--check', '--shape', 'tile', '--width', '47', '--gcode', file]
  const normal = JSON.parse(invoke(args, 0, marker))
  assert.equal('usage' in normal.slice, false)
  const enhanced = JSON.parse(invoke([...args, '--usage'], 0, marker))
  assert.deepEqual(enhanced.slice.usage, {
    seconds:1925, grams:null, volumeCm3:5.7, needsDensity:true,
    tools:[{index:0,grams:null,volumeCm3:4.5}, {index:1,grams:null,volumeCm3:1.2}], eligibleForPricing:true,
  })
  delete enhanced.slice.usage
  assert.deepEqual(normal,enhanced)
  const wrong = JSON.parse(invoke([...args, '--usage'], 3, 'different'))
  assert.equal(wrong.slice.usage.eligibleForPricing, false)
  assert.equal(wrong.slice.usage.seconds, 1925)
  const strict = JSON.parse(invoke([...args, '--usage', '--strict', '--nozzle', '1'], 3, marker))
  assert.equal(strict.slice.usage.eligibleForPricing, false)
  writeFileSync(file, data.replace('PrusaSlicer', 'Other'))
  const unknown = JSON.parse(invoke([...args, '--usage'], 0, marker))
  assert.deepEqual(unknown.slice.usage, {
    seconds:null, grams:null, volumeCm3:null, needsDensity:false, tools:[], eligibleForPricing:false,
  })
  assert.deepEqual(readdirSync(path('.')), [marker + '.gcode'])
})

const proofInfo = { shop:marker, reference:'REF-987', lang:'en', currency:'EUR', showPrice:true, unit:'8.80', shipping:'7.50' }

// Inspect actual PDF streams, including compressed customer-facing captions.
function proofContents(file: string) {
  const pdf = readFileSync(file)
  const header = pdf.toString('latin1')
  assert.match(header, /^%PDF-1\.7/)
  assert.match(header, /\/MediaBox \[0 0 595\.2756 841\.8898\]/)
  const commands: string[] = []
  for (const m of header.matchAll(/\/Length (\d+) \/Filter \/FlateDecode >>\nstream\n/g)) {
    const start = m.index + m[0].length
    commands.push(strFromU8(unzlibSync(pdf.subarray(start, start + Number(m[1])))))
  }
  assert.ok(commands.length)
  const all = [header, ...commands].join('\n')
  assert.ok(!all.includes(marker) && !all.includes(proofInfo.reference))
  assert.doesNotMatch(all, /\/JavaScript|\/URI|\/Annots|\/Metadata/)
  return all
}

test('proof preflight draws in memory, and the priced A4 document repeats one order total on both pages', t => {
  const path = files(t)
  const order = path(marker + '.json')
  const out = path('订单校样.pdf')
  writeFileSync(order, '\ufeff' + JSON.stringify(proofInfo))
  const args = ['public/tables.csv', '--width', '47', '--format', 'proof', '--proof', order]
  const dry = JSON.parse(invoke([...args,'--check']))
  assert.equal(dry.verified, 12)
  assert.equal(dry.written, false)
  assert.deepEqual(readdirSync(path('.')), [marker + '.json'])
  const printed = invoke([...args,'--out',out])
  assert.doesNotMatch(printed, /EUR|8\.80|7\.50|113\.10|REF-987/)
  assert.equal(JSON.parse(printed).written, true)
  const pdf = proofContents(out)
  assert.match(pdf, /\/Lang \(en\)/)
  assert.match(pdf, /\/Count 2\b/)
  assert.deepEqual(pdf.match(/\(EUR [\d,.]+\) Tj/g), Array(2).fill([
    '(EUR 8.80) Tj', '(EUR 7.50) Tj', '(EUR 113.10) Tj',
  ]).flat())
  const original = readFileSync(out)
  invoke([...args, '--out', out], 1)
  assert.deepEqual(readFileSync(out), original)
})

test('one piped tag supports an unpriced Chinese proof without any amount or payload strings', t => {
  const path = files(t)
  const order = path('隐藏价格.JSON')
  const out = path('单件.PDF')
  writeFileSync(order, JSON.stringify({shop:'店铺',reference:proofInfo.reference,lang:'zh',currency:'CNY',showPrice:false}))
  const args = ['-', '--format', 'proof', '--proof', order]
  invoke([...args, '--out', out])
  const all = proofContents(out)
  assert.match(all, /\/Lang \(zh-CN\)/)
  assert.match(all, /\/Count 1\b/)
  assert.doesNotMatch(all, /\bTj\b|\bCNY\b|WIFI:T:/)
  const blocked = JSON.parse(invoke([...args,'--strict','--nozzle','1','--out',path('blocked.pdf')],3))
  assert.equal(blocked.written, false)
  assert.equal(readdirSync(path('.')).length, 2)
})

test('rejects conflicting modes, unsupported settings, missing files and oversized inputs privately', t => {
  const path = files(t)
  const order = path(marker + '.json'), gcode = path('plate.gcode')
  const proof = ['--format', 'proof', '--proof', order]
  const check = ['-', '--check']
  writeFileSync(order, JSON.stringify(proofInfo))
  for (const call of [
    [...check,'--usage'], [...check,'--proof',order], [...check,'--format','proof'],
    [...check,...proof,'--usage'], [...check,...proof,'--gcode',gcode],
    [...check,...proof,'--paper','letter'], [...check,...proof,'--plate','220'], [...check,...proof,'--prusa'],
    [...check,...proof,'--proof',order], [...check,'--format','proof','--proof','-'],
    [...check,'--format','proof','--proof',path('order.txt')], [...proof,'--out',path('wrong.zip')],
    ['--usage','--out',path('plate.3mf')], [...check,'--gcode',gcode,'--usage','--usage'],
  ]) invoke(call, 2)
  invoke([...check,'--format','proof','--proof',path('missing.json')], 1)
  for (const data of [
    Buffer.from([0xff, 0xff]), marker + '{', JSON.stringify({...proofInfo,unit:'1.005'}),
    JSON.stringify({...proofInfo,shipping:undefined}), JSON.stringify({...proofInfo,rates:{machine:marker}}),
    '{"unit":"1",' + JSON.stringify(proofInfo).slice(1), ' '.repeat(8193),
  ]) {
    writeFileSync(order, data)
    invoke([...proof, '--out', path('proof.pdf')], 2)
  }
  writeFileSync(gcode, '')
  truncateSync(gcode, 64 * 1024 * 1024 + 1)
  invoke([...check,'--gcode',gcode,'--usage'], 2)
  assert.equal(readdirSync(path('.')).length, 2)
})
test('jig export checks all SVGs in dry run mode and produces the documented 9+9+2 operation',t=>{
  const path=files(t)
  const args=['examples/jig/items.csv','--format','jig','--jig','examples/jig/jig.json','--width','40','--shape','tile']
  const check=JSON.parse(invoke([...args,'--check']))
  assert.deepEqual(check.jig,{loads:[9,9,2],checked:20,repeated:[],needsConfirmation:false,review:false})
  assert.equal(check.written,false)
  const out=path('work.zip')
  const job=JSON.parse(invoke([...args,'--out',out,'--jig-lang','zh']))
  assert.deepEqual(job.jig,check.jig)
  const zip=unzipSync(readFileSync(out))
  assert.deepEqual(Object.keys(zip).sort(),['READ-ME.txt','checklist.pdf','jig.json','load-001.svg','load-002.svg','load-003.svg','loads.csv','slots.csv'])
  for(const [index,want] of [9,9,2].entries()){
    const svg=strFromU8(zip['load-00'+(index+1)+'.svg'])
    assert.equal(svg.match(/<path /g)?.length,want)
    assert(!/stroke|script|<text|BIN/.test(svg))
  }
  assert.equal(strFromU8(zip['slots.csv']).trim().split('\r\n').length,21)
  assert.match(strFromU8(zip['loads.csv']),/load-003.svg,19,20,2,/)
  assert.equal(strFromU8(zip['checklist.pdf'].slice(0,5)),'%PDF-')
  invoke([...args,'--out',out],1)
})

test('jig flags retain requested copies but block silent duplicates and invalid local presets',t=>{
  const path=files(t)
  const csv='payload,label\n'+marker+',A\n'+marker+',B\n'
  const preset=path('jig.json'), out=path('copies.zip')
  const args=['-','--format','jig','--jig',preset,'--width','40','--shape','tile']
  writeFileSync(preset,readFileSync('examples/jig/jig.json'))
  const blocked=JSON.parse(invoke([...args,'--out',out],3,csv))
  assert.equal(blocked.written,false)
  assert.deepEqual(blocked.jig,{loads:[2],checked:2,repeated:[[1,2]],needsConfirmation:true,review:true})
  assert.equal(readdirSync(path('.')).length,1)
  const approved=JSON.parse(invoke([...args,'--out',out,'--keep-repeats'],0,csv))
  assert.equal(approved.written,true)
  assert.equal(approved.jig.needsConfirmation,false)
  const contents=unzipSync(readFileSync(out))
  assert.match(strFromU8(contents['READ-ME.txt']),/1, 2/)
  for(const buf of Object.values(contents))assert.equal(Buffer.from(buf).includes(marker),false)
  invoke([...args,'--jig-lang','xx','--check'],2)
  invoke(['--keep-repeats','--check'],2)
  invoke(['--format','jig','--check'],2)
  invoke([...args,'--out',path('one.svg')],2)
  writeFileSync(preset,'{"width":1,"private":"'+marker+'"}')
  invoke([...args,'--check'],2)
  writeFileSync(preset,' '.repeat(4097))
  invoke([...args,'--check'],2)
})
