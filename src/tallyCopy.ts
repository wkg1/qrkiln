import {explain} from './proofCopy'
import type {T} from './proofCopy'
import {ProofFailure} from './proofCore'
import {BatchIssue} from './tallyJob'
import {TallyFailure} from './tallyTypes'
import type {TallyGroup,TallyStatus} from './tallyTypes'

export function groupStatus(s:TallyStatus,t:T){
  return {
    match:t('相符','Matched'),short:t('少印','Short'),over:t('多印','Over'),
    missing:t('未读到','Missing'),unexpected:t('清单外','Unlisted'),
    unsupported:t('需辨认','Uncertain'),unique:t('单次','Once'),repeat:t('重复','Repeated'),
  }[s]
}
export function fineGroup(g:TallyGroup){return g.status==='match'||g.status==='unique'}
export function issueCopy(e:unknown,t:T){
  if(e instanceof TallyFailure){
    const prefix=e.row?t('数据第 '+e.row+' 行 · ','Data row '+e.row+' · '):''
    return prefix+({
      size:t('清单不能超过 2 MiB。','Keep the list under 2 MiB.'),
      encoding:t('请保存为 UTF-8 编码的 CSV 或 TSV。','Save your CSV or TSV as UTF-8.'),
      empty:t('请添加表头 code,qty 和至少一行数据。','Use the header code,qty and at least one data row.'),
      header:t('请用 code,qty 或仅 code 作表头。','Use code,qty or just code as the header.'),
      columns:t('请核对列数，含逗号的字段要加双引号。','Check the columns. Quote fields containing commas.'),
      csv:t('请检查引号、空行及分隔符。','Check quotes, blank rows and separators.'),
      quantity:t('数量请用不带前导零的正整数。','Quantities must be whole numbers above zero with no leading zeros.'),
      code:t('条码不能为空、带有隐形字符或首尾空白。上限 512 个 UTF-8 字节。','Use 1–512 UTF-8 bytes per code. Check for hidden characters or spaces at either end.'),
      duplicate:t('与第 '+e.previous+' 行重复。相同条码合并后在数量列写总数。','Same code as row '+e.previous+'. Use one row per code with its total quantity.'),
      limit:t('清单合计最多 10,000 枚。','The order can total up to 10,000 units.'),
      files:t('一次可放入 1 至 50 份 PDF。','Select 1–50 PDFs at a time.'),
      pages:t('整批不能超过 2,000 页。请拆单。','Split this batch. The limit is 2,000 pages.'),
      reads:t('整批读数超过 10,000 枚。请拆单。','More than 10,000 reads. Split this batch.'),
      input:t('文件数据不完整，请重新选择。','Incomplete data. Please choose the files again.'),
    })[e.code]
  }
  if(e instanceof BatchIssue)return ({
    duplicateFile:t('存在同名 PDF。请检查是否重复选择，或先改名。','Duplicate filename. Remove the copy or rename one PDF.'),
    notPdf:t('此处只能放 PDF。CSV 清单请用下方入口。','Use only PDFs here. Add the CSV in the order field.'),
    tooLarge:t('每份 PDF 需有内容且不超过 64 MiB。','Each PDF must be nonempty and no larger than 64 MiB.'),
    totalBytes:t('全部 PDF 合计最多 256 MiB。','Keep all PDFs together below 256 MiB.'),
    invalidFile:t('读取失败，请检查本地文件。','Could not read the file. Check your local copy.'),
    select:t('请先选择 PDF。','Choose a PDF first.'),
  })[e.code]
  if(e instanceof ProofFailure&&e.code==='tooManyCodes')return t('超过单页 500 枚或单份 2,000 枚的上限。','Over 500 codes on a page or 2,000 in one PDF.')
  return explain(e,t)
}
