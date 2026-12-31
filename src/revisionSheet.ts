import type { Change, Revision, RevisionRow, SheetChange, SheetSize, Spot } from './revisionTypes'

type Quality = 'normal' | 'fine'
type Finding =
  | { kind: 'qr'; row: RevisionRow; distance: number | null }
  | { kind: 'page'; sheet: SheetChange }
  | { kind: 'reduced'; page: number; before: boolean; after: boolean }

const epsilon = 1e-9
const maxSide = 14400 * 25.4 / 72 + epsilon
const changes: Change[] = ['same', 'changed', 'moved', 'missing', 'added', 'unsupported']
const integer = (n: number, max: number, min = 1) => Number.isSafeInteger(n) && n >= min && n <= max
const coordinate = (n: number) => Number.isFinite(n) && n >= 0 && n <= maxSide

function requireValid(condition: unknown): asserts condition {
  if (!condition) throw new RangeError('revision')
}

function size(s: SheetSize | null, present: boolean) {
  if (!present) {
    requireValid(s === null)
    return null
  }
  requireValid(s)
  const { width, height } = s
  requireValid(coordinate(width) && coordinate(height) && width > 0 && height > 0)
  return { width, height }
}

function side(pages: number, count: number, limited: readonly number[]) {
  requireValid(integer(pages, 500) && integer(count, 500, 0) && Array.isArray(limited) && limited.length <= pages)
  const reduced = new Set<number>(), indices = new Set<number>()
  const sizes = new Map<number, SheetSize>()
  for (const page of limited) {
    requireValid(integer(page, pages) && !reduced.has(page))
    reduced.add(page)
  }
  function spot(s: Spot | null) {
    if (s === null) return null
    requireValid(s)
    const { index, page, x, y } = s
    requireValid(integer(index, count - 1, 0) && !indices.has(index) &&
      integer(page, pages) && coordinate(x) && coordinate(y))
    const bounds = sizes.get(page)
    if (bounds) requireValid(x <= bounds.width + epsilon && y <= bounds.height + epsilon)
    indices.add(index)
    return { index, page, x, y }
  }
  return { reduced, sizes, indices, spot }
}

// Reconstruct every printable value from validated primitives. Never copy
// filenames, decoded data or unrecognized object fields into either format.
function checked(value: Revision, quality: Quality) {
  requireValid(value && (quality === 'normal' || quality === 'fine'))
  const { beforePages, afterPages, beforeCount, afterCount, tolerance, pageChanges, entries, counts, ok } = value
  requireValid([0.5, 1, 2, 5].includes(tolerance) && counts && typeof ok === 'boolean')
  const a = side(beforePages, beforeCount, value.beforeLimited)
  const b = side(afterPages, afterCount, value.afterLimited)
  const pages = Math.max(beforePages, afterPages)
  requireValid(Array.isArray(pageChanges) && pageChanges.length <= pages)
  const sheets = new Map<number, SheetChange>()
  for (const item of pageChanges) {
    requireValid(item)
    const { page } = item
    requireValid(integer(page, pages) && !sheets.has(page))
    const before = size(item.before, page <= beforePages), after = size(item.after, page <= afterPages)
    if (before && after) {
      requireValid(Math.abs(before.width - after.width) > 0.5 + epsilon ||
        Math.abs(before.height - after.height) > 0.5 + epsilon)
    }
    if (before) a.sizes.set(page, before)
    if (after) b.sizes.set(page, after)
    sheets.set(page, { page, before, after })
  }
  for (let page = Math.min(beforePages, afterPages) + 1; page <= pages; page++) requireValid(sheets.has(page))

  const issues: Finding[] = [], matches: Finding[] = []
  const totals = { same: 0, changed: 0, moved: 0, missing: 0, added: 0, unsupported: 0 }
  requireValid(Array.isArray(entries) && entries.length <= beforeCount + afterCount)
  for (const item of entries) {
    requireValid(item)
    const { status }: RevisionRow = item
    const before = a.spot(item.before), after = b.spot(item.after)
    requireValid(changes.includes(status) && (before || after))
    const distance = before && after && before.page === after.page ?
      Math.hypot(before.x - after.x, before.y - after.y) : null
    const near = distance !== null && distance <= tolerance + epsilon
    if (status === 'missing') requireValid(before && !after)
    else if (status === 'added') requireValid(!before && after)
    else if (status === 'unsupported') requireValid(!before || !after || near)
    else if (status === 'moved') requireValid(before && after && !near)
    else requireValid(near)
    totals[status]++
    const group = status === 'same' ? matches : issues
    group.push({ kind: 'qr', row: { status, before, after }, distance })
  }
  requireValid(a.indices.size === beforeCount && b.indices.size === afterCount)
  for (const change of changes) requireValid(totals[change] === counts[change])

  // Match the on-screen review order. A page can have a size change and a
  // resolution warning. These are separate checks, each with its own box.
  for (const sheet of [...sheets.values()].sort((x, y) => x.page - y.page)) issues.push({ kind: 'page', sheet })
  for (let page = 1; page <= pages; page++) {
    const before = a.reduced.has(page), after = b.reduced.has(page)
    if (before || after) issues.push({ kind: 'reduced', page, before, after })
  }
  requireValid(ok === (issues.length === 0 && matches.length > 0))
  return { beforePages, afterPages, beforeCount, afterCount, tolerance, ok, quality, ppi: quality === 'normal' ? 144 : 216,
    totals, changedPages: sheets.size, reducedA: a.reduced.size, reducedB: b.reduced.size,
    attention: issues.length, lines: issues.concat(matches) }
}

