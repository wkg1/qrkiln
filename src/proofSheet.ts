import type { Comparison, ComparisonEntry, CompareStatus } from './proofCompare'

type Options = { quality: 'normal' | 'fine'; limited: readonly number[] }
type Line = Omit<ComparisonEntry, 'url'>
const statuses: CompareStatus[] = ['match', 'wrong_page', 'missing', 'out_of_range', 'extra', 'duplicate', 'non_url']

function requireValid(test: unknown): asserts test {
  if (!test) throw new RangeError('sheet')
}
function integer(value: number, max: number, min = 1) {
  return Number.isSafeInteger(value) && value >= min && value <= max
}

// Only copy printable primitives. Never read a URL, label, filename or raw
// detection text, even if a caller includes those fields on the input.
function checked(result: Comparison, options: Options) {
  requireValid(result && options)
  const { pageCount, expectedCount, foundCount, hasPages, entries, counts, ok } = result
  const { quality, limited } = options
  requireValid(integer(pageCount, 500, 0) && integer(expectedCount, 100) && integer(foundCount, 500, 0))
  requireValid(typeof hasPages === 'boolean' && counts && typeof ok === 'boolean')
  requireValid(quality === 'normal' || quality === 'fine')
  requireValid(Array.isArray(limited) && limited.length <= pageCount)
  const reduced = new Set<number>()
  for (const p of limited) {
    requireValid(integer(p, pageCount) && !reduced.has(p))
    reduced.add(p)
  }
  requireValid(Array.isArray(entries) && entries.length <= expectedCount + foundCount)
  const rows = new Set<number>(), scans = new Set<number>()
  const issues: Line[] = [], matches: Line[] = []
  const totals = { match: 0, wrong_page: 0, missing: 0, out_of_range: 0, extra: 0, duplicate: 0, non_url: 0 }
  for (const entry of entries) {
    requireValid(entry)
    const { row, expectedPage, actualPage, foundIndex, status }: Line = entry
    requireValid(statuses.includes(status))
    if (row !== null) {
      requireValid(integer(row, 100) && !rows.has(row))
      rows.add(row)
    }
    if (expectedPage !== null) requireValid(integer(expectedPage, 500))
    requireValid((expectedPage !== null) === (row !== null && hasPages))
    requireValid((foundIndex === null) === (actualPage === null))
    if (foundIndex !== null) {
      requireValid(integer(foundIndex, foundCount - 1, 0) && !scans.has(foundIndex))
      requireValid(actualPage !== null && integer(actualPage, pageCount))
      scans.add(foundIndex)
    }
    if (row === null) {
      requireValid(actualPage !== null && (status === 'extra' || status === 'duplicate' || status === 'non_url'))
    } else {
      const required = expectedPage !== null && expectedPage > pageCount ? 'out_of_range' :
        actualPage === null ? 'missing' : hasPages && expectedPage !== actualPage ? 'wrong_page' : 'match'
      requireValid(status === required)
    }
    totals[status]++
    const group = status === 'match' ? matches : issues
    group.push({ row, expectedPage, actualPage, foundIndex, status })
  }
  requireValid(rows.size === expectedCount && scans.size === foundCount && ok === (issues.length === 0))
  for (const status of statuses) requireValid(totals[status] === counts[status])
  return { pageCount, expectedCount, foundCount, hasPages, totals, quality, reduced: [...reduced].sort((a, b) => a - b),
    flags: issues.length, lines: issues.concat(matches) }
}

// Keep whole ranges together and budget space for every printed line, even
// if alternate pages of a 500-page publication were rendered at lower density.
function pageRanges(pages: number[]) {
  const lines: string[] = []
  let line = ''
  for (let i = 0; i < pages.length; i++) {
    const first = pages[i]
    while (pages[i + 1] === pages[i] + 1) i++
    const range = first === pages[i] ? String(first) : first + '-' + pages[i]
    if (line.length + range.length + 2 > 76) {
      lines.push(line)
      line = ''
    }
    line += (line ? ', ' : '') + range
  }
  if (line) lines.push(line)
  return lines
}

