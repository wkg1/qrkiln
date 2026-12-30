import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { Image } from '@napi-rs/canvas'
import { strFromU8, unzipSync } from 'fflate'
import { PRESS_LIMIT } from '../src/pressInput'
import { pressCommand } from '../tools/press-command'

const marker = 'SecretPress483'
const address = 'https://example.org/' + marker + '?x=%2f+%2F#听书'
const one = 'url,label\n' + address + ',第一章 ' + marker + '\n'
const two = '\uFEFFlabel\turl\r\n第一章 ' + marker + '\t' + address + '\r\n第二章\thttps://example.org/second\r\n'
function work(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'qrkiln-press-'))
  t.after(() => {
    for (const file of readdirSync(dir)) unlinkSync(join(dir, file))
    rmdirSync(dir)
  })
  return (name: string) => join(dir, name)
}

function inspect(status: number | null, expected: number, out: string, err: string) {
  assert.ok(!(out + err).includes(marker), 'private marker in terminal output')
  assert.doesNotMatch(out + err, /https?:\/\/|第一章|第二章|qrkiln-press-/)
  assert.equal(status, expected, err || out)
  if (expected === 0 || expected === 3) {
    assert.equal(err.trim(), '')
    assert.ok(out.trim())
  } else {
    assert.ok(err.trim())
    assert.equal(out.trim(), '')
  }
  return out
}

function cli(args: string[], expected = 0, input: string | Buffer = '') {
  const child = spawnSync(process.execPath, ['--import', 'tsx', 'tools/cli.ts', 'press', ...args], {
    input, encoding: 'utf8', timeout: 30000, windowsHide: true,
  })
  assert.ifError(child.error)
  return inspect(child.status, expected, child.stdout, child.stderr)
}

// Exercise validation in-process so a table of bad arguments needs no subprocesses.
async function run(args: string[], expected = 0) {
  const { log, error } = console
  let out = '', err = ''
  console.log = (...args) => { out += args.join(' ') + '\n' }
  console.error = (...args) => { err += args.join(' ') + '\n' }
  try {
    const status = await pressCommand(args)
    inspect(status, expected, out, err)
    return out ? JSON.parse(out) : undefined
  } finally {
    console.log = log
    console.error = error
  }
}

test('press dispatches from the CLI, accepts piped input and enforces its byte limit', () => {
  assert.match(cli(['--help']), /--keep-repeats[\s\S]*--allow-small/)
  const check = JSON.parse(cli(['-', '--check'], 0, one))
  assert.equal(check.rows, 1)
  assert.equal(check.verified, 1)
  assert.equal(check.matched, 2)
  assert.equal(check.written, false)
  assert.equal(check.mm, 26)
  assert.equal(check.linkCheck, 'NOT_VISITED')
  cli(['-', '--check'], 2, Buffer.alloc(PRESS_LIMIT + 1, 32))
})

test('the inclusive byte limit and a single row still produce a complete A4 package', async t => {
  const path = work(t)
  const input = path('book.csv'), output = path('codes.zip')
  const bytes = Buffer.alloc(PRESS_LIMIT, 32)
  bytes.write(one)
  writeFileSync(input, bytes)
  const result = await run([input, '--out', output])
  assert.deepEqual([result.verified, result.matched, result.written], [1, 2, true])
  const files = unzipSync(readFileSync(output))
  assert.deepEqual(Object.keys(files).sort(), [
    'PNG/chapter-001.png', 'README.txt', 'SVG/chapter-001.svg', 'index.csv', 'manual-review.csv', 'proof.pdf', 'report.csv',
  ])
  assert.match(strFromU8(files['README.txt']), /Print proof\.pdf on A4/)
  assert.match(strFromU8(files['report.csv']), /,Q,26,/)
  assert.ok(result.effectiveDpi >= 600)
})

test('one proof package per job, with matching check and export reports and no private terminal fields', async t => {
  const path = work(t)
  const input = path('客户 ' + marker + '.tsv'), output = path('校对 ' + marker + '.ZIP')
  writeFileSync(input, two)
  const args = [input, '--prefix', marker, '--start', '999', '--width=30.5', '--dpi', '300',
    '--ecc', 'h', '--lang', 'zh', '--paper', 'Letter']
  const check = await run([...args, '--check'])
  assert.deepEqual(readdirSync(path('.')), ['客户 ' + marker + '.tsv'])
  const summary = JSON.parse(cli([...args, '--out', output]))
  assert.deepEqual(summary, { ...check, written: true })
  assert.deepEqual([summary.rows, summary.verified, summary.matched, summary.failed], [2, 2, 4, null])
  assert.ok(summary.effectiveDpi >= 300 && summary.effectiveDpi < 600)
  assert.equal(summary.mm, 30.5)
  const parts = unzipSync(readFileSync(output))
  assert.equal(Object.keys(parts).length, 9)
  assert.ok(parts['PNG/' + marker + '-0999.png'])
  assert.ok(parts['SVG/' + marker + '-1000.svg'])
  assert.match(strFromU8(parts['README.txt']), /二维码/)
  assert.ok(strFromU8(parts['index.csv']).includes(address))
  const report = strFromU8(parts['report.csv'])
  assert.equal(report.match(/MATCH,MATCH,,NOT_VISITED/g)?.length, 2)
  assert.match(report, /,H,30\.5,/)
  assert.match(Buffer.from(parts['proof.pdf']).toString('latin1'), /\/MediaBox \[0 0 612 792\]/)
  assert.equal(readFileSync(input, 'utf8'), two)
})

