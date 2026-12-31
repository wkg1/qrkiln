import {useState} from 'preact/hooks'
import {ArrowDownToLine,ArrowUpRight,Check,FileSpreadsheet,FileText,Printer,X} from 'lucide-preact'
import type {T} from './proofCopy'
import {LicenseLinks,Panel,ProofSupport,csvBlob,save} from './proofShared'
import {parseTallyList} from './tallyCore'
import {issueCopy} from './tallyCopy'
import {tallySheet,tallyCsv} from './tallyReport'
import {fileId,ticketKit} from './tallyJob'
import type {BatchAudit,Job,Options} from './tallyJob'

type Base={t:T;close:()=>void}
export function Guide({t,close}:Base){
  return <Panel t={t} title={t('整批条码核对','Batch barcode counts')} close={close}>
    <div class="instructions tk-guide">
      <h3>{t('一批只查一种码制','Check one format per batch')}</h3>
      <p>{t('多选同批 PDF。选择订单上的条码类型，其他码制会被忽略。按整个可见页面统计，可能包含裁切线外的码。请按成品范围裁好再查。只查条纹或方码里实际写入的内容，不读取条码下方的印刷文字，不校验链接、业务数据或印刷等级。',
        'Select PDFs from one job and the code type to count. Other formats are ignored. The full visible page can include trim waste. Crop to the intended area first. Only the encoded data is read. Printed captions, destinations, business rules and print grades are outside this check.')}</p>
      <h3>{t('对数量，还是只查重','Order counts or repeats')}</h3>
      <p>{t('对照订量时，使用 UTF-8 CSV 或 TSV。每个码只写一行，用数量列汇总份数。也能仅用 code 列，每条算一份。读取时保留零和大小写，表格软件中请先把编码列设为文本。只查重时，每个码都应只出现一次，找不到漏印的编号。',
        'Use a UTF-8 CSV or TSV. List each code once with its total quantity, or supply a code column alone for one copy each. Store codes as text to preserve leading zeros. Comparisons are case sensitive. The repeats-only check assumes one copy per code and cannot detect missing IDs.')}</p>
      <pre class="sample" dir="ltr">{'code,qty\n000481,1\n000482,3'}</pre>
      <p>{t('最多 50 份、合计 256 MiB、2,000 页、10,000 枚。每份上限 64 MiB、500 页、2,000 枚，每页上限 500 枚。清单上限 2 MiB。每一页都应有选中码制的可读内容，封面等空白页也会提示复核。',
        'Up to 50 PDFs, 256 MiB, 2,000 pages and 10,000 reads in total. Each PDF can have 64 MiB, 500 pages and 2,000 reads at most. Up to 500 reads per page and 2 MiB per list. Pages with no reads are flagged, including covers.')}</p>
      <h3>{t('实物仍需打样','Check a physical proof')}</h3>
      <p>{t('仅支持常规 UTF-8 文本，单码最多 512 字节。请勿用来审核 GS1、结构化分段、二进制或附加码。EAN-13 只比对 13 位主码。UPC-A 可能按前置零的 13 位码读出。单页未检出、码间空隙不足、图层或低分辨率均可能影响计数。相接的同款一维码可能被读成一枚。请预留完整空白区，并以实际尺寸试印抽扫。',
        'Use plain UTF-8 text up to 512 bytes per code. Exclude GS1, structured append, binary or add-on data. EAN-13 checks the 13 primary digits. UPC-A can read as 13 digits with a leading zero. Layers, gaps and resolution can change counts. Touching copies of identical bars can merge into one. Leave clear spaces and scan physical proofs at actual size.')}</p>
      <p>{t('批量模式常规按 216 ppi、精细按 288 ppi 渲染。每页以约 920 万像素、长边 6,000 像素为上限。超限会降低分辨率并提示复核。清单只核对整批数量，不能查出同批两张图互换。分配到指定位置的二维码请用「对比两份 PDF」。',
        'Batch counts target 216 ppi or 288 ppi with Fine. Large pages are capped at about 9.2 MP and 6,000 pixels on a side. Reduced pages need review. Counts alone cannot catch swaps that preserve totals. Use Compare PDFs to check QR positions.')}</p>
      <h3>{t('用十二张票练习','Try twelve tickets')}</h3>
      <p>{t('把 sheet-a、sheet-b、sheet-c 与 order.csv 一并核对。再保留 a，把 b、c 换为两份 fixed 文件。不要把两版混在一起。',
        'Check sheet-a, sheet-b and sheet-c against order.csv. Keep sheet-a and replace b and c with their fixed copies for the second check. Keep the two editions separate.')}</p>
      <button class="secondary" onClick={()=>save(ticketKit(),'QRKiln-Seafold.zip')}><ArrowDownToLine/>{t('下载五份示例和清单','Get the PDFs and order list')}</button>
      <h3>{t('试查一百枚标签','Check 100 labels')}</h3>
      <p>{t('选择「示例 · 百枚标签」，核对两个文件中六种货号的订量。示例排版单要求 B-20 是六角螺母。对照前后两份 B 稿。',
        'Select 100 labels. Use the order list for six SKUs on two sheets. The sample plan calls for a hex nut at B-20. Compare the two versions of B.')}</p>
      <button class="secondary" onClick={()=>save(ticketKit(true),'QRKiln-Rivetmere.zip')}><ArrowDownToLine/>{t('下载仓储标签和清单','Get stock labels and order')}</button>
      <p><a class="text" href="https://github.com/wkg1/qrkiln/tree/main/examples/tally" target="_blank" rel="noopener noreferrer">{t('查看样单与命令行说明','Samples and command line')}<ArrowUpRight/></a></p>
      <ProofSupport t={t}/><LicenseLinks t={t}/>
    </div>
  </Panel>
}

