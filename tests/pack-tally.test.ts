import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const runtime = ['@napi-rs/canvas', 'pdfjs-dist', 'zxing-wasm']
const examples = 'examples/tally/'
const samples = ['order.csv', 'sheet-a.pdf', 'sheet-b.pdf', 'sheet-c.pdf', 'fixed-b.pdf', 'fixed-c.pdf']
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

// All archive members have short UTF-8 names. Reject links, unexpected
// extensions and duplicate members before writing any of the selected files.
function members(archive: Buffer) {
  const data = gunzipSync(archive)
  const files = new Map<string, Buffer>()
  let i = 0
  while (data[i]) {
    const field = (offset: number, length: number) =>
      data.toString('utf8', i + offset, i + offset + length).split('\0')[0]
    const path = field(0, 100)
    const size = parseInt(field(124, 12), 8)
    assert.equal(field(156, 1), '0')
    assert.equal(field(345, 155), '')
    assert.ok(path.startsWith('package/') && !files.has(path.slice(8)))
    assert.ok(size > 0 && i + 512 + size <= data.length)
    if (path === 'package/tallyCli.mjs') assert.equal(parseInt(field(100, 8), 8) & 0o111, 0o111)
    files.set(path.slice(8), data.subarray(i + 512, i + 512 + size))
    i += 512 * (1 + Math.ceil(size / 512))
  }
  assert.ok(data.length >= i + 1024 && data.subarray(i).every(byte => byte === 0))
  return files
}

test('Tally packs reproducibly without install scripts and runs its public examples offline', async t => {
  const { packTally }: { packTally: () => Promise<Buffer> } =
    await import(new URL('../tools/pack-tally.mjs', import.meta.url).href)
  const archive = await packTally()
  assert.equal(hash(await packTally()), hash(archive))
  const files = members(archive)
  assert.deepEqual([...files.keys()].sort(), [
    'package.json', 'LICENSE', 'README.md', 'README.zh-CN.md', 'THIRD_PARTY_NOTICES.txt',
    'tallyCli.mjs', 'tallyChild.mjs', ...samples.map(name => examples + name),
  ].sort())
  const manifest = JSON.parse(files.get('package.json')!.toString())
  assert.equal(manifest.name, 'qrkiln-tally')
  assert.equal(manifest.version, pkg.version)
  assert.equal(manifest.private, true)
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.license, 'MIT')
  assert.deepEqual(manifest.engines, { node: '>=24' })
  assert.deepEqual(manifest.funding, { type: 'royalty', url: 'https://app.royalty.dev/wkg1/qrkiln' })
  assert.deepEqual(manifest.bin, { 'qrkiln-tally': 'tallyCli.mjs' })
  assert.equal(manifest.scripts, undefined)
  assert.deepEqual(manifest.dependencies, Object.fromEntries(runtime.map(dep => [dep, pkg.devDependencies[dep]])))
  for (const dep of runtime) assert.match(manifest.dependencies[dep], /^\d+\.\d+\.\d+$/)
  for (const file of samples) assert.ok(files.get(examples + file)!.equals(readFileSync(examples + file)), file)
  const notices = files.get('THIRD_PARTY_NOTICES.txt')!.toString()
  for (const text of [...runtime, 'Newsreader', 'Manrope', 'IBM Plex Mono', 'Apache License',
    'cmaps/LICENSE', 'standard_fonts/LICENSE_FOXIT', 'wasm/LICENSE_OPENJPEG']) assert.ok(notices.includes(text), text)
  assert.ok((notices.match(/SIL OPEN FONT LICENSE/gi) ?? []).length >= 3)
  for (const [guide, other] of [['README.md', 'README.zh-CN.md'], ['README.zh-CN.md', 'README.md']]) {
    const doc = files.get(guide)!.toString()
    for (const text of ['qrkiln-tally-' + pkg.version + '.tgz', '](' + other + ')', '--offline', '--ignore-scripts',
      'SHA256SUMS.txt', '/TrimBox', 'PARTIAL', '216 ppi', '288 ppi', 'F01', 'fixed-b.pdf']) assert.ok(doc.includes(text), text)
  }
  for (const entry of ['tallyCli.mjs', 'tallyChild.mjs']) {
    const code = files.get(entry)!.toString()
    assert.ok(code.startsWith('#!/usr/bin/env node\n'))
    assert.ok(!code.includes(process.cwd()))
    assert.doesNotMatch(code, /sourceMappingURL|00048[1-9]|00049[0-3]/)
  }

  // The test runs the packed entry points with the checkout's locked runtime
  // dependencies. CI needs neither the npm registry nor a warmed install cache.
  const dir = mkdtempSync(join(realpathSync('.cache'), 'tally 样单 '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, examples), { recursive: true })
  for (const [path, contents] of files) writeFileSync(join(dir, path), contents)
  function run(args: string[], exit: number) {
    const result = spawnSync(process.execPath, ['tallyCli.mjs', ...args], {
      cwd: dir, windowsHide: true, encoding: 'utf8', timeout: 60_000,
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR,
        TEMP: dir, TMP: dir, TMPDIR: dir, NODE_DISABLE_COMPILE_CACHE: '1',
      },
    })
    assert.ifError(result.error)
    assert.equal(result.status, exit, result.stderr)
    assert.doesNotMatch(result.stdout + result.stderr, /00048[1-9]|00049[0-3]|样单|sheet-|fixed-|order\.csv|private-marker/)
    return result.stdout
  }
  assert.match(run(['--help'], 0), /--unique/)
  const check = ['--format', 'Code128', '--list', examples + 'order.csv', examples + 'sheet-a.pdf']
  const first = JSON.parse(run([...check, examples + 'sheet-b.pdf', examples + 'sheet-c.pdf'], 3))
  assert.deepEqual([first.status, first.complete, first.quality, first.reads, first.counts.match, first.missing, first.excess],
    ['review', true, 'normal', 12, 9, 2, 2])
  assert.deepEqual([first.counts.over, first.counts.unexpected], [1, 1])
  const second = JSON.parse(run([...check, '--fine', examples + 'fixed-b.pdf', examples + 'fixed-c.pdf'], 0))
  assert.deepEqual([second.status, second.complete, second.ok, second.quality, second.reads, second.counts.match,
    second.missing, second.excess], ['pass', true, true, 'fine', 12, 12, 0, 0])
  writeFileSync(join(dir, 'private-marker.pdf'), 'private-marker')
  const failed = JSON.parse(run([...check, 'private-marker.pdf', '--csv', 'partial.csv'], 2))
  assert.deepEqual([failed.status, failed.complete, failed.ok, failed.reads, failed.files[1].id, failed.files[1].failed],
    ['incomplete', false, false, 4, 'F02', true])
  const partial = readFileSync(join(dir, 'partial.csv'), 'utf8')
  assert.match(partial, /PARTIAL/)
  assert.doesNotMatch(partial, /private-marker|00048[1-9]|sheet-a\.pdf/)
})
