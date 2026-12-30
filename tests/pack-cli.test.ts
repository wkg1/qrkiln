import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const archive = 'release/qrkiln-cli-' + pkg.version + '.tgz'
const font = 'fonts/manrope-latin-wght-normal.woff2'

// This package uses only short, ordinary tar members. Inspect them in memory
// without extracting arbitrary paths or requiring a system tar executable.
function members() {
  const data = gunzipSync(readFileSync(archive))
  const files = new Map<string, Buffer>()
  for (let i = 0; data[i];) {
    const field = (offset: number, length: number) =>
      data.toString('utf8', i + offset, i + offset + length).split('\0')[0]
    const path = field(0, 100)
    const size = parseInt(field(124, 12), 8)
    assert.equal(field(156, 1), '0')
    assert.ok(path.startsWith('package/') && !files.has(path.slice(8)))
    assert.ok(size > 0 && i + 512 + size <= data.length)
    if (path === 'package/qrkiln.mjs') assert.equal(parseInt(field(100, 8), 8) & 0o111, 0o111)
    files.set(path.slice(8), data.subarray(i + 512, i + 512 + size))
    i += 512 * (1 + Math.ceil(size / 512))
  }
  return files
}

test('CLI archive contains a relocatable executable, licensed font and public demo only', { skip: !existsSync(archive) }, t => {
  const files = members()
  assert.deepEqual([...files.keys()].sort(),
    ['LICENSE', 'README.md', 'THIRD_PARTY_NOTICES.txt', font, 'package.json', 'qrkiln.mjs', 'tables.csv'].sort())
  const manifest = JSON.parse(files.get('package.json')!.toString())
  assert.equal(manifest.name, 'qrkiln-cli')
  assert.equal(manifest.version, pkg.version)
  assert.equal(manifest.private, true)
  assert.deepEqual(manifest.funding, {type: 'royalty', url: 'https://app.royalty.dev/wkg1/qrkiln'})
  assert.deepEqual(manifest.bin, { qrkiln: 'qrkiln.mjs' })
  assert.deepEqual(manifest.dependencies, { '@napi-rs/canvas': pkg.devDependencies['@napi-rs/canvas'] })
  assert.equal(manifest.scripts, undefined)
  assert.match(files.get('THIRD_PARTY_NOTICES.txt')!.toString(), /SIL OPEN FONT LICENSE/i)
  assert.match(files.get('THIRD_PARTY_NOTICES.txt')!.toString(), /Apache License/)
  assert.equal(files.get('tables.csv')!.toString(), readFileSync('public/tables.csv', 'utf8').replaceAll('\r\n', '\n'))
  const exe = files.get('qrkiln.mjs')!
  assert.ok(exe.toString().startsWith('#!/usr/bin/env node\n'))
  assert.ok(!exe.includes(process.cwd()))

  // Resolve the external renderer from the checkout while testing the actual
  // packaged executable and font. The test never contacts the npm registry.
  const dir = mkdtempSync(join('release', 'cli 测试 '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'qrkiln.mjs'), exe)
  function run(args: string[], status: number) {
    const result = spawnSync(process.execPath, [join(dir, 'qrkiln.mjs'), ...args], {
      input: files.get('tables.csv'), encoding: 'utf8', windowsHide: true, timeout: 30000,
      env: { ...process.env, DISABLE_SYSTEM_FONTS_LOAD: '1' },
    })
    assert.ifError(result.error)
    assert.equal(result.status, status, result.stderr)
    assert.doesNotMatch(result.stdout + result.stderr, /example\.com|TABLE 01|cli 测试|tools\/cli\.ts/)
    return result.stdout
  }
  assert.match(run(['--help'], 0), /--gcode/)
  run(['-', '--check'], 1)
  mkdirSync(join(dir, 'fonts'))
  writeFileSync(join(dir, font), files.get(font)!)
  const summary = JSON.parse(run(['-', '--check', '--strict', '--width', '47'], 0))
  assert.equal(summary.verified, 12)
  assert.equal(summary.written, false)
  const proof=join(dir,'demo.json'),file=join(dir,'demo.pdf')
  writeFileSync(proof, JSON.stringify({
    shop:'Sample workshop',reference:'DEMO-012',lang:'en',currency:'USD',unit:'2.98',shipping:'6.00',showPrice:true
  }))
  const result=JSON.parse(run(['-', '--format', 'proof','--proof',proof,'--width','47','--out',file],0))
  assert.equal(result.verified,12)
  assert.equal(result.written,true)
  assert.ok(readFileSync(file).toString('ascii',0,5)==='%PDF-')
})
