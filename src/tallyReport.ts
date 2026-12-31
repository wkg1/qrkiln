import { checkedTally } from './tallyCore'
import { TallyFailure } from './tallyTypes'
import type {
  TallyFileSummary, TallyFormat, TallyGroup, TallyLocation, TallyQuality, TallyResult, TallyStatus,
} from './tallyTypes'

const formats: Record<TallyFormat, string> = {
  Code128: 'Code 128', QRCode: 'QR Code', DataMatrix: 'Data Matrix', EAN13: 'EAN-13',
}
const qualityLabels = { normal: 'NORMAL', fine: 'FINE' } as const

function prepare(value: TallyResult, format: TallyFormat, quality: TallyQuality) {
  if (typeof format !== 'string' || !Object.hasOwn(formats, format) ||
      (quality !== 'normal' && quality !== 'fine')) throw new TallyFailure('input')
  const job = checkedTally(value)
  const issues = job.groups.filter(group => group.status !== 'match' && group.status !== 'unique')
  let failed = 0, empty = 0, reduced = 0
  for (const pdf of job.files) {
    if (pdf.failed) failed++
    empty += pdf.empty.length
    reduced += pdf.limited.length
  }
  return { job, issues, failed, empty, reduced, format: formats[format] }
}

type Report = ReturnType<typeof prepare>

const columns = [
  'record', 'status', 'scope', 'mode', 'format', 'quality', 'file', 'page', 'hit', 'group_id', 'manifest_row',
  'expected', 'reads', 'missing', 'excess', 'unsupported', 'pages', 'empty_pages', 'reduced_pages',
  'files', 'failed_files', 'groups', 'issue_groups',
] as const
type Cells = Partial<Record<typeof columns[number], number | string | null>>

function fileState(pdf: TallyFileSummary) {
  if (pdf.failed) return 'FAILED'
  if (!pdf.reads) return 'NO_READS'
  return pdf.empty.length || pdf.limited.length ? 'CHECK_PAGES' : 'SCANNED'
}

/** One typed record per file, page warning, group and individual read. Keep
 * scope and mode on every row so partial figures stay labeled after sorting. */