// US Letter sets the available height and A4 the width. Repeat the job
// fields and column labels explicitly, with a natural thead fallback.
function paginate(lines: Line[], rangeLines: number) {
  const pages: Line[][] = []
  const first = rangeLines ? Math.max(1, 16 - Math.ceil(rangeLines * 0.6)) : 17
  for (let offset = 0; offset < lines.length;) {
    const capacity = offset ? 23 : first
    const left = lines.length - offset
    const take = left <= capacity ? left : Math.min(capacity, Math.max(1, left - 5))
    pages.push(lines.slice(offset, offset + take))
    offset += take
  }
  return pages
}

const styles = `
@page{size:auto;margin:12mm}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:#162e32;font:10pt/1.3 "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;font-variant-numeric:tabular-nums}
table{width:100%;table-layout:fixed;border-collapse:collapse}
thead{display:table-header-group}
tr,thead,header,footer,aside{page-break-inside:avoid;break-inside:avoid}
h1,p{margin:0}
h1{font-size:19pt;font-weight:800;line-height:1.1;letter-spacing:-.6pt;padding-left:2.5mm;border-left:3mm solid #ffca36}
.mast{border-bottom:.52mm solid #162e32}
.mast td{vertical-align:middle;padding:0 0 2.2mm}
.right{text-align:right;font-weight:600}
.folio{font:700 10pt Consolas,"Courier New",monospace}
.fields{margin:2mm 0 3mm}
.fields td{height:9mm;width:33.33%;padding:0;font-weight:600}
.fields td+td{padding-left:3mm}
.rule{display:inline-block;width:64%;margin-left:2mm;border-bottom:.22mm solid #50666a}
.stats{border-top:.25mm solid #162e32;border-bottom:.25mm solid #162e32}
.stats td{width:20%;padding:1.5mm 2mm;font-size:8.7pt;font-weight:600}
.stats td+td{border-left:.2mm solid #bdcacb}
.stats b{display:block;font-size:16pt;line-height:1.1;margin-top:.5mm}
.stats .flags{border-left:1.3mm solid #ffca36}
.detail{font-size:9pt;line-height:4.6mm;margin-top:1.5mm}
.scope{font-size:9pt;line-height:4.5mm;margin:2.5mm 0}
aside{margin-bottom:2.5mm;padding-left:2.5mm;border-left:1.4mm solid #ffca36;font-size:9pt;line-height:4.5mm}
.ranges{font:9pt/4.5mm Consolas,"Courier New",monospace}
th,td{text-align:left;padding:0;vertical-align:middle}
.list th{height:8mm;border-top:.45mm solid #162e32;border-bottom:.3mm solid #162e32;font-size:8.8pt;background:#f1f4f2}
.list td{height:7.8mm;border-bottom:.2mm solid #b4c2c1}
.list th,.list td{text-align:center}
.list .status{text-align:left;width:28%;padding-left:2.5mm}
.list .page{width:17%}
.list .number{width:12%}
.list .manual{width:14%}
.num{font:10pt/1.2 Consolas,"Courier New",monospace}
.issue .status{font-weight:700;border-left:1.2mm solid #ffca36}
.box{display:block;margin:1.2mm 0 1.2mm 11mm;width:4.4mm;height:4.4mm;line-height:3mm;border:.3mm solid #162e32}
footer{font-size:9pt;line-height:4.5mm;margin-top:3mm}
.notes{margin-top:3mm;border-bottom:.2mm solid #50666a;padding:0 0 1.5mm}
.next{page-break-before:always;break-before:page}
@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media screen{
  body{background:#e9eeeb;padding:5mm}
  .sheet{width:210mm;margin:0 auto 5mm;background:white;padding:12mm;box-shadow:0 1mm 5mm #162e3214}
}
`

