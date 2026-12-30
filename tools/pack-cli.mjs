// Build a local release archive without publishing or installing anything.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const text = path => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n')
const pkg = JSON.parse(text('package.json'))
const lock = JSON.parse(text('package-lock.json')).packages
const name = 'qrkiln-cli'
const version = pkg.version
const canvas = '@napi-rs/canvas'
const renderer = pkg.devDependencies[canvas]
const fontPackage = 'node_modules/@fontsource-variable/manrope'
const font = 'manrope-latin-wght-normal.woff2'
// A top-level bin also keeps npm's executable bit in archives made on Windows.
const bin = 'qrkiln.mjs'
if (!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(version) || version !== lock[''].version ||
    !/^\d+\.\d+\.\d+$/.test(renderer) || renderer !== lock['node_modules/' + canvas].version) {
  throw Error('Check the project version, exact canvas dependency and package lock.')
}

// Keep the source checkout's loader intact. In the package, resolve the font
// relative to the executable and load the native module inside the CLI's
// existing error handler, even when esbuild flattens dynamic imports.
function packagedCanvas() {
  const original = text('tools/canvas.ts')
  const sourcePath = '../' + fontPackage + '/files/' + font
  const bundled = original
    .replace(/import\s+(\{[^}]+\})\s+from\s+['"]@napi-rs\/canvas['"]/, "const $1 = await import('@napi-rs/canvas')")
    .replace(sourcePath, './fonts/' + font)
    .replace(/GlobalFonts\.registerFromPath\([^)]*\)/, 'if (!$&) throw Error("Cannot load Manrope")')
  if (!bundled.includes('./fonts/' + font) || !bundled.includes('if (!GlobalFonts.registerFromPath(')) {
    throw Error('Update the package adapter to match tools/canvas.ts.')
  }
  return bundled
}

const bundled = await build({
  absWorkingDir: root,
  entryPoints: ['tools/cli.ts'],
  platform: 'node', target: 'node24', format: 'esm', bundle: true,
  external: [canvas], write: false, metafile: true, legalComments: 'inline',
  // Several bundled CommonJS libraries still require Node built-ins.
  banner: { js: '#!/usr/bin/env node\nimport { createRequire as makeRequire } from "node:module"\nconst require = makeRequire(import.meta.url)' },
  plugins: [{
    name: 'installed-cli',
    setup(esbuild) {
      esbuild.onLoad({ filter: /[\\/]tools[\\/]canvas\.ts$/ }, () => ({ loader: 'ts', contents: packagedCanvas() }))
      esbuild.onLoad({ filter: /[\\/]tools[\\/]cli\.ts$/ }, () => ({
        loader: 'ts',
        contents: text('tools/cli.ts')
          .replaceAll('node --import tsx tools/cli.ts', 'qrkiln')
          .replaceAll('public/tables.csv', 'node_modules/qrkiln-cli/tables.csv')
          .replaceAll('Check Node and npm ci installation.', 'Check Node, the packaged font and optional platform dependencies.'),
      }))
    },
  }],
})
const imports = Object.values(bundled.metafile.outputs).flatMap(output => output.imports)
if (!imports.some(item => item.path === canvas && item.kind === 'dynamic-import') ||
    imports.some(item => item.path !== canvas && !isBuiltin(item.path))) {
  throw Error('Unexpected runtime dependency in the CLI bundle.')
}

// Use esbuild's actual input graph so new dependencies cannot silently lose
// their license when the browser and CLI builds diverge.
const modules = new Set([fontPackage, 'node_modules/' + canvas])
for (const input of Object.keys(bundled.metafile.inputs)) {
  const module = input.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)
  if (module) modules.add(module[1])
}
const notices = ['QRKiln CLI ' + version, '', 'The native canvas renderer is installed separately by npm.', '']
for (const path of [...modules].sort()) {
  const dep = JSON.parse(text(path + '/package.json'))
  const files = readdirSync(join(root, path)).filter(file => /^(licen[sc]e|notice|copying)([.-]|$)/i.test(file)).sort()
  if (!files.length || dep.version !== lock[path]?.version) throw Error('Check installed version and notices for ' + path)
  notices.push('-'.repeat(60), dep.name + ' ' + dep.version + ' (' + lock[path].license + ')', '')
  for (const file of files) notices.push(text(path + '/' + file).trim(), '')
}

const manifest = {
  name, version, private: true, type: 'module', license: pkg.license,
  description: 'Check QR tags and export 3MF, STL, SVG, PNG and PDF files from a local CSV or TSV.',
  repository: 'github:wkg1/qrkiln',
  funding: {type:'royalty',url:'https://app.royalty.dev/wkg1/qrkiln'},
  engines: { node: '>=24' },
  bin: { qrkiln: bin },
  files: [bin, 'fonts/' + font, 'THIRD_PARTY_NOTICES.txt', 'tables.csv'],
  dependencies: { [canvas]: renderer },
}
const archive = name + '-' + version + '.tgz'
const stage = mkdtempSync(join(tmpdir(), 'qrkiln-pack-'))
try {
  mkdirSync(join(stage, 'fonts'))
  writeFileSync(join(stage, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
  writeFileSync(join(stage, bin), bundled.outputFiles[0].contents, { mode: 0o755 })
  copyFileSync(join(root, fontPackage, 'files', font), join(stage, 'fonts', font))
  writeFileSync(join(stage, 'LICENSE'), text('LICENSE'))
  writeFileSync(join(stage, 'THIRD_PARTY_NOTICES.txt'), notices.join('\n'))
  writeFileSync(join(stage, 'README.md'), text('docs/npm.md').replace(/qrkiln-cli-[\d.]+\.tgz/g, archive))
  // Never pack a workshop's working CSV or other local files.
  const demo = Array.from({ length: 12 }, (_, index) => {
    const id = String(index + 1).padStart(2, '0')
    return 'https://example.com/menu?t=' + id + ',TABLE ' + id
  })
  writeFileSync(join(stage, 'tables.csv'), ['url,label', ...demo, ''].join('\n'))

  // npm.cmd requires a shell on Windows. Use npm's JS entrypoint instead.
  const npm = basename(process.env.npm_execpath || '') === 'npm-cli.js' ? process.env.npm_execpath :
    process.platform === 'win32' ? join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js') : undefined
  const args = ['pack', '--offline', '--ignore-scripts', '--no-update-notifier', '--no-audit', '--no-fund',
    '--logs-max=0', '--json']
  const [packed] = JSON.parse(execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
    cwd: stage, encoding: 'utf8', windowsHide: true,
  }))
  const expected = [...manifest.files, 'package.json', 'README.md', 'LICENSE'].sort()
  const actual = packed.files.map(file => file.path).sort()
  if (packed.filename !== archive || JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw Error('Unexpected package name or archive contents.')
  }
  mkdirSync(join(root, 'release'), { recursive: true })
  copyFileSync(join(stage, archive), join(root, 'release', archive))
  console.log(archive)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
