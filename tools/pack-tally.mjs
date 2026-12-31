// Make a local npm archive from an explicit allowlist. No registry or install.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { ZXING_CPP_COMMIT } from 'zxing-wasm/reader'

const root = fileURLToPath(new URL('../', import.meta.url))
const text = path => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n')
const pkg = JSON.parse(text('package.json'))
const lock = JSON.parse(text('package-lock.json')).packages
const name = 'qrkiln-tally'
const version = pkg.version
const tarball = name + '-' + version + '.tgz'
const bin = 'tallyCli.mjs', worker = 'tallyChild.mjs'
const external = ['@napi-rs/canvas', 'pdfjs-dist', 'zxing-wasm']
const fonts = ['@fontsource-variable/manrope', '@fontsource-variable/newsreader', '@fontsource/ibm-plex-mono']

function pin(dep, scope) {
  const path = 'node_modules/' + dep
  const installed = JSON.parse(text(path + '/package.json'))
  const value = pkg[scope]?.[dep]
  if (!/^\d+\.\d+\.\d+$/.test(value) || value !== lock[''][scope]?.[dep] || installed.name !== dep ||
      value !== installed.version || value !== lock[path]?.version || !lock[path].license) {
    throw Error('Recheck the exact dependency, lockfile and local installation for ' + dep)
  }
  return value
}

function notices() {
  const out = [
    'QRKiln Tally ' + version + ' - third-party notices',
    'The example PDFs contain subsets of Newsreader, Manrope and IBM Plex Mono.',
    'The following runtime packages are installed separately by npm.',
    'PDF.js is from Mozilla (https://github.com/mozilla/pdf.js).',
    'The reader uses ZXing-C++ (' + ZXING_CPP_COMMIT + ') and ZXingWasm.cpp under Apache-2.0.',
    'https://github.com/zxing-cpp/zxing-cpp', 'https://github.com/Sec-ant/zxing-wasm', '',
  ]
  for (const dep of [...external, ...fonts]) {
    const path = 'node_modules/' + dep
    const release = pin(dep, fonts.includes(dep) ? 'dependencies' : 'devDependencies')
    out.push('-'.repeat(60), dep + ' ' + release + ' (' + lock[path].license + ')', '', text(path + '/LICENSE').trim(), '')
  }
  for (const file of [
    'cmaps/LICENSE', 'standard_fonts/LICENSE_FOXIT', 'standard_fonts/LICENSE_LIBERATION',
    'wasm/LICENSE_JBIG2', 'wasm/LICENSE_OPENJPEG', 'wasm/LICENSE_PDFJS_JBIG2', 'wasm/LICENSE_PDFJS_OPENJPEG',
  ]) {
    out.push('pdfjs-dist/' + file, '', text('node_modules/pdfjs-dist/' + file).trim(), '')
  }
  return out.join('\n')
}

// A filename alone cannot distinguish the public fixture from a customer's
// replacement. Review deliberate artwork changes before updating these hashes.
const artwork = {
  'sheet-a.pdf': 'e7a7a0ba06233d86397409ef2135c54ba0b555166782c28661e9cd52a6fbc703',
  'sheet-b.pdf': '49af8a46bfe73e003b7bc4cf990c8c811543652570ed5525529a56a40ba73154',
  'sheet-c.pdf': 'f3ab3e6fca7cd87aec3593419ef53dd0fcfc410fcf072a17261eafc996362766',
  'fixed-b.pdf': 'fc8ac760ba36321702d03ae2a9a2c22adc0f56cfbdb159be9acc1b9a118c0f84',
  'fixed-c.pdf': '8374633e215be3fb451be84bec9444068b4b605c8ca3caf1279cdb1805742a6b',
}

function examples() {
  const folder = 'examples/tally/'
  const files = {}
  for (const [file, digest] of Object.entries(artwork)) {
    const path = join(root, folder, file)
    if (!lstatSync(path).isFile()) throw Error('Expected an ordinary public PDF: ' + file)
    const bytes = readFileSync(path)
    if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('Check public fixture ' + file)
    files[folder + file] = bytes
  }
  const rows = Array.from({ length: 12 }, (_, i) => String(481 + i).padStart(6, '0') + ',1')
  files[folder + 'order.csv'] = '\uFEFFcode,qty\r\n' + rows.join('\r\n') + '\r\n'
  return files
}

