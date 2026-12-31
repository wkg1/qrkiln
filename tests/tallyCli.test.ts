import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  rmSync, symlinkSync, truncateSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import QRCode from 'qrcode'
import { MAX_PDF } from '../src/proofCore'
import type { TallyResult } from '../src/tallyTypes'

const marker = 'private-job-57290'
const cli = fileURLToPath(new URL('../tools/tallyCli.ts', import.meta.url))
const dev = ['--import', import.meta.resolve('tsx'), cli]
const fixture = (name: string) => fileURLToPath(new URL('../examples/' + name + '.pdf', import.meta.url))
const format = ['--format', 'QRCode']
const unique = [...format, '--unique']
function workspace(t: TestContext) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'qrkiln ' + marker + ' 茶 '))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return (name: string) => join(root, name)
}
function privateOutput(text: string) {
  for (const token of [marker, 'example.org', 'YAROFELL', 'SOUNDINGS', '%PDF-', '.pdf:', 'Error: ']) {
    assert.equal(text.includes(token), false, 'Sensitive text in output')
  }
  assert.doesNotMatch(text, /[a-f0-9]{64}/)
}

function run(args: string[], code: number, command: string[] = dev) {
  const child = spawnSync(process.execPath, [...command, ...args], {
    windowsHide: true, shell: false, encoding: 'utf8', timeout: 90_000, maxBuffer: 8 * 1024 * 1024,
  })
  assert.ifError(child.error)
  privateOutput(child.stdout)
  privateOutput(child.stderr)
  assert.equal(child.status, code, child.stderr || 'Unexpected tally exit status')
  if (code === 2) assert.match(child.stderr, /^qrkiln-tally: /)
  else assert.equal(child.stderr, '')
  return child
}

// Only validation and protocol tests use a standalone bundled parent. This also
// tests the installed CLI's sibling path (tallyChild.mjs) in a Unicode folder.
function bundle(path: (file: string) => string) {
  const main = path('tallyCli.mjs')
  buildSync({ entryPoints: [cli], bundle: true, platform: 'node', target: 'node24', format: 'esm', outfile: main })
  return [main]
}

test('help, exclusive modes and option errors are private and never create reports', t => {
  const path = workspace(t), command = bundle(path)
  const out = path('none.json')
  const pdf = fixture('revision/approved')
  assert.match(run(['--help'], 0, command).stdout, /--unique/)
  for (const args of [
    [], ['--unique', pdf], [...format, pdf], [...unique, '--list', marker, pdf], [...unique],
    [...unique, '--dir', path('.'), pdf], [...unique, '--unique', pdf], [...unique, ...format, pdf],
    [...unique, '--lang', marker, pdf], [...unique, '--' + marker, pdf], ['--format', marker, '--unique', pdf],
    [...unique, '--dir=', pdf], [...unique, '--csv', path('not-csv.txt'), pdf], [...unique, '--html'],
    [...unique, '--csv', path('a.csv'), '--csv', path('b.csv'), pdf], [...unique, '--help', pdf],
  ]) {
    assert.equal(run(['--json', out, ...args], 2, command).stdout, '')
    assert.equal(existsSync(out), false)
  }
})

test('rejects duplicate files, invalid inputs, bad lists and existing outputs before scanning', t => {
  const path = workspace(t), command = bundle(path)
  const report = path('output.json')
  const reject = (args: string[]) => {
    const result = run([...args, '--json', report], 2, command)
    assert.equal(result.stdout, '')
    assert.equal(existsSync(report), false)
    return result.stderr
  }
  reject([...unique, '--dir', path('.')])
  reject([...unique, path('missing.pdf')])
  const pdf = path('标签.PDF'), alias = path('alias.pdf')
  writeFileSync(pdf, '')
  reject([...unique, pdf])
  writeFileSync(pdf, marker)
  linkSync(pdf, alias)
  reject([...unique, pdf, pdf])
  reject([...unique, pdf, alias])
  reject([...unique, '--dir', path('.')])
  const list = path('list.csv')
  writeFileSync(list, 'code,qty\n' + marker + ',1\n' + marker + ',2\n')
  assert.match(reject([...format, '--list', list, pdf]), /duplicate.*row 2.*row 1/)
  writeFileSync(list, Buffer.from([0xff, 0xfe]))
  assert.match(reject([...format, '--list', list, pdf]), /encoding/)
  reject([...unique, '--csv', list, pdf])
  assert.deepEqual(readFileSync(list), Buffer.from([0xff, 0xfe]))
  reject([...unique, '--html', path('absent/out.html'), pdf])
  truncateSync(pdf, MAX_PDF + 1)
  reject([...unique, pdf])
  const special = path('directory.pdf')
  mkdirSync(special)
  reject([...unique, special])
  // Junctions do not require the Windows privilege for creating file symlinks.
  const linked = path('link')
  symlinkSync(special, linked, process.platform === 'win32' ? 'junction' : 'dir')
  writeFileSync(join(special, 'job.pdf'), marker)
  reject([...unique, '--dir', linked])
  reject([...unique, join(linked, 'job.pdf')])
  if (process.platform !== 'win32') {
    symlinkSync(alias, path('linked.pdf'))
    reject([...unique, path('linked.pdf')])
  }
  const many = path('many')
  mkdirSync(many)
  for (let i = 0; i < 51; i++) writeFileSync(join(many, i + '.pdf'), marker)
  reject([...unique, '--dir', many])
})

