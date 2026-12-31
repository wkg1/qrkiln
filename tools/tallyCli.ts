/** Local batch entry point. Only the separate tallyChild process loads a PDF renderer. */
import { spawnSync } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import {
  closeSync, constants, fstatSync, lstatSync, opendirSync, openSync, readSync, unlinkSync, writeFileSync,
  type BigIntStats,
} from 'node:fs'
import { dirname, extname, join, parse, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { MAX_PDF } from '../src/proofCore'
import { decodeTallyList, parseTallyList, tally } from '../src/tallyCore'
import { tallyCsv, tallySheet } from '../src/tallyReport'
import {
  TALLY_FORMATS, TALLY_LIMITS as limits, TallyFailure,
  type TallyFile, type TallyFormat, type TallyQuality, type TallyScan,
} from '../src/tallyTypes'

const help = [
  'QRKiln Tally | Check a batch of trusted local PDFs for one barcode format',
  '',
  '  qrkiln-tally --format Code128|QRCode|DataMatrix|EAN13 (--list FILE | --unique)',
  '               [--fine] [--lang en|zh] [--csv FILE.csv] [--html FILE.html]',
  '               [--json FILE.json] (--dir FOLDER | FILE.pdf [FILE.pdf ...])',
  '',
  '  --list FILE   UTF-8 CSV or TSV with a code header and optional qty (default 1).',
  '                Keep leading zeros. Put each distinct code on one data row.',
  '  --unique      Check for repeated values across the batch, without a list.',
  '  --dir FOLDER  Only .pdf files in that folder, in UTF-16 filename order.',
  '                Otherwise use argument order. F01 is the first PDF, F02 the next.',
  '  --fine        Target 288 ppi instead of 216. Page cap about 9.2 MP.',
  '                Limited or empty pages need review.',
  '  --lang en|zh  HTML language (default en). --help or -h prints this guide.',
  '',
  'JSON goes to stdout. Optional report files must be new, in existing folders.',
  'Reports omit paths, filenames and barcode values. Inputs must be regular files.',
  'Limits are 50 PDFs, 64 MiB and 500 pages per PDF, 256 MiB and 2,000 pages total.',
  'Allow 500 reads per page, 2,000 per PDF, 10,000 per batch, 2 MiB per list.',
  'Timeout is 5 minutes per PDF and 15 minutes per batch. Use trusted files.',
  'Counts use the full visible page, which may include codes outside the trim.',
  'Exit 0 passed, 3 review, 2 input, runtime or incomplete scan. Check complete',
  'before using any counts. Decoding does not certify physical print quality.',
  '',
  '  qrkiln-tally --format QRCode --list batch.csv --dir labels --csv review.csv',
  '  qrkiln-tally --format Code128 --unique --fine first.pdf second.pdf',
].join('\n')

class Problem extends Error {}
const usage = () => new Problem('Invalid arguments. Run qrkiln-tally --help.')
const id = (n: number) => 'F' + String(n).padStart(2, '0')
const option = { type: 'string' } as const
const flag = { type: 'boolean' } as const

// Never relay parser or filesystem diagnostics. They can contain user data.
function options(args: string[]) {
  try {
    const { values, tokens, positionals } = parseArgs({
      args, options: {
        format: option, list: option, unique: flag, fine: flag, lang: option,
        csv: option, html: option, json: option, dir: option,
      },
      strict: true, tokens: true, allowPositionals: true,
    })
    const seen = new Set<string>()
    for (const token of tokens) {
      if (token.kind !== 'option') continue
      if (seen.has(token.name) || token.value === '') throw usage()
      seen.add(token.name)
    }
    const format = TALLY_FORMATS.find(s => s === values.format)
    const lang = values.lang ?? 'en'
    if (!format || (lang !== 'zh' && lang !== 'en') ||
        Boolean(values.list) === Boolean(values.unique) ||
        Boolean(values.dir) === Boolean(positionals.length)) throw usage()
    const quality: TallyQuality = values.fine ? 'fine' : 'normal'
    return { ...values, format, quality, lang, positionals } as const
  } catch { throw usage() }
}

function local(name: string) {
  // Avoid UNC/device paths and NTFS streams, including device names with suffixes.
  if (!name || /^[/\\]{2}/.test(name)) throw usage()
  const path = resolve(name)
  if (process.platform === 'win32' && (!/^[a-z]:\\/i.test(path) || path.slice(2).includes(':') ||
      path.split('\\').some(p => /[. ]$|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(p)))) throw usage()
  // lstat on the leaf alone would still follow a junction or symlink on the
  // way to that file. Check parents in order before looking at their children.
  let parent = parse(path).root
  for (const component of path.slice(parent.length).split(sep).slice(0, -1)) {
    parent = join(parent, component)
    if (!lstatSync(parent).isDirectory()) throw new Problem('Use regular folders without symbolic links.')
  }
  return path
}

function directory(name: string) {
  const folder = local(name)
  if (!lstatSync(folder).isDirectory()) throw new Problem('Expected a regular local folder.')
  const names: string[] = []
  const dir = opendirSync(folder)
  try {
    for (let entry; (entry = dir.readSync());) {
      if (extname(entry.name).toLowerCase() !== '.pdf') continue
      if (names.length >= limits.files) throw new Problem('Too many PDF files.')
      names.push(entry.name)
    }
  } finally { dir.closeSync() }
  return names.sort().map(n => join(folder, n))
}

type Input = { path: string; info: BigIntStats }
const inspect = (path: string) => lstatSync(path, { bigint: true, throwIfNoEntry: false })
const same = (a: BigIntStats, b: BigIntStats) => a.dev === b.dev && a.ino === b.ino
function source(name: string, limit: number, label: string): Input {
  const path = local(name)
  const info = inspect(path)
  if (!info?.isFile() || info.size < 1n || info.size > limit) {
    throw new Problem(label + ': require a nonempty regular file within the size limit.')
  }
  return { path, info }
}

function inputs(paths: string[]) {
  if (!paths.length || paths.length > limits.files) throw new Problem('Supply 1 to 50 PDF files.')
  const files: Input[] = []
  let total = 0
  for (const name of paths) {
    const label = id(files.length + 1)
    if (extname(name).toLowerCase() !== '.pdf') throw new Problem(label + ': expected .pdf.')
    const file = source(name, MAX_PDF, label)
    if (files.some(f => same(f.info, file.info))) throw new Problem(label + ': duplicate input file.')
    total += Number(file.info.size)
    if (total > limits.bytes) throw new Problem('Batch exceeds 256 MiB.')
    files.push(file)
  }
  return files
}

// Match the open descriptor to the checked file, and never read beyond its
// preflighted length. The optional prefix is private input for the renderer.
function read({ path, info }: Input, prefix?: Buffer) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))
  try {
    function unchanged() {
      const current = fstatSync(fd, { bigint: true })
      if (!current.isFile() || !same(current, info) || current.size !== info.size || current.mtimeNs !== info.mtimeNs) {
        throw new Problem('Input changed during the run.')
      }
    }
    unchanged()
    let offset = prefix?.length ?? 0
    const bytes = Buffer.alloc(offset + Number(info.size))
    prefix?.copy(bytes)
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null)
      if (!count) throw new Problem('Unexpected end of input.')
      offset += count
    }
    unchanged()
    return bytes
  } finally { closeSync(fd) }
}