export function tallyCsv(result: TallyResult, format: TallyFormat, quality: TallyQuality): string {
  const { job, failed, issues, empty, reduced } = prepare(result, format, quality)
  const manifest = job.mode === 'manifest'
  const mode = manifest ? 'MANIFEST' : 'UNIQUE'
  const scope = job.complete ? 'ALL_FILES' : 'PARTIAL'
  const rows = [columns.join(',')]
  function add(record: string, status: string, values: Cells) {
    const fields: Cells = { ...values, record, status, scope, mode }
    rows.push(columns.map(key => {
      const cell = Object.hasOwn(fields, key) ? fields[key] : null
      if (cell === undefined || cell === null) return ''
      if (typeof cell === 'number' && Number.isSafeInteger(cell) && cell >= 0) return cell
      if (typeof cell === 'string' && /^[A-Z][A-Z0-9_]*$/.test(cell)) return cell
      throw new TallyFailure('input')
    }).join(','))
  }
  const status = failed ? 'INCOMPLETE' : !job.ok ? 'REVIEW' : manifest ? 'COUNTS_MATCH' : 'NO_REPEATS'
  add('JOB', status, {
    format: format.toUpperCase(), quality: qualityLabels[quality], expected: job.expected,
    reads: job.reads, missing: job.missing, excess: job.excess, unsupported: job.unsupported, pages: job.pages,
    empty_pages: empty, reduced_pages: reduced, files: job.files.length, failed_files: failed,
    groups: job.groups.length, issue_groups: issues.length,
  })
  for (const pdf of job.files) {
    const { file } = pdf
    add('FILE', fileState(pdf), pdf.failed ? { file } : {
      file, pages: pdf.pages, reads: pdf.reads, empty_pages: pdf.empty.length, reduced_pages: pdf.limited.length,
    })
    for (const page of pdf.empty) add('PAGE', 'NO_READS', { file, page })
    for (const page of pdf.limited) add('PAGE', 'REDUCED', { file, page })
  }
  for (const group of job.groups) {
    const { id, row, expected, actual } = group
    const status = group.status.toUpperCase()
    const unsupported = group.status === 'unsupported'
    const excess = unsupported ? null : Math.max(0, actual - (expected ?? 1))
    add('GROUP', status, {
      group_id: id, manifest_row: row, expected, reads: actual,
      missing: expected === null ? null : Math.max(0, expected - actual), excess, unsupported: unsupported ? 1 : 0,
    })
    for (const { file, page, hit } of group.locations) {
      add('LOCATION', status, { group_id: id, manifest_row: row, file, page, hit })
    }
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

const styles = `
@page{size:auto;margin:12mm}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:#162e32;font:9pt/1.3 "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{padding:0;text-align:center;vertical-align:middle}
h1,h2,p{margin:0}
h1{font-size:19pt;font-weight:800;line-height:1.1;letter-spacing:-.6pt;padding-left:2.5mm;border-left:3mm solid #ffca36}
h2{font-size:10pt;margin:3mm 0 1.3mm}
h2 span{font-size:8.6pt;font-weight:400}
p{line-height:4.4mm}
thead{display:table-header-group}
header,footer,h2,thead,tr{page-break-inside:avoid;break-inside:avoid}
h2{page-break-after:avoid;break-after:avoid}
.mast{border-bottom:.5mm solid #162e32}
.mast td{text-align:left;padding:0 0 2mm}
.mast td+td{text-align:right;font-size:10pt;font-weight:700}
.folio{font:700 10pt Consolas,"Courier New",monospace}
.fields{margin:1.5mm 0 2mm}
.fields td{text-align:left;width:33.33%;height:8mm;font-weight:600}
.rule{display:inline-block;width:62%;margin-left:2mm;border-bottom:.2mm solid #50666a}
.outcome{padding:1.5mm 2mm;border-left:1.4mm solid #162e32;background:#f1f4f2;font-weight:700}
.review{border-left-color:#ffca36;background:#fff7dc}
.method{margin:1.8mm 0;font-weight:600}
.stats{border-top:.25mm solid #162e32;border-bottom:.25mm solid #162e32;margin:2mm 0}
.stats td{width:20%;text-align:left;padding:1.4mm;font-weight:600}
.stats td+td{border-left:.2mm solid #bdcacb}
.stats b{display:block;font-size:15pt;line-height:1.1;margin-top:.5mm}
.data{border-top:.4mm solid #162e32}
.data th{height:7.8mm;border-bottom:.25mm solid #162e32;font-size:8.7pt;background:#f1f4f2}
.data td{height:9.4mm;border-bottom:.2mm solid #b4c2c1;line-height:4mm}
.data .state{width:19%}
.data .where{width:22%;font-size:8.5pt}
.data .number{width:10%}
.data .count{width:13%}
.data .source{width:12%}
.data .check{width:11%}
.data .pages{width:17%}
.flag td:first-child{border-left:1.1mm solid #ffca36;font-weight:700}
.mono{font:8.6pt/3.95mm Consolas,"Courier New",monospace;white-space:nowrap}
.box{display:block;margin:2.2mm 0 2.2mm 7mm;width:4.3mm;height:4.3mm;line-height:3.3mm;border:.3mm solid #162e32}
footer{margin-top:3mm}
.notes{margin-top:3.2mm;border-bottom:.2mm solid #50666a;padding-bottom:1.5mm}
.next{page-break-before:always;break-before:page}
@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media screen{
  body{background:#e9eeeb;padding:5mm}
  .sheet{width:210mm;margin:0 auto 5mm;background:white;padding:12mm;box-shadow:0 1mm 5mm #162e3214}
}
`

type Translate = (zh: string, en: string) => string
const issueLimit = 24
const number = (n: number | null) => n === null ? '-' : String(n)
const folio = (n: number) => String(n).padStart(2, '0')
const checkbox = '<td><span class="box" aria-hidden="true">&nbsp;</span></td>'

function paginate({ job, issues }: Report) {
  const files = job.files.slice()
  const groups = issues.slice(0, issueLimit)
  const stack: { files: TallyFileSummary[]; groups: TallyGroup[] }[] = []
  // Reserve both table headings, a legend and room for a handwritten note,
  // even on US Letter. Keep at least three rows on a final continuation.
  while (files.length || groups.length) {
    const left = files.length + groups.length
    const capacity = stack.length ? 15 : 10
    let take = left <= capacity ? left : Math.min(capacity, left - 3)
    if (left > take && (files.length === take + 1 || files.length === take - 1)) take--
    const current = files.splice(0, take)
    stack.push({ files: current, groups: groups.splice(0, take - current.length) })
  }
  return stack
}

function table(title: string, legend: string, headings: [string, string][], rows: string[]) {
  const head = headings.map(([key, name]) => '<th scope="col" class="' + key + '">' + name + '</th>').join('')
  return '<h2>' + title + '<span> &nbsp; | &nbsp; ' + legend + '</span></h2>' +
    '<table class="data"><thead><tr>' + head + '</tr></thead>\n<tbody>' + rows.join('\n') + '</tbody></table>'
}

function filesTable(files: TallyFileSummary[], t: Translate) {
  if (!files.length) return ''
  const statuses = {
    FAILED: t('读取失败', 'Failed'), NO_READS: t('未读到码', 'No reads'),
    CHECK_PAGES: t('核查页面', 'Check pages'), SCANNED: t('已扫描', 'Scanned'),
  }
  const count = (pages: number[]) => pages.length ? pages.length + ' / ' + pages[0] : '0'
  const rows = files.map(file => {
    const state = fileState(file)
    const values = file.failed ? ['-', '-', '-', '-'] :
      [file.pages, file.reads, count(file.empty), count(file.limited)]
    return (state === 'SCANNED' ? '<tr>' : '<tr class="flag">') +
      '<td>' + file.file + '</td><td>' + statuses[state] + '</td><td>' +
      values.join('</td><td>') + '</td>' + checkbox + '</tr>'
  })
  return table(t('文件概览', 'Files'),
    t('文件按输入顺序编号。未读到码和降采样两列为页数 / 首个页码。',
      'In input order. No reads and Reduced show page count / first page.'),
    [['number', t('文件', 'File')], ['state', t('扫描状态', 'Scan status')], ['count', t('页数', 'Pages')],
      ['count', t('读数', 'Reads')], ['pages', t('未读到码', 'No reads')], ['pages', t('降采样', 'Reduced')],
      ['check', t('复核', 'Check')]], rows)
}

function issuesTable(groups: TallyGroup[], total: number, t: Translate) {
  if (!groups.length) return ''
  const names: Record<TallyStatus, string> = {
    short: t('少读', 'Short'), over: t('多读', 'Over'), missing: t('未读到', 'Missing'),
    unsupported: t('无法比对', 'Unsupported'), unexpected: t('清单外', 'Unlisted'),
    repeat: t('重复', 'Repeated'), match: t('相符', 'Match'), unique: t('仅一次', 'Unique'),
  }
  const point = (loc: TallyLocation) => loc.file + '/' + loc.page + '/' + loc.hit
  const rows = groups.map(g => {
    const loc = g.locations
    const where = !loc.length ? '-' : point(loc[0]) + (loc.length === 1 ? '' : '<br>' + point(loc[loc.length - 1]))
    return '<tr class="flag"><td>' + g.id + '</td><td>' + number(g.row) + '</td><td>' + names[g.status] +
      '</td><td>' + number(g.expected) + '</td><td>' + g.actual + '</td><td class="mono">' + where +
      '</td>' + checkbox + '</tr>'
  })
  const title = t('异常组', 'Review groups') +
    (total > issueLimit ? t('（仅前 ' + issueLimit + ' 组）', ' (first ' + issueLimit + ' only)') : '')
  return table(title,
    t('清单行号不含标题。首末位置为文件 / 页 / 文件内读码序号。',
      'Row excludes header. First and last file/page/read. Reads restart per file.'),
    [['number', t('组号', 'Group')], ['source', t('清单行', 'Row')], ['state', t('状态', 'Finding')],
      ['count', t('应有', 'Expected')], ['count', t('读数', 'Reads')], ['where', t('首末位置', 'First / last')],
      ['check', t('复核', 'Check')]], rows)
}

function outcome({ job, failed }: Report, t: Translate) {
  if (failed) return t('整单未完成。读取失败 ' + failed + ' 份。以下仅为已读取文件的暂计结果。请补齐后重新核对整单。',
    'Incomplete. ' + failed + (failed === 1 ? ' file' : ' files') +
    ' failed. Counts are provisional. Resolve errors and rerun the batch.')
  if (!job.reads) return t('未读到指定码制。请检查码制、分辨率和原文件后重扫。',
    'No reads. Check the selected format, resolution and source files before rescanning.')
  if (!job.ok) return t('需人工复核。请检查异常组、未读到码的页面和降采样页面。',
    'Review needed. Inspect flagged groups, pages without reads and reduced-resolution pages.')
  return job.mode === 'manifest'
    ? t('读到的码与清单数量相符。请另行检查实物样张。', 'Read counts match the manifest. Check a printed proof separately.')
    : t('本次未发现重复读数。未核对漏码。', 'No repeated reads found. Missing codes were not checked.')
}

function summary({ job, issues, empty, reduced }: Report, t: Translate) {
  const manifest = job.mode === 'manifest'
  const stats = [
    [t('应有', 'Expected'), number(job.expected)], [t('读数', 'Reads'), job.reads],
    [t('缺少', 'Missing'), number(job.missing)], [t('超额', 'Excess'), job.excess],
    [t('无法比对', 'Unsupported'), job.unsupported],
  ]
  const totals = [
    [t('文件', 'Files'), job.files.length], [t('扫描页', 'Pages read'), job.pages], [t('未读到码页', 'No-read pages'), empty],
    [t('降采样页', 'Reduced pages'), reduced], [t('异常组', 'Review groups'), issues.length],
  ]
  const basis = manifest
    ? t('按清单逐码核对总数。清单外的读数均计入超额。', 'Totals by manifest code. All unlisted reads count as excess.')
    : t('仅查重复。每码首份以外均计入超额。不检查漏码和应有数。', 'Repeats only. Each read after the first is excess. No check for missing codes.')
  const unsupported = t('总读数含无法比对的码。这些码不抵扣缺少数，不计超额。',
    'Total reads include unsupported codes. These do not offset shortages or count as excess.')
  return '<table class="stats" role="presentation"><tr>' +
    stats.map(([label, value]) => '<td>' + label + '<b>' + value + '</b></td>').join('') + '</tr></table>' +
    '<p><b>' + totals.map(pair => pair.join(' ')).join(' &nbsp; / &nbsp; ') + '</b></p><p>' + basis + ' ' + unsupported + '</p>'
}

export function tallySheet(result: TallyResult, format: TallyFormat, quality: TallyQuality, lang: 'zh' | 'en'): string {
  if (lang !== 'zh' && lang !== 'en') throw new TallyFailure('input')
  const report = prepare(result, format, quality)
  const { job } = report
  const t: Translate = (zh, en) => lang === 'zh' ? zh : en
  const title = t('数量对账单', 'Count check')
  const mode = job.mode === 'manifest' ? t('清单核对', 'Manifest counts') : t('仅查重复', 'Repeats only')
  const scan = quality === 'normal' ? t('标准扫描', 'Normal scan') : t('精细扫描', 'Fine scan')
  const fields = [t('任务', 'Job'), t('日期', 'Date'), t('复核人', 'Reviewer')]
  const detail = t('全部分组、读码位置和异常页见 CSV。编号从 1 开始，不含文件名和码值。',
    'See CSV for all groups, reads and flagged pages. Numbers start at 1. Names and code values are omitted.')
  const scope = t('按可见整页核对选定码制，可能含裁切线外条码。可能漏读。位置、链接及实物样张另验，勾选仅记录复核。',
    'Counts cover the visible page, including trim waste. Some codes may be missed. Check placement and printed proofs. No links were opened. Ticks record review only.')
  const sheets = paginate(report)
  const body = sheets.map((part, i) => [
    i ? '<article class="sheet next">' : '<article class="sheet">',
    '<header><table class="mast" role="presentation"><tr><td><h1>QRKiln Tally</h1></td>',
    '<td>' + title + ' &nbsp; | &nbsp; <span class="folio">' + folio(i + 1) + ' / ' + folio(sheets.length) + '</span></td></tr></table>',
    '<table class="fields" role="presentation"><tr>' +
      fields.map(label => '<td>' + label + '<span class="rule">&nbsp;</span></td>').join('') + '</tr></table>',
    '<p class="outcome' + (job.ok ? '' : ' review') + '">' + outcome(report, t) + '</p>',
    '<p class="method">' + [mode, report.format, scan].join(' &nbsp; / &nbsp; ') + '</p>',
    i ? '' : summary(report, t),
    '</header>',
    filesTable(part.files, t),
    issuesTable(part.groups, report.issues.length, t),
    '<footer><p><b>' + detail + '</b></p><p>' + scope + '</p>',
    '<p class="notes">' + t('处理记录', 'Corrections') + '</p></footer></article>',
  ].join('\n')).join('\n')
  return '<!doctype html>\n<html lang="' + t('zh-Hans', 'en') + '"><head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>QRKiln Tally | ' + title + '</title><style>' + styles + '</style></head>\n<body>' + body + '</body></html>\n'
}