type Checked = ReturnType<typeof checked>

function sheetStatus(s: SheetChange) {
  return !s.before ? 'PAGE_ADDED' : !s.after ? 'PAGE_MISSING' : 'RESIZED'
}

// Fixed English tokens and nonnegative decimal numbers only. Conversion
// avoids exponent notation and does not use the machine's decimal separator.
const csvColumns = [
  'record', 'status', 'approved_page', 'approved_scan', 'approved_x_mm', 'approved_y_mm',
  'revision_page', 'revision_scan', 'revision_x_mm', 'revision_y_mm', 'same_page_distance_mm',
  'approved_width_mm', 'approved_height_mm', 'revision_width_mm', 'revision_height_mm',
  'quality', 'target_ppi', 'center_tolerance_mm', 'page_size_tolerance_mm',
  'approved_pages', 'revision_pages', 'approved_reads', 'revision_reads', 'review_items',
  'scope', 'link_check',
] as const
type Fields = Partial<Record<typeof csvColumns[number], number | string | null>>

export function revisionCsv(value: Revision, quality: Quality): string {
  const job = checked(value, quality)
  const rows = [csvColumns.join(',')]
  function add(values: Fields) {
    rows.push(csvColumns.map(key => {
      const cell = Object.hasOwn(values, key) ? values[key] : undefined
      if (cell === undefined || cell === null) return ''
      if (typeof cell === 'number') {
        requireValid(Number.isFinite(cell) && cell >= 0)
        return cell.toFixed(9).replace(/\.?0+$/, '')
      }
      requireValid(typeof cell === 'string' && /^[A-Z][A-Z_]*$/.test(cell))
      return cell
    }).join(','))
  }
  add({ record: 'JOB', status: job.ok ? 'DIGITAL_MATCH' : 'REVIEW', quality: quality.toUpperCase(),
    target_ppi: job.ppi, center_tolerance_mm: job.tolerance, page_size_tolerance_mm: 0.5,
    approved_pages: job.beforePages, revision_pages: job.afterPages, approved_reads: job.beforeCount,
    revision_reads: job.afterCount, review_items: job.attention, scope: 'DECODED_QR_CENTERS', link_check: 'NOT_VISITED' })
  if (!job.beforeCount) add({ record: 'NO_READS', status: 'APPROVED' })
  if (!job.afterCount) add({ record: 'NO_READS', status: 'REVISION' })
  for (const line of job.lines) {
    if (line.kind === 'qr') {
      const { before: a, after: b, status } = line.row
      add({ record: 'QR', status: status.toUpperCase(),
        approved_page: a?.page, approved_scan: a ? a.index + 1 : null, approved_x_mm: a?.x, approved_y_mm: a?.y,
        revision_page: b?.page, revision_scan: b ? b.index + 1 : null, revision_x_mm: b?.x, revision_y_mm: b?.y,
        same_page_distance_mm: line.distance })
    } else if (line.kind === 'page') {
      const { before: a, after: b, page } = line.sheet
      add({ record: 'PAGE', status: sheetStatus(line.sheet), approved_page: a ? page : null,
        revision_page: b ? page : null, approved_width_mm: a?.width, approved_height_mm: a?.height,
        revision_width_mm: b?.width, revision_height_mm: b?.height })
    } else {
      add({ record: 'REDUCED', status: line.before && line.after ? 'BOTH' : line.before ? 'APPROVED' : 'REVISION',
        approved_page: line.before ? line.page : null, revision_page: line.after ? line.page : null })
    }
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

const styles = `
@page{size:auto;margin:12mm}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:#162e32;font:10pt/1.3 "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;font-variant-numeric:tabular-nums}
h1,p{margin:0}
h1{font-size:19pt;font-weight:800;line-height:1.1;letter-spacing:-.6pt;padding-left:2.5mm;border-left:3mm solid #ffca36}
table{width:100%;table-layout:fixed;border-collapse:collapse}
th,td{text-align:left;padding:0;vertical-align:middle}
thead{display:table-header-group}
tr,thead,header,footer,aside{page-break-inside:avoid;break-inside:avoid}
.mast{border-bottom:.52mm solid #162e32}
.mast td{padding:0 0 2.2mm}
.right{text-align:right;font-weight:600}
.folio{font:700 10pt Consolas,"Courier New",monospace}
.fields{margin:2mm 0 3mm}
.fields td{height:9mm;width:33.33%;font-weight:600}
.fields td+td{padding-left:3mm}
.rule{display:inline-block;width:64%;margin-left:2mm;border-bottom:.22mm solid #50666a}
.stats{border-top:.25mm solid #162e32;border-bottom:.25mm solid #162e32}
.stats td{width:20%;padding:1.5mm 1.5mm;font-size:8.7pt;font-weight:600}
.stats td+td{border-left:.2mm solid #bdcacb}
.stats b{display:block;font-size:15pt;line-height:1.1;margin-top:.5mm}
.stats .flags{border-left:1.3mm solid #ffca36}
p,aside,footer{font-size:9pt;line-height:4.5mm}
.summary{font-weight:600;margin:2mm 0 1mm}
aside{margin:2mm 0;padding-left:2mm;border-left:1.4mm solid #ffca36}
.method{font-weight:600;margin-top:2mm}
.scope{margin-bottom:2.5mm}
.list th{height:8mm;border-top:.45mm solid #162e32;border-bottom:.3mm solid #162e32;font-size:9pt;background:#f1f4f2}
.list td{height:10.8mm;line-height:4.2mm;border-bottom:.2mm solid #b4c2c1}
.list .status{width:18%;padding-left:2mm;font-size:9pt}
.list .item{width:28%;padding-left:1mm;font-size:9pt}
.list .delta{width:15%;text-align:center;font-size:9pt}
.list .manual{width:11%;text-align:center;font-size:8.5pt}
.mono{font:8.8pt/4.1mm Consolas,"Courier New",monospace;white-space:nowrap}
.issue .status{border-left:1.2mm solid #ffca36;font-weight:700}
.box{display:block;margin:2.2mm 0 2.2mm 8mm;width:4.4mm;height:4.4mm;line-height:3mm;border:.3mm solid #162e32}
footer{margin-top:3mm}
.notes{margin-top:3mm;border-bottom:.2mm solid #50666a;padding-bottom:1.5mm}
.next{page-break-before:always;break-before:page}
@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media screen{
  body{background:#e9eeeb;padding:5mm}
  .sheet{width:210mm;margin:0 auto 5mm;background:white;padding:12mm;box-shadow:0 1mm 5mm #162e3214}
}
`

// Space is budgeted against the height of US Letter and the width of A4.
// Keep a complete first sheet even when neither PDF produced a readable QR.
function paginate(lines: Finding[]) {
  const pages: Finding[][] = []
  if (!lines.length) return [[]]
  for (let offset = 0; offset < lines.length;) {
    const capacity = offset ? 16 : 11
    const left = lines.length - offset
    const take = left <= capacity ? left : Math.min(capacity, left - 4)
    pages.push(lines.slice(offset, offset + take))
    offset += take
  }
  return pages
}

type Translate = (zh: string, en: string) => string
const mm = (n: number) => n.toFixed(2).replace(/\.?0+$/, '')
const folio = (n: number) => String(n).padStart(2, '0')

function labels(t: Translate): Record<Change, string> {
  return {
    same: t('相符', 'Match'), changed: t('内容变更', 'Changed'), moved: t('移位', 'Moved'),
    missing: t('未读到', 'Missing'), added: t('新增', 'Added'), unsupported: t('无法比对', 'Unsupported'),
  }
}

function summary(job: Checked, t: Translate) {
  const names = labels(t)
  const stats = [
    [t('签样读码', 'Approved reads'), job.beforeCount], [t('修订稿读码', 'Revision reads'), job.afterCount],
    [names.same, job.totals.same], [t('页变化', 'Page changes'), job.changedPages], [t('需复核项', 'Review items'), job.attention],
  ]
  const totals = stats.map(([name, n], i) => (i === 4 ? '<td class="flags">' : '<td>') + name + '<b>' + n + '</b></td>').join('')
  const counts = changes.filter(k => k !== 'same' && job.totals[k]).map(k => names[k] + ' ' + job.totals[k])
  const pages = (n: number) => n + (n === 1 ? ' page' : ' pages')
  const status = job.ok ? t('读到的码均相符，仍需核查样张', 'All reads match. Check a printed proof.') : t('需人工复核', 'Review needed')
  const warnings = []
  if (!job.beforeCount || !job.afterCount) {
    const side = !job.beforeCount && !job.afterCount ? t('两份文件', 'either PDF') :
      !job.beforeCount ? t('签样', 'Approved') : t('修订稿', 'Revision')
    warnings.push(t(side + '未读到二维码。请检查原文件并重新扫描。', 'No QR reads in ' + side + '. Inspect the source and rescan.'))
  }
  if (job.changedPages) warnings.push(t('请核查页序和裁切。宽或高变化超过 0.5 mm 时列为尺寸变化。',
    'Check page order and crop. A change over 0.5 mm in width or height is flagged.'))
  if (job.reducedA || job.reducedB) {
    const affected = []
    if (job.reducedA) affected.push(t('签样 ' + job.reducedA + ' 页', pages(job.reducedA) + ' in Approved'))
    if (job.reducedB) affected.push(t('修订稿 ' + job.reducedB + ' 页', pages(job.reducedB) + ' in Revision'))
    warnings.push(t(affected.join('、') + '按较低分辨率扫描。请人工检查小码。',
      'Reduced resolution on ' + affected.join(' and ') + '. Check small codes manually.'))
  }
  return '<table class="stats" role="presentation"><tr>' + totals + '</tr></table>' +
    '<p class="summary">' + status + ' &nbsp; / &nbsp; ' +
    t('签样 ' + job.beforePages + ' 页，修订稿 ' + job.afterPages + ' 页',
      'Approved ' + pages(job.beforePages) + ' &nbsp; / &nbsp; Revision ' + pages(job.afterPages)) + '</p>' +
    (counts.length ? '<p>' + counts.join(' &nbsp; / &nbsp; ') + '</p>' : '') +
    (warnings.length ? '<aside>' + warnings.join('<br>') + '</aside>' : '')
}

function table(lines: Finding[], tolerance: number, t: Translate) {
  if (!lines.length) return ''
  const names = labels(t)
  const title = [t('核对结果', 'Finding'), t('签样', 'Approved'), t('修订稿', 'Revision'), t('中心距 mm', 'Dist. mm'), t('复核', 'Check')]
  const classes = ['status', 'item', 'item', 'delta', 'manual']
  const head = title.map((text, i) => '<th scope="col" class="' + classes[i] + '">' + text + '</th>').join('')
  const page = (p: number) => t('第 ' + p + ' 页', 'p. ' + p)
  const pair = (location: string, detail: string) => location + '<br><span class="mono">' + detail + '</span>'
  const spot = (s: Spot | null) => s ? pair(page(s.page) + ' &nbsp; #' + (s.index + 1), 'X' + mm(s.x) + ' Y' + mm(s.y)) : '-'
  const size = (p: number, dim: SheetSize | null) => dim ? pair(page(p), mm(dim.width) + '×' + mm(dim.height) + ' mm') : '-'
  function distanceLabel(distance: number | null) {
    if (distance === null) return '-'
    const shown = mm(distance)
    // A 5.001 mm move must never look like a match at the 5 mm limit.
    if (distance > tolerance + epsilon && shown === mm(tolerance)) return '&gt;' + shown
    if (distance > epsilon && shown === '0') return '&lt;0.01'
    return shown
  }
  function row(label: string, a: string, b: string, distance: number | null, same = false) {
    return (same ? '<tr>' : '<tr class="issue">') + '<td class="status">' + label + '</td>' +
      '<td class="item">' + a + '</td><td class="item">' + b + '</td>' +
      '<td class="delta">' + distanceLabel(distance) + '</td>' +
      '<td class="manual"><span class="box" aria-hidden="true">&nbsp;</span></td></tr>'
  }
  const body = lines.map(line => {
    if (line.kind === 'qr') {
      const { status, before, after } = line.row
      return row(names[status], spot(before), spot(after), line.distance, status === 'same')
    }
    if (line.kind === 'page') {
      const { before, after, page } = line.sheet
      const status = { PAGE_ADDED: t('增加一页', 'Page added'), PAGE_MISSING: t('减少一页', 'Page lost'),
        RESIZED: t('尺寸变化', 'Resized') }[sheetStatus(line.sheet)]
      return row(status, size(page, before), size(page, after), null)
    }
    const p = page(line.page)
    return row(t('缩小扫描', 'Reduced scan'), line.before ? p : '-', line.after ? p : '-', null)
  })
  return '<table class="list"><thead><tr>' + head + '</tr></thead>\n<tbody>' + body.join('\n') + '</tbody></table>'
}

export function revisionSheet(value: Revision, lang: 'zh' | 'en', quality: Quality): string {
  requireValid(lang === 'zh' || lang === 'en')
  const job = checked(value, quality)
  const t: Translate = (zh, en) => lang === 'zh' ? zh : en
  const title = t('修订比对单', 'Revision check')
  const mode = quality === 'normal' ? t('标准扫描', 'Normal scan') : t('精细扫描', 'Fine scan')
  const method = t(mode + '，目标 ' + job.ppi + ' ppi。同页二维码中心直线距离容差为 ' + job.tolerance + ' mm。',
    mode + ' &nbsp; / &nbsp; Target ' + job.ppi + ' ppi &nbsp; / &nbsp; Same-page tolerance ' + job.tolerance + ' mm (straight-line center distance)')
  const scope = t('坐标以可见页左上角为原点，X 向右、Y 向下，单位为毫米。# 为扫描编号。先判定，再四舍五入显示。',
    'X runs right and Y down in mm from the top left. # is the scan number. Values are rounded after comparison.')
  const limits = t('仅比对已解出的二维码及其中心，未访问目标页面。漏读、细微偏移、字体、图像、其他条码和实物样张仍需人工核对。勾选仅记录复核。',
    'Only decoded QR data and centers were compared. Links were never opened. Check for missed codes, slight shifts and changes to type, images or other barcodes. Ticks record review only. Check a physical proof separately.')
  const fields = [t('任务', 'Job'), t('日期', 'Date'), t('复核人', 'Reviewer')]
  const pages = paginate(job.lines)
  const body = pages.map((lines, i) => [
    i ? '<article class="sheet next">' : '<article class="sheet">',
    '<header><table class="mast" role="presentation"><tr><td><h1>QRKiln Proof</h1></td>',
    '<td class="right">' + title + ' &nbsp; | &nbsp; <span class="folio">' + folio(i + 1) + ' / ' + folio(pages.length) + '</span></td></tr></table>',
    '<table class="fields" role="presentation"><tr>' + fields.map(f => '<td>' + f + '<span class="rule">&nbsp;</span></td>').join('') + '</tr></table>',
    i ? '' : summary(job, t),
    '<p class="method">' + method + '</p><p class="scope">' + scope + '</p></header>',
    table(lines, job.tolerance, t),
    '<footer><p>' + limits + '</p><p class="notes">' + t('修订记录', 'Corrections') + '</p></footer></article>',
  ].join('\n')).join('\n')
  return '<!doctype html>\n<html lang="' + t('zh-Hans', 'en') + '"><head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>QRKiln Proof | ' + title + '</title><style>' + styles + '</style></head>\n<body>' + body + '</body></html>\n'
}
