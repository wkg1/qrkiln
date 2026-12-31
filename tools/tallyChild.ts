/** Private, single-PDF renderer for tallyCli. No user paths in the protocol.
 * stdin = 32 random bytes shared by this batch, then exactly one PDF.
 * stdout = one JSON object, with per-batch digests in place of valid codes. */
import { createHmac } from 'node:crypto'
import { MAX_PDF, ProofFailure } from '../src/proofCore'
import { validTallyCode } from '../src/tallyCore'
import { TALLY_FORMATS, type TallyFormat } from '../src/tallyTypes'

const [format, quality, length] = process.argv.slice(2)
const bytes = Number(length)
const reply = process.stdout.write.bind(process.stdout)
// Keep decoder diagnostics off the protocol stream, including import-time logs.
process.stdout.write = () => true
process.stderr.write = () => true
process.stdout.on('error', () => { process.exitCode = 2 })

async function readInput() {
  const buffer = Buffer.alloc(32 + bytes)
  let offset = 0
  for await (const part of process.stdin) {
    if (offset + part.length > buffer.length) throw new ProofFailure('pdfSize')
    buffer.set(part, offset)
    offset += part.length
  }
  if (offset !== buffer.length) throw new ProofFailure('pdfSize')
  return buffer
}

async function run() {
  if (process.argv.length !== 5 || !TALLY_FORMATS.includes(format as TallyFormat) ||
      (quality !== 'normal' && quality !== 'fine') || !/^[1-9]\d{0,7}$/.test(length) || bytes > MAX_PDF) {
    process.exitCode = 2
    return
  }
  const header = { protocol: 1, format, quality }
  let outOfMemory = false
  function checkMemory() {
    // Native canvas allocations are outside the V8 old-space limit.
    if (process.memoryUsage.rss() > 1024 ** 3) {
      outOfMemory = true
      throw new ProofFailure('aborted')
    }
  }
  try {
    const input = await readInput()
    const key = input.subarray(0, 32)
    const { scanTallyPdf } = await import('./tallyNode')
    const scan = await scanTallyPdf(input.subarray(32), format as TallyFormat, quality, checkMemory)
    checkMemory()
    for (const hit of scan.hits) {
      hit.text = validTallyCode(hit.text) ? createHmac('sha256', key).update(hit.text).digest('hex') : ''
    }
    key.fill(0)
    reply(JSON.stringify({ ...header, scan }))
  } catch (error) {
    process.exitCode = 2
    const reason = outOfMemory ? 'memory' : error instanceof ProofFailure ? error.code : 'scan'
    reply(JSON.stringify({ ...header, error: reason }))
  }
}

await run()
