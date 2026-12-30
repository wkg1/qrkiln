import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { strFromU8, unzipSync } from 'fflate'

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