test('manifest matches exact quantities across three PDFs in sorted directory order', t => {
  const path = workspace(t)
  copyFileSync(fixture('revision/approved'), path('2 original.PDF'))
  copyFileSync(fixture('revision/reprint'), path('10 重印.pdf'))
  copyFileSync(fixture('revision/corrected'), path('3 corrected.pdf'))
  mkdirSync(path('nested'))
  writeFileSync(path('nested/ignore.pdf'), marker)
  const urls = [2, 5, 3, 1, 4, 6].map(n => 'https://example.org/tea/0' + n)
  const list = path('订单 ' + marker + '.tsv')
  writeFileSync(list, '\uFEFF条码\t数量\r\n' + urls.map(u => u + '\t3').join('\r\n') + '\r\n')
  const csv = path('结果.csv'), html = path('交接.html'), json = path('summary.json')
  const args = [...format, '--dir', path('.'), '--list', list, '--fine', '--lang', 'zh',
    '--csv', csv, '--html', html, '--json', json]
  const { stdout } = run(args, 0)
  const result = JSON.parse(stdout)
  assert.equal(result.format, 'QRCode')
  assert.equal(result.quality, 'fine')
  assert.equal(result.status, 'pass')
  assert.equal(result.complete, true)
  assert.equal(result.reads, 18)
  assert.equal(result.counts.match, 6)
  assert.equal(result.files[0].id, 'F01')
  assert.equal(result.groups[0].row, 1)
  assert.deepEqual(result.groups[0].locations.map((p: { hit: number }) => p.hit), [5, 2, 2])
  assert.equal(readFileSync(json, 'utf8'), stdout)
  const table = readFileSync(csv, 'utf8'), sheet = readFileSync(html, 'utf8')
  privateOutput(table)
  privateOutput(sheet)
  assert.match(table, /JOB,COUNTS_MATCH,ALL_FILES,MANIFEST,QRCODE,FINE/)
  assert.match(sheet, /<html lang="zh/)
  assert.match(sheet, /<td>1<\/td><td>已扫描<\/td>/)
  assert.equal(run(args, 2).stdout, '')
  assert.equal(readFileSync(json, 'utf8'), stdout)
  assert.equal(readFileSync(csv, 'utf8'), table)
})

test('a blank page and a repeated QR require review without exposing any decoded text', () => {
  const result: TallyResult = JSON.parse(run([...unique, fixture('proof/galley')], 3).stdout)
  assert.ok(result.complete && !result.ok)
  assert.equal(result.reads, 7)
  assert.deepEqual(result.files[0].empty, [5])
  assert.deepEqual(result.groups.find(g => g.status === 'repeat')?.locations.map(o => o.page), [6, 7])
})

test('explicit files stay in order and a corrupt input is not counted as a clean scan', t => {
  const path = workspace(t)
  const bad = path('z-' + marker + '.pdf')
  const ok = path('a-' + marker + '.pdf')
  writeFileSync(bad, '%PDF-1.7\n' + marker + '\n%%EOF')
  copyFileSync(fixture('revision/approved'), ok)
  const csv = path('partial.csv'), html = path('partial.html'), json = path('partial.json')
  const { stdout, stderr } = run([...unique, bad, ok, '--csv', csv, '--html', html, '--json', json], 2)
  const result = JSON.parse(stdout)
  assert.equal(result.status, 'incomplete')
  assert.ok(!result.complete && !result.ok)
  assert.match(stderr, /F01: badPdf/)
  assert.equal(result.files[0].error, 'badPdf')
  assert.equal(result.files[0].failed, true)
  assert.equal(result.files[1].id, 'F02')
  assert.equal(result.files[1].reads, 6)
  assert.equal(result.groups[0].locations[0].file, 2)
  assert.equal(readFileSync(json, 'utf8'), stdout)
  const table = readFileSync(csv, 'utf8'), sheet = readFileSync(html, 'utf8')
  assert.match(table, /JOB,INCOMPLETE,PARTIAL/)
  assert.match(sheet, /[Ii]ncomplete/)
  privateOutput(table)
  privateOutput(sheet)
})

// A valid PDF with one noncanonical QR payload. Hashing the text before
// validating would hide its leading space and wrongly produce a clean result.
function paddedCode() {
  const m = QRCode.create(' ' + marker).modules
  let body = '3 0 0 3 15 15 cm 0 g\n'
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
    if (m.get(y, x)) body += x + ' ' + (m.size - 1 - y) + ' 1 1 re\n'
  }
  body += 'f\n'
  let pdf = '%PDF-1.7\n'
  const offsets = ['0000000000 65535 f ']
  for (const object of [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 150 150] /Resources << >> /Contents 4 0 R >>',
    '<< /Length ' + body.length + ' >>\nstream\n' + body + 'endstream',
  ]) {
    offsets.push(String(pdf.length).padStart(10, '0') + ' 00000 n ')
    pdf += (offsets.length - 1) + ' 0 obj\n' + object + '\nendobj\n'
  }
  return pdf + 'xref\n0 5\n' + offsets.join('\n') + '\ntrailer\n<< /Root 1 0 R /Size 5 >>\nstartxref\n' +
    pdf.length + '\n%%EOF\n'
}