async function executables() {
  const bundle = await build({
    absWorkingDir: root, entryPoints: ['tools/tallyCli.ts', 'tools/tallyChild.ts'],
    outdir: 'out', outExtension: { '.js': '.mjs' }, write: false, metafile: true,
    platform: 'node', target: 'node24', format: 'esm', bundle: true, external, legalComments: 'inline',
    banner: { js: '#!/usr/bin/env node' },
  })
  const inputs = Object.keys(bundle.metafile.inputs)
  const imports = Object.values(bundle.metafile.outputs).flatMap(out => out.imports)
  const actual = new Set(imports.map(i => i.path).filter(path => !isBuiltin(path)))
  const expected = ['@napi-rs/canvas', 'pdfjs-dist/legacy/build/pdf.mjs', 'zxing-wasm/reader']
  if (inputs.some(path => !/^(src|tools)\/[\w.-]+\.ts$/.test(path)) ||
      actual.size !== expected.length || !expected.every(path => actual.has(path))) {
    throw Error('Inspect the new bundle inputs or runtime dependencies and review their licenses.')
  }
  const files = Object.fromEntries(bundle.outputFiles.map(file => [basename(file.path), file.contents]))
  if (bundle.outputFiles.length !== 2 || !files[bin] || !files[worker]) throw Error('Unexpected entry points.')
  return files
}

function guide(file) {
  return text('docs/' + file)
    .replaceAll('qrkiln-tally-1.8.0.tgz', tarball)
    .replaceAll('](tally-cli.zh-CN.md)', '](README.zh-CN.md)')
    .replaceAll('](tally-cli.md)', '](README.md)')
}

// Tests also build into this disposable area, without replacing release files.
export async function packTally() {
  if (!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(version) ||
      version !== lock[''].version || pkg.license !== 'MIT') throw Error('Check release metadata and package lock.')
  pin('esbuild', 'devDependencies')
  const dependencies = Object.fromEntries(external.map(dep => [dep, pin(dep, 'devDependencies')]))
  const files = {
    ...await executables(), ...examples(), 'LICENSE': text('LICENSE'),
    'THIRD_PARTY_NOTICES.txt': notices(),
    'README.md': guide('tally-cli.md'), 'README.zh-CN.md': guide('tally-cli.zh-CN.md'),
  }
  const manifest = {
    name, version, type: 'module', private: true, license: pkg.license,
    description: 'Check barcode counts and duplicates across trusted local PDFs. Offline CLI for Node 24.',
    repository: 'github:wkg1/qrkiln', funding: { type: 'royalty', url: 'https://app.royalty.dev/wkg1/qrkiln' },
    engines: { node: '>=24' }, bin: { [name]: bin }, files: Object.keys(files).sort(), dependencies,
  }
  const cache = join(root, '.cache')
  mkdirSync(cache, { recursive: true })
  const stage = mkdtempSync(join(cache, 'pack-tally-'))
  try {
    mkdirSync(join(stage, 'examples', 'tally'), { recursive: true })
    writeFileSync(join(stage, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
    for (const [path, bytes] of Object.entries(files)) {
      writeFileSync(join(stage, path), bytes, { mode: path === bin ? 0o755 : 0o644 })
    }
    // Invoke the JS entry point on Windows so npm.cmd never needs a shell.
    const npm = basename(process.env.npm_execpath || '') === 'npm-cli.js' ? process.env.npm_execpath :
      process.platform === 'win32' ? join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js') : undefined
    const args = ['pack', '--offline', '--ignore-scripts', '--no-update-notifier', '--no-audit', '--no-fund',
      '--logs-max=0', '--json', '--cache', join(stage, '.cache'), '--userconfig', join(stage, '.empty-user'),
      '--globalconfig', join(stage, '.empty-global')]
    const [packed] = JSON.parse(execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
      cwd: stage, encoding: 'utf8', windowsHide: true, shell: false, timeout: 60_000,
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR,
        HOME: stage, USERPROFILE: stage, APPDATA: stage, LOCALAPPDATA: stage, TMP: stage, TEMP: stage, TMPDIR: stage,
      },
    }))
    const actual = packed.files.map(file => file.path).sort()
    const expected = [...manifest.files, 'package.json'].sort()
    if (packed.filename !== tarball || JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw Error('Unexpected Tally archive name or contents.')
    }
    return readFileSync(join(stage, tarball))
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const bytes = await packTally()
  mkdirSync(join(root, 'release'), { recursive: true })
  writeFileSync(join(root, 'release', tarball), bytes)
  console.log(tarball)
}