type Kind = 'csv' | 'html' | 'json'
function targets(values: ReturnType<typeof options>) {
  const plans = new Map<Kind, string>()
  for (const kind of ['csv', 'html', 'json'] as const) {
    if (!values[kind]) continue
    const path = local(values[kind])
    if (extname(path).toLowerCase() !== '.' + kind || inspect(path) || !inspect(dirname(path))?.isDirectory()) {
      throw new Problem('Invalid or existing --' + kind + ' target. Choose a new file in an existing folder.')
    }
    plans.set(kind, path)
  }
  return plans
}

function save(outputs: { path: string; data: string }[]) {
  const created: { path: string; fd: number; stat: BigIntStats }[] = []
  let done = false
  try {
    for (const { path } of outputs) {
      const fd = openSync(path, 'wx', 0o600)
      created.push({ path, fd, stat: fstatSync(fd, { bigint: true }) })
    }
    outputs.forEach(({ data }, i) => writeFileSync(created[i].fd, data))
    done = true
  } finally {
    for (const { fd, path, stat } of created) {
      closeSync(fd)
      if (!done) {
        const current = inspect(path)
        if (current && same(stat, current)) unlinkSync(path)
      }
    }
  }
}

const sourceRun = import.meta.url.endsWith('.ts')
const child = fileURLToPath(new URL(sourceRun ? './tallyChild.ts' : './tallyChild.mjs', import.meta.url))
const allowedErrors = new Set([
  'pdfSize', 'unsupported', 'badPdf', 'locked', 'tooManyPages', 'geometry', 'render', 'decoder',
  'tooManyCodes', 'timeout', 'aborted', 'memory', 'scan',
])
const failure = (error: string): TallyFile => ({ scan: null, error })
function fields(value: unknown, keys: string[]): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k))
}

