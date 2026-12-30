import { constants } from 'node:fs'
import { lstat, open, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { parseArgs } from 'node:util'
import { BatchError } from '../src/batch'
import { planPress } from '../src/pressArt'
import { pressBundle, PressReadError } from '../src/pressBundle'
import { MIN_PITCH, PRESS_DEFAULTS, PRESS_LIMIT, PressInputError, pressItems, readPressFile } from '../src/pressInput'
import type { PressLang, PressOptions } from '../src/pressTypes'

const help = [
  'QRKiln Press  |  Prepare numbered QR artwork for print',
  '',
  '  qrkiln press BOOK.csv --check',
  '  qrkiln press BOOK.csv --out codes.zip [options]',
  '',
  'Supply one local UTF-8 CSV or TSV, or - for piped input. Maximum 256 KiB.',
  'Use 1 to 100 rows with a public HTTP(S) URL and an optional label.',
  'The ZIP includes the original URLs and labels in index.csv. No link is visited.',
  '',
  '  --check            Scan SVG and PNG, build the proof and ZIP in memory only',
  '  --out FILE.zip     Create a new ZIP in an existing folder, never overwrite',
  '  --width MM         Total side including white margins, 12 to 60 in 0.1 mm steps (26)',
  '  --dpi DPI          Minimum PNG density, 300 or 600 (600)',
  '  --ecc LEVEL        Error correction M, Q or H (Q)',
  '  --prefix NAME      1 to 16 ASCII letters, digits, _ or -. Start with a letter (chapter)',
  '  --start N          First number, 1 to 9999. Last number must fit too (1)',
  '  --lang LANG        Instructions and proof headings, en or zh (en)',
  '  --paper PAPER      Proof sheet size, a4 or letter (a4)',
  '  --keep-repeats     Keep intentional duplicate URLs as separate rows',
  '  --allow-small      Accept modules below ' + MIN_PITCH + ' mm after review',
  '  --help, -h         Print this guide',
  '',
  'A failed scan always blocks the ZIP. Print at 100% and check a physical copy.',
  'Exit codes 0 success, 1 file or export error, 2 invalid input, 3 review needed.',
].join('\n')

class Problem extends Error {
  constructor(message: string, readonly status = 2) { super(message) }
}

const value = { type: 'string' } as const
const flag = { type: 'boolean' } as const
function parse(args: string[]) {
  try {
    return parseArgs({ args, strict: true, allowPositionals: true, tokens: true, options: {
      out: value, check: flag, width: value, dpi: value, ecc: value, prefix: value,
      start: value, lang: value, paper: value, 'keep-repeats': flag, 'allow-small': flag,
    } })
  } catch {
    // parseArgs errors can contain values from the command line.
    throw new Problem('Unknown option or missing value. Run qrkiln press --help.')
  }
}

function choice<T extends string>(name: string, raw: string, allowed: readonly T[]): T {
  const result = allowed.find(v => v.toLowerCase() === raw.toLowerCase())
  if (!result) throw new Problem('Choose --' + name + ' from ' + allowed.join(', ') + '.')
  return result
}

function local(path: string) {
  // Keep absolute Windows drive paths, but reject devices, UNC names, alternate
  // streams and components that Windows would normalize to a different name.
  const rest = process.platform === 'win32' ? path.replace(/^[a-z]:(?=[\\/])/i, '') : path
  const reserved = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i
  if (!rest || /^[\\/]{2}/.test(rest) || /[\0-\x1f:*?"<>|]/.test(rest) || /[\\/]$/.test(rest) ||
      rest.split(/[\\/]/).some(p => p !== '.' && p !== '..' && (reserved.test(p) || /[. ]$/.test(p)))) {
    throw new Problem('Use a local file path. Device and network names are not supported.')
  }
  return path
}

function settings(args: string[]) {
  const { tokens, values: v, positionals } = parse(args)
  const keys = tokens.filter(t => t.kind === 'option').map(t => t.name)
  if (new Set(keys).size !== keys.length) throw new Problem('Supply each option only once.')
  if (positionals.length !== 1) throw new Problem('Supply one CSV or TSV file or - for piped input.')
  const source = local(positionals[0])
  if (!!v.check === (v.out !== undefined)) throw new Problem('Use exactly one of --check or --out FILE.zip.')
  if (v.out !== undefined && extname(local(v.out)).toLowerCase() !== '.zip') {
    throw new Problem('Use a new .zip file for --out.')
  }
  const width = v.width ?? String(PRESS_DEFAULTS.mm)
  if (!/^\d{2}(?:\.\d)?$/.test(width) || Number(width) < 12 || Number(width) > 60) {
    throw new Problem('Use --width from 12 to 60 mm in 0.1 mm steps.')
  }
  const start = v.start ?? String(PRESS_DEFAULTS.start)
  if (!/^[1-9]\d{0,3}$/.test(start)) throw new PressInputError('start')
  const prefix = v.prefix ?? PRESS_DEFAULTS.prefix
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,15}$/.test(prefix)) throw new PressInputError('prefix')
  const dpi = choice('dpi', v.dpi ?? String(PRESS_DEFAULTS.dpi), ['300', '600'])
  const opts: PressOptions = {
    prefix, start: Number(start), mm: Number(width), dpi: dpi === '300' ? 300 : 600,
    paper: choice('paper', v.paper ?? PRESS_DEFAULTS.paper, ['a4', 'letter']),
    level: choice('ecc', v.ecc ?? PRESS_DEFAULTS.level, ['M', 'Q', 'H']),
  }
  const lang: PressLang = choice('lang', v.lang ?? 'en', ['en', 'zh'])
  return { source, out: v.out, opts, lang, repeats: v['keep-repeats'], small: v['allow-small'] }
}

