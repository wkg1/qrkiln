import {ProofCompareError} from './proofCompare'
import type {CompareStatus,CompareErrorCode} from './proofCompare'
import {ProofFailure} from './proofCore'
import type {ProofFault} from './proofCore'

export type T=(zh:string,en:string)=>string

export function reason(s:CompareStatus,t:T){
  return {
    match:t('相符','Matched'),wrong_page:t('错页','Wrong page'),missing:t('未读到','Missing'),
    out_of_range:t('页码越界','Outside PDF'),duplicate:t('重复码','Duplicate'),
    extra:t('清单外','Unexpected'),non_url:t('无法比对','Unsupported')
  }[s]
}

export function describe(s:CompareStatus,t:T){
  return {
    match:t('读到的内容和清单一致。','The decoded URL matches this row.'),
    wrong_page:t('这个网址印在了另一页。请核对两页的配图。','The URL was found on a different page. Compare the two layouts.'),
    missing:t('没有读到这一条。可能漏放、损坏或尺寸过小。','No matching read. Check for missing artwork, damage or small print.'),
    out_of_range:t('清单所写的页码超过了这份 PDF 的总页数。','The requested page is past the end of this PDF.'),
    duplicate:t('这个网址的出现次数多于清单要求。','This URL appears more often than requested.'),
    extra:t('这个网址不在清单里。请核对它是否应当保留。','This URL is absent from the list. Confirm whether to keep it.'),
    non_url:t('读到了不支持的内容，例如文字、复杂分段码或超长网址。原文已隐藏。','This code contains unsupported data, such as plain text, a long URL or a message in parts. Its contents are hidden.')
  }[s]
}

export function explain(e:unknown,t:T){
  const fallback=t('没有完成核对。请换用本地文件重新尝试。','Check incomplete. Try a local file again.')
  if(e instanceof ProofCompareError){
    const cases:Partial<Record<CompareErrorCode,string>>={
      size:t('清单不能超过 256 KiB。','The list must be 256 KiB or smaller.'),
      empty:t('清单至少要有一条网址。','Add at least one URL.'),
      limit:t('清单最多可有 100 行数据。','Use no more than 100 data rows.'),
      csv:t('请检查分隔符和双引号。','Check the delimiters and quotation marks.'),
      header:t('可用表头 page,url,label 或 url,label。','Use the header page,url,label or url,label.'),
      columns:t('列数不一致。含逗号的单元格要加双引号。','Check column counts. Quote cells containing commas.'),
      url:t('请填写完整的 http 或 https 网址，不含空格和账号密码。','Enter a full HTTP or HTTPS URL without spaces or embedded credentials.'),
      page:t('页码请用 1 至 500 的整数，不要留空或补零。','Use page numbers 1–500 without blanks or leading zeros.'),
      long:t('网址不能超过 512 个 UTF-8 字节。','URLs can be up to 512 UTF-8 bytes long.'),
      label:t('标题最多 96 字符，不能换行。','Use a single-line label of up to 96 characters.'),
      formula:t('移除公式和开头的特殊符号。','Remove formulas and spreadsheet formula prefixes.'),
      index:t('Press 索引已改动，请只保留 page、url、label 列或用原始索引。','Use the original Press index, or keep just page, url and label.'),
      encoding:t('请从表格软件导出 UTF-8 CSV。','Export the table as a UTF-8 CSV.')
    }
    return (e.row?t('数据行 '+e.row+' · ','Data row '+e.row+' · '):'')+(cases[e.code]||fallback)
  }
  if(e instanceof ProofFailure){
    const cases:Record<ProofFault,string>={
      pdfSize:t('PDF 需有内容且不超过 64 MiB。','Choose a nonempty PDF up to 64 MiB.'),
      badPdf:t('无法解析 PDF，请从排版软件重新导出。','Cannot read this PDF. Try exporting it again.'),
      locked:t('这份 PDF 有密码。请提供你有权使用的无密码副本。','This PDF needs a password. Choose an authorized copy without password protection.'),
      geometry:t('页面尺寸超出读取范围。请先拆分超长页。','Page dimensions exceed the reader limits. Split oversized pages first.'),
      render:t('这一页未能完整渲染。请将页面扁平化后再试。','Could not render the page. Try flattening the document first.'),
      tooManyPages:t('每份 PDF 最多 500 页。','The limit is 500 PDF pages.'),
      tooManyCodes:t('读取到超过 500 个码。请分段核对。','More than 500 symbols found. Split the job first.'),
      unsupported:t('请使用支持 WebAssembly 和 Worker 的新版桌面浏览器。','Use a current desktop browser with WebAssembly and workers enabled.'),
      decoder:t('未能启动或完成扫码，请用新版桌面浏览器重试。','The QR reader could not finish. Try a current desktop browser.'),
      timeout:t('本页处理超时，请简化文档后重试。','This page timed out. Try a simpler export.'),
      aborted:t('核对已取消。','Check cancelled.')
    }
    return (e.page?t('第 '+e.page+' 页 · ','Page '+e.page+' · '):'')+cases[e.code]
  }
  return fallback
}
