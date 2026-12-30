import { createReadStream } from 'node:fs'
import { lstat, stat, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { parseArgs } from 'node:util'
import { BatchError, parseList } from '../src/batch'
import { readBack } from '../src/check'
import { lettering } from '../src/lettering'
import { buildFile, formats } from '../src/output'
import { defaults, diagnose, makePlan, PlanError } from '../src/plan'
import { onBed } from '../src/plates'
import { assess, expectedSheets, offsetSheet } from '../src/sliceReport'
import { inspectSlice } from '../src/sliceScan'
import type { Plan, Settings } from '../src/types'

const help = `QRKiln  |  Turn a local CSV or TSV into QR tags

  node --import tsx tools/cli.ts FILE --check
  node --import tsx tools/cli.ts FILE --out PATH [options]

Use - for piped stdin. Supply 1 to 100 UTF-8 rows, up to 1 MiB total.
Use a payload column and an optional label column. A header is optional.
Pass data through files or stdin only. Never put passwords in arguments.

  --check            Scan the rendered tags without writing anything
  --gcode FILE       With --check, read a PrusaSlicer text plate (max 64 MiB)
  --plate-index N    One-based plate from the same input and settings (default 1)
  --centered         Treat the entire G-code plate as centered on the bed
  --out PATH         Create a new file in an existing folder, never overwrite
  --strict           Also fail for small modules, small labels or low contrast
  --format TYPE      3mf (default), stl, svg, cut, png or pdf
  --prusa            PrusaSlicer 3MF with one object and two parts per tag
  --shape TYPE       keytag (default), tile, arch or disc
  --width MM         Width from 32 to 160 (default 48)
  --base MM          Base thickness from 1 to 8 (default 2.4)
  --relief MM        Relief height from 0.2 to 2 (default 0.6)
  --nozzle MM        Nozzle width from 0.2 to 1 (default 0.4)
  --ecc LEVEL        QR correction L, M (default), Q or H
  --background RGB   Base color as six hex digits (default FFCF36)
  --ink RGB          Raised color as six hex digits (default 22231F)
  --plate MM         Square 3mf or cut bed from 40 to 2000 (default 220)
  --paper NAME       PDF paper, a4 (default) or letter
  --help, -h         Print this guide

Use .pdf for any PDF, .zip for other batches and the format extension for
one tag (.svg for cut). Scan failures block export. The JSON summary uses
one-based tag numbers only. Exit codes 0 success, 1 I/O or export failure,
2 invalid arguments or input, 3 failed checks or slice needs review.

  node --import tsx tools/cli.ts public/tables.csv --out plates.zip
  node --import tsx tools/cli.ts public/tables.csv --format pdf --out proof.pdf
  node --import tsx tools/cli.ts public/tables.csv --width 47 --check --gcode plate.gcode`

class Problem extends Error {
  constructor(message: string, readonly status = 2) { super(message) }
}

const option = { type: 'string' } as const
const flag = { type: 'boolean' } as const
function options(args: string[]) {
  try {
    return parseArgs({ args, strict: true, allowPositionals: true, tokens: true, options: {
      check: flag, gcode: option, 'plate-index': option, centered: flag, strict: flag, prusa: flag, out: option, format: option, shape: option,
      width: option, base: option, relief: option, nozzle: option, ecc: option,
      background: option, ink: option, plate: option, paper: option,
    } })
  } catch {
    // The parser's own message can contain the raw command line.
    throw new Problem('Unknown option or missing value. Run with --help.')
  }
}

function choice<T extends string>(key: string, value: string, choices: readonly T[]): T {
  const result = choices.find(c => c.toLowerCase() === value.toLowerCase())
  if (!result) throw new Problem('Choose --' + key + ' from ' + choices.join(', ') + '.')
  return result
}

function mm(key: string, value: string | undefined, fallback: number, min: number, max: number) {
  if (value === undefined) return fallback
  const n = Number(value)
  if (!/^(?:\d+|\d*\.\d+)$/.test(value) || !(n >= min && n <= max)) {
    throw new Problem('--' + key + ' must be between ' + min + ' and ' + max + ' mm.')
  }
  return n
}

function color(value: string | undefined, fallback: string) {
  if (value === undefined) return fallback
  if (!/^#?[0-9A-Fa-f]{6}$/.test(value)) throw new Problem('Use six hex digits for each color.')
  return '#' + value.slice(-6).toLowerCase()
}

function localPath(path: string) {
  // Reject device names, UNC paths, alternate data streams and ambiguous
  // drive-relative names. Preserve absolute drive paths and Unicode names.
  const rest = process.platform === 'win32' ? path.replace(/^[A-Za-z]:(?=[\\/])/, '') : path
  const reserved = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i
  if (!rest || /^[\\/]{2}/.test(rest) || /[\0-\x1f:*?"<>|]/.test(rest) || /[\\/]$/.test(rest) ||
      rest.split(/[\\/]/).some(p => p !== '.' && p !== '..' && (reserved.test(p) || /[. ]$/.test(p)))) {
    throw new Problem('Use a local file path. Device and network names are not supported.')
  }
  return path
}

async function readLocalText(source: string, gcode = false) {
  if (source === '-' && process.stdin.isTTY) throw new Problem('Pass a table path or pipe a UTF-8 table to stdin.')
  if (gcode && source === '-') throw new Problem('Use a local file for --gcode.')
  const limit = (gcode ? 64 : 1) * 1024 * 1024
  const chunks: Buffer[] = []
  let bytes = 0
  try {
    if (source !== '-' && !(await stat(localPath(source))).isFile()) throw new Problem('Expected a regular file.')
    const stream = source === '-' ? process.stdin : createReadStream(source)
    for await (const chunk of stream) {
      bytes += chunk.length
      if (bytes > limit) throw new Problem(gcode ? 'The slice exceeds 64 MiB. Use a smaller plate.' :
        'The input exceeds 1 MiB. Split the list.')
      chunks.push(chunk)
    }
  } catch (error) {
    if (error instanceof Problem) throw error
    throw new Problem('Cannot read the input. Check the file and permissions.', 1)
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
    if (text.includes('\0')) throw new Error()
    return text
  } catch {
    throw new Problem('Expected UTF-8 text without NUL bytes.')
  }
}

async function run(args: string[]) {
  if (!args.length || (args.length === 1 && ['--help', '-h'].includes(args[0]))) {
    console.log(help)
    return
  }
  const { values: v, tokens, positionals } = options(args)
  const keys = tokens.filter(t => t.kind === 'option').map(t => t.name)
  if (new Set(keys).size !== keys.length) throw new Problem('Supply each option only once.')
  if (positionals.length > 1) throw new Problem('Pass a single CSV or TSV file or - for stdin.')
  if (Boolean(v.check) === (v.out !== undefined)) throw new Problem('Use exactly one of --check or --out PATH.')
  const format = choice('format', v.format ?? '3mf', formats)
  if (v.gcode !== undefined && (!v.check || format !== '3mf')) {
    throw new Problem('Use --gcode with --check and 3mf design settings only.')
  }
  if (v.gcode === undefined && (v.centered || v['plate-index'] !== undefined)) {
    throw new Problem('--plate-index and --centered require --gcode.')
  }
  const indexText = v['plate-index'] ?? '1'
  if (!/^[1-9]\d{0,2}$/.test(indexText)) throw new Problem('Use a one-based --plate-index.')
  if (v.prusa && format !== '3mf') throw new Problem('--prusa applies to 3mf only.')
  const paper = choice('paper', v.paper ?? 'a4', ['a4', 'letter'] as const)
  const plate = mm('plate', v.plate, 220, 40, 2000)
  if (v.paper !== undefined && format !== 'pdf') throw new Problem('--paper applies to PDF only.')
  if (v.plate !== undefined && !['3mf', 'cut'].includes(format)) throw new Problem('--plate applies to 3mf or cut only.')
  const settings: Settings = {
    shape: choice('shape', v.shape ?? defaults.shape, ['keytag', 'tile', 'arch', 'disc'] as const),
    width: mm('width', v.width, defaults.width, 32, 160),
    base: mm('base', v.base, defaults.base, 1, 8),
    relief: mm('relief', v.relief, defaults.relief, 0.2, 2),
    nozzle: mm('nozzle', v.nozzle, defaults.nozzle, 0.2, 1),
    ecc: choice('ecc', v.ecc ?? defaults.ecc, ['L', 'M', 'Q', 'H'] as const),
    paper: color(v.background, defaults.paper), ink: color(v.ink, defaults.ink),
  }
  const jobs = parseList(await readLocalText(positionals[0] ?? '-'))
  const suffix = format === 'pdf' ? '.pdf' : jobs.length > 1 ? '.zip' : format === 'cut' ? '.svg' : '.' + format
  if (v.out !== undefined) {
    if (extname(localPath(v.out)).toLowerCase() !== suffix) {
      throw new Problem('For this format and tag count --out must end in ' + suffix)
    }
    // Reject existing files and dangling links before expensive batch work.
    // The final exclusive write also covers a concurrent creator.
    const occupied = await lstat(v.out).then(() => true, (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw new Problem('Cannot inspect the destination.', 1)
      return false
    })
    if (occupied) throw new Problem('Output already exists. Choose a new file.', 1)
  }

  try { await import('./canvas') }
  catch { throw new Problem('Cannot start the canvas renderer. Check Node and npm ci installation.', 1) }
  const plans: Plan[] = []
  const failed: number[] = [], smallModules: number[] = [], smallLabels: number[] = [], lowContrast: number[] = []
  for (const [index, job] of jobs.entries()) {
    const number = index + 1
    try {
      const plan = makePlan(job, settings, lettering)
      const risk = diagnose(plan)
      if (risk.small) smallModules.push(number)
      if (risk.smallText) smallLabels.push(number)
      if (risk.lowContrast) lowContrast.push(number)
      if (!readBack(plan, job.payload)) failed.push(number)
      plans.push(plan)
    } catch (error) {
      if (!(error instanceof PlanError)) throw error
      const reason = error.code === 'long' ? 'Payload exceeds 512 UTF-8 bytes.' :
        error.code === 'label' ? 'Use up to 32 label characters without controls.' :
        error.code === 'font' ? 'Cannot outline the label. Check installed fonts.' : 'Invalid tag data.'
      throw new Problem('Tag ' + number + '. ' + reason)
    }
  }
  if (v.plate !== undefined) onBed(plans, plate)
  let slice
  if (v.gcode !== undefined) {
    const sheets = expectedSheets(jobs, settings, plate)
    const index = Number(indexText) - 1
    if (index >= sheets.length) throw new Problem('The plate number exceeds the ' + sheets.length + ' available.')
    const targets = offsetSheet(sheets[index], plate, !!v.centered)
    const gcode = await readLocalText(v.gcode, true)
    try {
      const result = await inspectSlice(gcode, targets, settings)
      const { review, matched, checkTools, heightRisk, z, expected } = assess(result, settings)
      slice = {
        plate: index + 1, plates: sheets.length, centered: !!v.centered, review, matched,
        checkTools, heightRisk, expectedTop: expected, reliefTop: z || null, layers: result.layers,
        baseTools: result.baseTools, reliefTools: result.tools, estimatedWidth: result.estimatedWidth,
        above: result.above.map(i => i + 1), highestExtra: result.highestExtra || null,
        noBase: result.noBase.map(i => i + 1),
        rows: result.rows.map(({ index, match, top, stack, tools }) =>
          ({ row: index + 1, match, top, stack, tools })),
      }
    } catch (error) {
      if (!(error instanceof RangeError)) throw new Problem('Could not render G-code paths.', 1)
      throw new Problem(error.message === 'limit' ? 'The slice exceeds the inspection limits.' :
        error.message === 'empty' ? 'No model extrusions in the slice.' :
        'Invalid or unsupported G-code. Export PrusaSlicer text in millimetres without arcs.')
    }
  }
  const blocked = slice?.review || failed.length > 0 || (v.strict && smallModules.length + smallLabels.length + lowContrast.length > 0)
  let written = false
  if (!blocked && v.out !== undefined) {
    const file = await buildFile(plans, { format, paper, plate, slicer: v.prusa ? 'prusa' : 'core' })
    if (extname(file.name) !== suffix) throw new Problem('Unexpected export format.', 1)
    try {
      // Exclusive creation also protects an existing file reached through a
      // path alias. Never follow a final symlink or truncate the CSV.
      await writeFile(v.out, file.data, { flag: 'wx', mode: 0o600 })
      written = true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Problem('Output already exists. Choose a new file.', 1)
      throw new Problem('Cannot write output. Check the directory, permissions and free space.', 1)
    }
  }
  console.log(JSON.stringify({ tags: jobs.length, verified: jobs.length - failed.length,
    failed, smallModules, smallLabels, lowContrast, written, slice }))
  if (blocked) process.exitCode = 3
}

run(process.argv.slice(2)).catch(error => {
  if (error instanceof BatchError) {
    const location = error.code === 'tooLarge' ? 'Tag ' : 'Input line '
    const reason = error.code === 'tooMany' ? 'Split the table into at most 100 tags per run.' :
      error.code === 'empty' ? 'The table has no data rows.' :
      error.code === 'tooLarge' ? 'The tag does not fit. Increase the plate size or reduce the width.' :
      'Invalid CSV or TSV. Check quoting, column count, header and required payloads.'
    error = new Problem((error.row ? location + error.row + '. ' : '') + reason)
  }
  // Do not pass file paths, customer data or native exception text to logs.
  const problem = error instanceof Problem ? error : new Problem('Export failed. Check fonts or try a smaller batch.', 1)
  console.error(problem.message)
  process.exitCode = problem.status
})