function decode(stdout: Buffer, status: number | null, format: TallyFormat, quality: TallyQuality): TallyFile {
  const invalid = failure('protocol')
  if ((status !== 0 && status !== 2) || !stdout?.length || stdout.length > 1024 * 1024) return invalid
  try {
    const message = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(stdout))
    if (!fields(message, ['protocol', 'format', 'quality', status ? 'error' : 'scan']) ||
        message.protocol !== 1 || message.format !== format || message.quality !== quality ||
        !stdout.equals(Buffer.from(JSON.stringify(message)))) return invalid
    if (status === 2) return allowedErrors.has(message.error) ? failure(message.error) : invalid
    const scan: TallyScan = message.scan
    if (!fields(scan, ['pages', 'sizes', 'limited', 'hits']) ||
        !Array.isArray(scan.sizes) || !scan.sizes.every(s => fields(s, ['width', 'height'])) ||
        !Array.isArray(scan.hits) || scan.hits.length > limits.perFile) return invalid
    let page = 0
    for (const hit of scan.hits) {
      if (!fields(hit, ['text', 'box', 'page']) || !fields(hit.box, ['left', 'top', 'width', 'height']) ||
          typeof hit.text !== 'string' || (hit.text !== '' && !/^[a-f0-9]{64}$/.test(hit.text)) ||
          hit.page < page) return invalid
      page = hit.page
    }
    // Reuse the same numeric, geometry and per-page validation as the browser.
    tally([{ scan }], null)
    return { scan }
  } catch { return invalid }
}

function scanFile(file: Input, key: Buffer, format: TallyFormat, quality: TallyQuality, deadline: number): TallyFile {
  let input: Buffer
  try { input = read(file, key) } catch { return failure('file') }
  try {
    const timeout = Math.min(300_000, Math.floor(deadline - performance.now()))
    if (timeout < 1) return failure('timeout')
    const result = spawnSync(process.execPath, [
      '--max-old-space-size=512', '--no-warnings', ...(sourceRun ? ['--import', 'tsx'] : []),
      child, format, quality, String(file.info.size),
    ], {
      input, cwd: dirname(child), timeout, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
      shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
      // Do not propagate NODE_OPTIONS, diagnostics or application credentials.
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR,
        TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR,
        NODE_DISABLE_COMPILE_CACHE: '1', TSX_DISABLE_CACHE: '1', DISABLE_SYSTEM_FONTS_LOAD: '1',
      },
    })
    if (result.error || result.signal) {
      return failure((result.error as NodeJS.ErrnoException)?.code === 'ETIMEDOUT' ? 'timeout' : 'worker')
    }
    return decode(result.stdout, result.status, format, quality)
  } catch { return failure('worker') }
  finally { input.fill(0, 0, key.length) }
}

function main(args: string[]) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    process.stdout.write(help + '\n')
    return
  }
  const opts = options(args)
  const { format, quality } = opts
  const plans = targets(opts)
  const files = inputs(opts.dir ? directory(opts.dir) : opts.positionals)
  const key = randomBytes(32)
  const expected = opts.list ? parseTallyList(decodeTallyList(read(source(opts.list, limits.manifestBytes, 'List')))) : null
  for (const row of expected ?? []) row.code = createHmac('sha256', key).update(row.code).digest('hex')

  const deadline = performance.now() + 900_000
  let pages = 0, reads = 0, stopped = false
  const scanned = files.map(file => {
    if (stopped) return failure('notRun')
    if (pages === limits.pages) {
      stopped = true
      return failure('pages')
    }
    const item = scanFile(file, key, format, quality, deadline)
    if (item.scan) {
      pages += item.scan.pages
      reads += item.scan.hits.length
      if (pages > limits.pages || reads > limits.reads) {
        stopped = true
        return failure(pages > limits.pages ? 'pages' : 'reads')
      }
    }
    if (performance.now() >= deadline) stopped = true
    return item
  })
  key.fill(0)
  const result = tally(scanned, expected)
  const status = !result.complete ? 'incomplete' : result.ok ? 'pass' : 'review'
  const summaries = result.files.map((f, i) => ({ ...f, id: id(f.file), error: scanned[i].error ?? null }))
  const json = JSON.stringify({ format, quality, status, ...result, files: summaries }) + '\n'
  save(Array.from(plans, ([kind, path]) => ({
    path, data: kind === 'json' ? json : kind === 'csv' ? tallyCsv(result, format, quality)
      : tallySheet(result, format, quality, opts.lang),
  })))
  for (const file of summaries) {
    if (file.failed) process.stderr.write('qrkiln-tally: ' + file.id + ': ' + file.error + '\n')
  }
  process.exitCode = result.ok ? 0 : result.complete ? 3 : 2
  process.stdout.write(json)
}

process.stdout.on('error', () => { process.exitCode = 2 })
process.stderr.on('error', () => { process.exitCode = 2 })
try {
  main(process.argv.slice(2))
} catch (error) {
  const message = error instanceof Problem ? error.message : error instanceof TallyFailure ?
    error.code + (error.row ? ' at data row ' + error.row : '') +
    (error.previous ? ' (first at row ' + error.previous + ')' : '') : 'Cannot access input or create reports.'
  process.exitCode = 2
  process.stderr.write('qrkiln-tally: ' + message + '\n')
}