test('repeated links and sub-0.3 mm modules require independent opt-ins after full scans', async t => {
  const path = work(t)
  const input = path('order.csv'), output = path('output.zip')
  writeFileSync(input, one + address + ',Second\n')
  const args = [input, '--width', '12', '--dpi', '300', '--ecc', 'H']
  const check = JSON.parse(cli([...args, '--check'], 3))
  assert.deepEqual(check.repeated, [{ row: 2, firstRow: 1 }])
  assert.deepEqual(check.required, ['--keep-repeats', '--allow-small'])
  assert.ok(check.smallModules && check.moduleMm < 0.3)
  assert.ok(check.suggestedWidthMm > check.mm)
  const resized = await run([input, '--width', String(check.suggestedWidthMm), '--dpi', '300', '--ecc', 'H',
    '--check', '--keep-repeats'])
  assert.equal(resized.smallModules, false)
  assert.equal(resized.moduleMm, 0.3)
  assert.equal(check.matched, 4)
  for (const [flag, missing] of [['--keep-repeats', '--allow-small'], ['--allow-small', '--keep-repeats']]) {
    const blocked = await run([...args, '--out', output, flag], 3)
    assert.deepEqual(blocked.required, [missing])
    assert.equal(blocked.written, false)
    assert.ok(!existsSync(output))
  }
  const ok = await run([...args, '--out', output, '--allow-small', '--keep-repeats'])
  assert.deepEqual(ok, { ...check, required: [], written: true })
  const files = unzipSync(readFileSync(output))
  assert.deepEqual(files['PNG/chapter-001.png'], files['PNG/chapter-002.png'])
  assert.match(strFromU8(files['report.csv']), /MATCH,MATCH,1,NOT_VISITED/)
})

test('a failed final PNG read blocks writing even with both acknowledgements', async t => {
  const path = work(t)
  const input = path('book.csv'), output = path('output.zip')
  writeFileSync(input, one)
  const decode = Image.prototype.decode
  let calls = 0
  t.mock.method(Image.prototype, 'decode', async function(this: Image) {
    await decode.call(this)
    if (++calls === 2) throw new Error(marker)
  })
  const summary = await run([input, '--out', output, '--allow-small', '--keep-repeats'], 3)
  assert.deepEqual(summary.failed, { row: 1, format: 'png' })
  assert.deepEqual([summary.verified, summary.matched, summary.written], [0, 1, false])
  assert.ok(!existsSync(output))
})

test('invalid options, unsafe names, input types and malformed tables cannot create output', async t => {
  const path = work(t)
  const input = path(marker + '.csv'), output = path(marker + '.zip')
  writeFileSync(input, one)
  const out = [input, '--out', output]
  for (const args of [
    [input], ['--check'], [input, input, '--check'], [...out, '--check'], [...out, '--help'],
    [...out, '--out', output], [...out, '--keep-repeats', '--keep-repeats'], [...out, '--allow-small=false'],
    [...out, '--unknown=' + marker], [...out, '--prefix', '../' + marker], [...out, '--prefix', '1'],
    [...out, '--width', '12.05'], [...out, '--width', '26mm'], [...out, '--width', '6e1'],
    [...out, '--width', '60.1'], [...out, '--width', '11.9'], [...out, '--dpi', '1200'],
    [...out, '--start', '0'], [...out, '--start', '1.2'], [...out, '--ecc', 'L'],
    [...out, '--paper', 'legal'], [...out, '--lang', 'fr'], [input, '--out', path('codes.pdf')],
    [input, '--out', path('NUL.zip')], [input, '--out', path('x:ads.zip')],
    [input, '--out', '//server/share/' + marker + '.zip'], [path('.'), '--check'], [address, '--check'],
    ['CON.txt', '--check'], ['//server/share/input.csv', '--check'], ['C:relative.csv', '--check'],
  ]) await run(args, 2)
  await run([path('absent.csv'), '--check'], 1)
  await run([input, '--out', path('missing/output.zip')], 1)
  writeFileSync(input, two)
  await run([...out, '--start', '9999'], 2)
  for (const data of [Buffer.from([0xff, 0xfe]), Buffer.alloc(PRESS_LIMIT + 1), '', 'url,label\n',
    one + '\0', one + '"unclosed', marker + '\n', 'https://user:' + marker + '@example.org',
    address + ',=1+1', address + ',' + 'x'.repeat(97), address + 'a'.repeat(512), (address + '\n').repeat(101)]) {
    writeFileSync(input, data)
    await run(out, 2)
  }
  assert.ok(!existsSync(output))
})

test('an existing or newly created destination is never overwritten', async t => {
  const path = work(t)
  const input = path('book.csv'), output = path(marker + '.zip')
  writeFileSync(input, one)
  writeFileSync(output, marker)
  const args = [input, '--out', output]
  await run(args, 1)
  assert.equal(readFileSync(output, 'utf8'), marker)
  unlinkSync(output)
  const decode = Image.prototype.decode
  t.mock.method(Image.prototype, 'decode', async function(this: Image) {
    if (!existsSync(output)) writeFileSync(output, marker, { flag: 'wx' })
    await decode.call(this)
  })
  await run(args, 1)
  assert.equal(readFileSync(output, 'utf8'), marker)
})

test('dangling outputs and linked input files are rejected', async t => {
  const path = work(t)
  const input = path('book.csv'), output = path('output.zip')
  writeFileSync(input, one)
  // Windows supports dangling junctions without file symlink privileges.
  // Both are reparse points that must be rejected by lstat before opening.
  const type = process.platform === 'win32' ? 'junction' : 'file'
  symlinkSync(type === 'junction' ? path('missing') : input, path('link.csv'), type)
  symlinkSync(path('target.zip'), output, type)
  await run([path('link.csv'), '--check'], 2)
  await run([input, '--out', output], 1)
  assert.ok(!existsSync(path('target.zip')))
})