export function proofSheet(result: Comparison, lang: 'zh' | 'en', options: Options): string {
  requireValid(lang === 'zh' || lang === 'en')
  const { pageCount, expectedCount, foundCount, hasPages, totals, quality, reduced, flags, lines } = checked(result, options)
  const t = (zh: string, en: string) => lang === 'zh' ? zh : en
  const status: Record<CompareStatus, string> = {
    match: t('相符', 'Match'), wrong_page: t('页码错位', 'Wrong page'), missing: t('未读到', 'Missing'),
    out_of_range: t('超出总页数', 'Out of range'), extra: t('清单外', 'Extra'),
    duplicate: t('多余重复码', 'Duplicate'), non_url: t('非网址或异常', 'Non-URL / risk'),
  }
  const title = t('印前交接单', 'Print handoff')
  const qualityLabel = quality === 'normal' ? t('标准扫描', 'Normal scan') : t('精细扫描', 'Fine scan')
  const scope = hasPages ? t('核对网址、次数和 PDF 页码。', 'Compared URL text, counts and PDF pages.') :
    t('清单未指定页码，仅核对网址和次数。', 'No page numbers supplied. Compared URL text and counts only.')
  const limits = t('数字扫描可能漏读。未访问目标页面，也未核对同一页内的位置。',
    'Digital scans can miss codes. Links were never opened. Positions within a page remain unchecked.')
  const detail = statuses.filter(s => s !== 'match' && totals[s]).map(s => status[s] + ' ' + totals[s]).join(' &nbsp; / &nbsp; ')
  const ranges = pageRanges(reduced)
  const sheets = paginate(lines, ranges.length)
  const pad = (n: number) => String(n).padStart(2, '0')
  const head = [t('清单行号', 'List row'), t('应在页', 'Expected page'), t('读到页', 'Read page'),
    t('扫描编号', 'Scan no.'), t('核对结果', 'Digital result'), t('人工复核', 'Reviewed')]
  const fields = [t('任务', 'Job'), t('日期', 'Date'), t('复核人', 'Reviewer')]
  const summary = [[t('PDF 页数', 'PDF pages'), pageCount], [t('清单条目', 'List rows'), expectedCount],
    [t('读到的码', 'Codes read'), foundCount], [t('相符', 'Matches'), totals.match], [t('需复核项', 'Flags'), flags]]
  const stats = '<table class="stats" role="presentation"><tr>' + summary.map(([label, count], i) =>
    (i === 4 ? '<td class="flags">' : '<td>') + label + '<b>' + count + '</b></td>').join('') + '</tr></table>' +
    (detail ? '<p class="detail">' + detail + '</p>' : '')
  const warning = ranges.length ? '<aside><strong>' + t('以下页面已缩小扫描，请人工检查小码。', 'Reduced resolution. Check small codes on these PDF pages manually.') +
    '</strong><div class="ranges">' + ranges.join('<br>') + '</div></aside>' : ''
  const row = (e: Line) => {
    const numbers = [e.row, e.expectedPage, e.actualPage, e.foundIndex === null ? null : e.foundIndex + 1]
    return (e.status === 'match' ? '<tr>' : '<tr class="issue">') +
      numbers.map(n => '<td class="num">' + (n ?? '-') + '</td>').join('') +
      '<td class="status">' + status[e.status] + '</td><td><span class="box" aria-hidden="true">&nbsp;</span></td></tr>'
  }
  const html = sheets.map((group, i) => [
    i ? '<article class="sheet next">' : '<article class="sheet">',
    '<header><table class="mast" role="presentation"><tr><td><h1>QRKiln Proof</h1></td>',
    '<td class="right">' + title + ' &nbsp; | &nbsp; <span class="folio">' + pad(i + 1) + ' / ' + pad(sheets.length) + '</span></td></tr></table>',
    '<table class="fields" role="presentation"><tr>' + fields.map(f => '<td>' + f + '<span class="rule">&nbsp;</span></td>').join('') + '</tr></table>',
    i ? '' : stats,
    '<p class="scope"><strong>' + qualityLabel + ' &nbsp; / &nbsp; ' + scope + '</strong><br>' + limits + '</p></header>',
    i ? '' : warning,
    '<table class="list"><thead><tr>' + ['number', 'page', 'page', 'number', 'status', 'manual'].map((c, j) =>
      '<th scope="col" class="' + c + '">' + head[j] + '</th>').join('') + '</tr></thead>',
    '<tbody>' + group.map(row).join('\n') + '</tbody></table>',
    '<footer><p>' + t('逐项人工复核后再打勾。印刷验收另需核查实物样张。',
      'Tick each box after manual review. Print approval requires a separate check of a physical sample.') + '</p>',
    '<p class="notes">' + t('修订记录', 'Corrections') + '</p></footer></article>',
  ].join('\n')).join('\n')
  return '<!doctype html>\n<html lang="' + t('zh-Hans', 'en') + '"><head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>QRKiln Proof | ' + title + '</title><style>' + styles + '</style></head>\n<body>' + html + '</body></html>\n'
}