export function ListEdit({t,close,job,apply}:Base&{job:Job;apply:(csv:string)=>void}){
  const [draft,setDraft]=useState(job.sample?'':job.csv)
  const [failure,setFailure]=useState<unknown>(null)
  function accept(){
    try{parseTallyList(draft);apply(draft)}catch(e){setFailure(e)}
  }
  return <Panel t={t} close={close} title={t('粘贴订量清单','Paste an order list')}>
    <div class="instructions">
      <p>{t('每行一个码，列名为 code,qty 或 编码,数量。可直接从表格粘贴含表头的两列。单列 code 表示每码一份。请保留前导零。',
        'Paste a table with the header code,qty. Use one row per code with its quantity. A code column alone means one copy each. Preserve leading zeros.')}</p>
      {job.sample&&<p class="flag">{t('使用自己的清单会清空示例文件。','Your own list clears the sample PDFs.')}</p>}
      <textarea rows={9} dir="ltr" autoComplete="off" spellcheck={false} aria-label={t('清单内容','Order data')}
        value={draft} placeholder={'code,qty\n000481,1\n000482,2'} onInput={e=>{setDraft(e.currentTarget.value);setFailure(null)}}/>
      {failure!=null&&<p class="error" role="alert">{issueCopy(failure,t)}</p>}
      <button class="primary" onClick={accept}><Check/>{t('使用这份清单','Use this list')}</button>
    </div>
  </Panel>
}

export function FileList({t,close,job,audit,view,remove,current}:Base&{
  job:Job;audit:BatchAudit|null;view:(file:number,page:number)=>void;remove:(file:number)=>void;current:number
}){
  return <Panel t={t} close={close} title={t('文件与页码','Files and pages')}>
    <div class="instructions">
      <p>{t('F01 对应交接单的文件 1。导出会省略文件名。请保留原始文件顺序。','F01 is file 1 on the report. Keep this file order. Exports omit filenames.')}</p>
      {job.files.map((pdf,i)=>{
        const f=audit?.check.files[i],e=audit?.errors[i]
        const warn=f?[...new Set([...f.empty,...f.limited])].sort((a,b)=>a-b):[]
        return <div class="tk-file" key={i}>
          <div>
            <button class="text" aria-current={current===i+1?'true':'false'} onClick={()=>view(i+1,1)}>
              <span>{fileId(i+1)}</span><bdi>{pdf.name}</bdi>
            </button>
            {!audit&&!job.sample&&<button class="icon" aria-label={t('移除文件 ','Remove file ')+fileId(i+1)} onClick={()=>remove(i+1)}><X/></button>}
          </div>
          {e?<p class="tk-alert">{issueCopy(e,t)}</p>:f?<small>{t(f.pages+' 页 · '+f.reads+' 个读数',f.pages+(f.pages===1?' page · ':' pages · ')+f.reads+(f.reads===1?' read':' reads'))}</small>:
            <small>{(pdf.size/1024/1024).toFixed(2)} MiB</small>}
          {!!f&&warn.length>0&&<div class="tk-flags">{warn.map(p=>
            <button key={p} onClick={()=>view(i+1,p)}>{t('第 '+p+' 页','p. '+p)} · {[
              f.empty.includes(p)?t('无读数','No reads'):'',
              f.limited.includes(p)?t('降采样','Reduced'):'',
            ].filter(Boolean).join(' / ')}</button>)}</div>}
        </div>
      })}
    </div>
  </Panel>
}

export function TallyExport({t,close,audit,opts,zh}:Base&{audit:BatchAudit;opts:Options;zh:boolean}){
  const [failed,setFailed]=useState(false)
  const c=audit.check
  function download(csv:boolean){
    setFailed(false)
    try{
      const name='QRKiln-Tally-'+(!c.complete?'partial':c.ok?'checked':'review')
      if(csv)save(csvBlob(tallyCsv(c,opts.format,opts.quality)),name+'.csv')
      else save(new Blob([tallySheet(c,opts.format,opts.quality,zh?'zh':'en')],{type:'text/html;charset=utf-8'}),name+(zh?'-zh':'-en')+'.html')
    }catch{setFailed(true)}
  }
  return <Panel t={t} title={t('导出核对单','Export report')} close={close}>
    <div class="instructions">
      {!c.complete&&<p class="flag">{t('有文件未读完。报告只含暂计结果。','This report is partial. One or more files could not be read.')}</p>}
      <p>{t('交接单列出全部文件和前 24 个异常组。逐项 CSV 保留清单行号和每个读数的位置。两者都省略文件名、页面图像和条码原文。','The handoff lists every file and the first 24 issue groups. The CSV includes order rows and every read location. Both omit filenames, artwork and raw codes.')}</p>
      <div class="tk-export">
        <button class="primary" onClick={()=>download(false)}><Printer/>{t('下载中文交接单','Download handoff')}<FileText/></button>
        <button class="secondary" onClick={()=>download(true)}><FileSpreadsheet/>{t('下载逐项 CSV','Download full CSV')}<ArrowDownToLine/></button>
      </div>
      {failed&&<p class="error" role="alert">{t('导出未完成，请重试。','Export failed. Try again.')}</p>}
      <p>{t('在浏览器打开 HTML，将打印设置中的页眉页脚关闭后可另存 PDF。请检查是否含目录路径。','Open the HTML in a browser to print or save a PDF. Disable print headers and footers to omit file paths.')}</p>
      <ProofSupport t={t}/>
    </div>
  </Panel>
}