test('invalid decoded text remains unsupported and never satisfies a private list entry', t => {
  const path = workspace(t)
  const pdf = path(marker + '.pdf'), list = path(marker + '.csv')
  writeFileSync(pdf, paddedCode())
  writeFileSync(list, 'code\n' + marker + '\n')
  const result: TallyResult = JSON.parse(run([...format, '--list', list, pdf], 3).stdout)
  assert.equal(result.unsupported, 1)
  assert.equal(result.missing, 1)
  assert.equal(result.counts.match, 0)
  assert.equal(result.groups[0].row, 1)
})

test('the parent rejects malformed and oversized worker responses and hides stderr', t => {
  const path = workspace(t), command = bundle(path)
  const jobs = ['noise', 'extra', 'wrong', 'raw', 'bounds', 'repeat', 'code', 'exit', 'large', 'empty']
  jobs.forEach((name, i) => writeFileSync(path(i + '.pdf'), name))
  // This stand-in runs from the same location as the installed worker. It
  // exercises protocol and exit handling without relying on malformed PDFs.
  writeFileSync(path('tallyChild.mjs'), [
    "import {readFileSync} from 'node:fs'",
    "const op=readFileSync(0).subarray(32).toString()",
    "const secret='" + marker + "'",
    "process.stderr.write(secret)",
    "const box={left:0,top:0,width:0.5,height:0.5}",
    "const hit={page:1,text:'a'.repeat(64),box}",
    "const scan={pages:1,sizes:[{width:10,height:10}],hits:[hit],limited:[]}",
    "const head={protocol:1,format:process.argv[2],quality:process.argv[3]}",
    "const out={...head,scan}",
    "if(op==='noise')process.stdout.write(secret)",
    "if(op==='extra')scan.path=secret",
    "if(op==='wrong')out.format='QR'",
    "if(op==='raw')hit.text=secret",
    "if(op==='bounds')box.left=2",
    "if(op==='repeat')scan.limited=[1,1]",
    "if(op==='code'){delete out.scan;out.error=secret;process.exitCode=2}",
    "if(op==='exit')process.exitCode=1",
    "if(op==='large')process.stdout.write('X'.repeat(2*1024*1024))",
    "if(op!=='empty')process.stdout.write(JSON.stringify(out))",
  ].join('\n'))
  const { stdout } = run([...unique, '--dir', path('.')], 2, command)
  const job: TallyResult = JSON.parse(stdout)
  assert.equal(job.complete, false)
  assert.equal(job.files.length, jobs.length)
  assert.ok(job.files.every(file => file.failed))
  assert.equal(job.reads, 0)
})