async function input(source: string) {
  const data = Buffer.alloc(PRESS_LIMIT + 1)
  let size = 0
  try {
    if (source === '-') {
      if (process.stdin.isTTY) throw new Problem('Pipe a UTF-8 CSV or TSV to stdin.')
      for await (const chunk of process.stdin) {
        if (size + chunk.length > PRESS_LIMIT) throw new PressInputError('size')
        data.set(chunk, size)
        size += chunk.length
      }
    } else {
      const before = await lstat(source)
      if (!before.isFile()) throw new Problem('Expected a regular input file.')
      if (before.size > PRESS_LIMIT) throw new PressInputError('size')
      const file = await open(source, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))
      try {
        const info = await file.stat()
        if (!info.isFile() || info.ino !== before.ino || info.dev !== before.dev) {
          throw new Problem('Input is no longer the same regular file.', 1)
        }
        while (size < data.length) {
          const { bytesRead } = await file.read(data, size, data.length - size, null)
          if (!bytesRead) break
          size += bytesRead
        }
        if (size > PRESS_LIMIT) throw new PressInputError('size')
        if (size !== info.size || info.size !== before.size) throw new Problem('Input changed while reading.', 1)
      } finally { await file.close() }
    }
  } catch (error) {
    if (error instanceof Problem || error instanceof PressInputError) throw error
    throw new Problem('Cannot read the input. Check the file and permissions.', 1)
  }
  return readPressFile(data.subarray(0, size))
}

const occupied = () => new Problem('Output already exists. Choose a new file.', 1)
async function ensureNew(out: string) {
  try { await lstat(out) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw new Problem('Cannot inspect the destination.', 1)
  }
  throw occupied()
}

async function run(args: string[]) {
  if (!args.length || (args.length === 1 && ['--help', '-h'].includes(args[0]))) {
    console.log(help)
    return 0
  }
  const { source, out, opts, lang, repeats, small } = settings(args)
  if (out !== undefined) await ensureNew(out)
  const items = pressItems(await input(source), opts)
  const plan = planPress(items, opts)
  const { grid } = plan
  const repeated = items.filter(i => i.firstRow).map(({ row, firstRow }) => ({ row, firstRow }))
  const smallModules = grid.pitch < MIN_PITCH
  const suggestedWidthMm = smallModules ? Math.ceil(grid.total * MIN_PITCH * 10 - 1e-9) / 10 : undefined
  const required: string[] = []
  if (repeated.length && !repeats) required.push('--keep-repeats')
  if (smallModules && !small) required.push('--allow-small')

  // Keep native imports out of help and argument validation. The canvas
  // adapter also enables outlined Chinese proof headings on supported hosts.
  let reader: typeof import('./press-reader')
  try {
    await import('./canvas')
    reader = await import('./press-reader')
  } catch { throw new Problem('Cannot load the print renderer. Check Node and native dependencies.', 1) }

  let matched = 0
  let failed: { row: number, format: string } | null = null
  let archive: Uint8Array | undefined
  try {
    archive = await pressBundle(plan, opts.paper, lang, reader.readPrintFile, n => { matched = n })
  } catch (error) {
    if (!(error instanceof PressReadError)) throw error
    failed = { row: error.row, format: error.format }
  }
  const blocked = failed !== null || required.length > 0
  let written = false
  if (!blocked && out !== undefined && archive) {
    try {
      // A concurrent creator can still win after ensureNew. Never truncate.
      await writeFile(out, archive, { flag: 'wx', mode: 0o600 })
      written = true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw occupied()
      throw new Problem('Cannot write the ZIP. Check the folder, permissions and free space.', 1)
    }
  }
  console.log(JSON.stringify({
    rows: items.length, verified: Math.floor(matched / 2), matched, failed, repeated, smallModules, suggestedWidthMm, required,
    version: grid.version, mm: grid.mm, moduleMm: +grid.pitch.toFixed(6), pixels: grid.pixels,
    effectiveDpi: +grid.effectiveDpi.toFixed(2), linkCheck: 'NOT_VISITED', written,
  }))
  return blocked ? 3 : 0
}

function diagnose(error: unknown) {
  if (error instanceof Problem) return error
  if (error instanceof PressInputError) {
    const reasons = {
      encoding: 'Expected UTF-8 text without NUL bytes.',
      size: 'Input exceeds 256 KiB. Split the table.',
      prefix: 'Use a 1 to 16 character prefix starting with an ASCII letter. Only letters, digits, _ and - are allowed.',
      start: 'Use --start from 1 to 9999. The final number must also fit.',
      url: 'Use an HTTP or HTTPS URL without credentials, spaces or invalid escapes.',
      long: 'The URL exceeds 512 UTF-8 bytes.',
      caption: 'Use up to 96 label characters without control codes.',
      formula: 'Remove spreadsheet formula prefixes from labels.',
      settings: 'Invalid print settings. Run qrkiln press --help.',
    }
    return new Problem((error.row ? 'Data row ' + error.row + '. ' : '') + reasons[error.code])
  }
  if (error instanceof BatchError) {
    const reason = error.code === 'tooMany' ? 'Use at most 100 data rows.' :
      error.code === 'empty' ? 'The table has no data rows.' :
      'Invalid CSV or TSV. Check quoting, columns, header and required URLs.'
    return new Problem((error.row ? 'Input line ' + error.row + '. ' : '') + reason)
  }
  return new Problem('Could not build the print package. Check the renderer and try a smaller batch.', 1)
}

/** CLI subcommand. The dispatcher owns process.exitCode. Never echo paths,
 * native exception messages, URLs, labels or filename prefixes. */
export async function pressCommand(args: string[]): Promise<number> {
  try { return await run(args) }
  catch (error) {
    const problem = diagnose(error)
    console.error(problem.message)
    return problem.status
  }
}
