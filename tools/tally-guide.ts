import {funding,repo,type Language} from '../src/locale'

const base='https://wkg1.github.io/qrkiln/workshop/'

/** Public, script-free case study. The numbers on the left in the viewer are
 * the known printed captions from the sample artwork, never OCR output. */
export function tallyGuide(lang:Language,version:string){
  const zh=lang==='zh',t=(a:string,b:string)=>zh?a:b
  const name=t('tally-zh.html','tally.html')
  const open='../proof.html?lang='+lang+'&amp;mode=tally&amp;from=workshop'
  const offline=repo+'/releases/download/v'+version+'/QRKiln-'+version+'-proof.html'
  const kit=repo+'/releases/download/v'+version+'/QRKiln-'+version+'-tally.zip'
  const cli=repo+'/blob/v'+version+'/docs/tally-cli'+t('.zh-CN','')+'.md'
  const stock=t('zh-CN','en')
  const title=t('批量核对 PDF 条码数量，跨文件查重、查漏','Count barcodes across PDFs and check quantities against a CSV')
  const summary=t('免费离线检查最多 50 份 PDF。按订量核对 Code 128、EAN-13、QR 或 Data Matrix，定位重复条码，导出不含码值的交接单。附 12 张票和 100 枚仓储标签示例。','Find duplicate, missing and extra barcodes across up to 50 PDFs. Try 12 tickets or 100 stock labels. Check Code 128, EAN-13, QR or Data Matrix offline for free.')
  const items=[
    ['02','A','000482','000482',t('编号相符。问题出在下一份 PDF 也用了它。','This ticket is correct. The next PDF uses its number again.')],
    ['07','B','000487','000482',t('和第 2 张重复了。入场核销时，两张票会读成同一个编号。','A duplicate of ticket 02. Both would scan as the same ID at the door.')],
    ['11','C','000491','000493',t('读到了清单以外的编号。只查重复会错过这张票。','This number is absent from the order. A duplicates-only check would miss it.')]
  ]
  const display=(code:string)=>'<b>'+code.slice(0,4)+'<em>'+code.slice(4)+'</em></b>'
  const links=(prefix:string,files:string[][])=>files.map(([f,label])=>
    '<a href="'+prefix+f+'"><span>'+label+'</span><small>'+f.split('.').at(-1)!.toUpperCase()+' ↗</small></a>').join('\n')
  const docs=[
    ['order.csv',t('订量清单','Order list')],['sheet-a.pdf',t('A 稿  ·  01–04','Sheet A  ·  01–04')],
    ['sheet-b.pdf',t('B 稿  ·  05–08','Sheet B  ·  05–08')],['sheet-c.pdf',t('C 稿  ·  09–12','Sheet C  ·  09–12')],
    ['fixed-b.pdf',t('B 稿修正版','Corrected B')],['fixed-c.pdf',t('C 稿修正版','Corrected C')],
    ['review-'+lang+'.html',t('原稿交接单','First check')],['review.csv',t('原稿逐项记录','Read locations')],
    ['matched-'+lang+'.html',t('修正版交接单','Second check')],['matched.csv',t('修正版逐项记录','Corrected reads')]
  ]
  const parts=[
    ['order.csv',t('六个货号的订量','Six-SKU order')],['sheet-a.pdf',t('A 稿  ·  50 枚','Sheet A  ·  50')],
    ['sheet-b.pdf',t('B 稿  ·  50 枚','Sheet B  ·  50')],['fixed-b.pdf',t('B 稿修正版','Corrected B')],
    ['first.'+stock+'.html',t('原稿交接单','First check')],['first.csv',t('原稿逐项记录','Read locations')],
    ['fixed.'+stock+'.html',t('修正版交接单','Second check')],['fixed.csv',t('修正版逐项记录','Corrected reads')]
  ]
  return `<!doctype html>
<html lang="${t('zh-CN','en')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>${title} · QRKiln Proof</title>
  <meta name="description" content="${summary}">
  <link rel="canonical" href="${base+name}">
  <link rel="alternate" hreflang="en" href="${base}tally.html">
  <link rel="alternate" hreflang="zh-CN" href="${base}tally-zh.html">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${summary}">
  <meta property="og:image" content="${base}stock-labels.png">
  <meta property="og:image:alt" content="${t('两张仓储标签稿的数量核对','Quantity check for two sheets of warehouse labels')}">
  <link rel="icon" href="icon.svg">
  <link rel="stylesheet" href="workshop.css">
  <link rel="stylesheet" href="tally.css">
</head>
<body class="count-guide">
<header><div class="wrap">
  <a class="brand" href="${t('zh.html','index.html')}"><img width="36" height="36" alt="" src="icon.svg">QRKiln</a>
  <nav><a href="#stock">${t('仓储标签','Stock labels')}</a><a href="#tickets">${t('下载样稿','Samples')}</a>
    <a href="${t('tally.html','tally-zh.html')}" lang="${t('en','zh-CN')}">${t('English','简体中文')}</a>
    <a class="compact" href="${open}">${t('批量对账','Open Proof')} →</a>
  </nav>
</div></header>
<main>
<section class="c-lead"><div class="wrap c-columns">
  <div class="c-copy">
    <div class="eyebrow"><i></i>${t('印前核对　/　批量对账','QRKILN PROOF  /  BATCH COUNTS')}</div>
    <h1>${t('12 张票都能扫。<br>哪两张会撞号？','12 tickets scan.<br>Two share an ID.')}</h1>
    <p>${t('票号从 000481 排到 000492，看起来一张不少。把三份 PDF 里的条码与订量清单逐项比对，找到重号和漏号。','The printed numbers run from 000481 to 000492. Check the barcodes across three PDFs against the order list to find what the captions hide.')}</p>
    <div class="buttons">
      <a class="primary" href="${open}">${t('试查十二张票','Check the tickets')} <b>→</b></a>
      <a class="under" href="${offline}">${t('下载离线版','Get offline file')} ↗</a>
    </div>
    <p class="c-fine">${t('免费，无需登录。在线请用示例，客户文件请在离线版处理。','Free, no sign-in. Use samples online and the offline file for client work.')}</p>
  </div>
  <fieldset class="c-case">
    <legend>${t('选择票样，比较票面号码与条码读数','Choose a ticket to compare the printed number with its barcode')}</legend>
    <div class="c-strip"><span>SEAFOLD</span><span>CODE 128</span></div>
    ${items.map(([id,sheet])=>'<input type="radio" name="ticket" id="t'+id+'"'+(id==='07'?' checked':'')+'><label for="t'+id+'">'+t(sheet+' 稿 · 第 '+id+' 张',sheet+' · Ticket '+id)+'</label>').join('\n    ')}
    ${items.map(([id,sheet,caption,read,why])=>'<figure class="c-t'+id+'">'+
      '<img width="1290" height="361" src="tally-ticket-'+id+'.png" alt="'+t(sheet+' 稿第 '+id+' 张样票，灯塔、夕阳和条形码','Ticket '+id+' on sheet '+sheet+', with lighthouse artwork and a barcode')+'">'+
      '<figcaption><div><span>'+t('票面印字','Printed number')+'</span>'+display(caption)+'</div><span class="c-op">'+(read===caption?'=':'≠')+'</span>'+
      '<div><span>'+t('条码读数','Barcode data')+'</span>'+display(read)+'</div><p>'+why+'</p></figcaption></figure>').join('\n    ')}
  </fieldset>
</div></section>
<section class="wrap c-job" id="tickets">
  <div class="c-notes">
    <div class="eyebrow"><i></i>01 &nbsp; / &nbsp; ${t('单号单票','ONE OF EACH')}</div>
    <h2>${t('读到 12 枚，仍少了两个号','12 reads, two IDs missing')}</h2>
    <p>${t('选中 000482，点「下一处」定位到 B 稿第 3 张。再看 C 稿，第 11 张读出了清单外的 000493。因此，清单里的 000487 和 000491 都没有读到。','Select 000482 and choose Next occurrence to jump to the third ticket on sheet B. On sheet C, ticket 11 reads 000493, outside the order. Neither 000487 nor 000491 was found.')}</p>
    <p>${t('保留 A，换上修正的 B 和 C，再核对一次。交接单列出清单行号和位置，省略文件名、票面图和码值。','Keep A and replace B and C with their corrected PDFs. Run a second check. The handoff gives order rows and locations without filenames, artwork or raw codes.')}</p>
    <div class="c-more"><a class="under" href="${kit}">${t('打包下载工具和两组样稿','Tool + both samples (ZIP)')} ↓</a>
      <a class="under" href="tally-review-${lang}.html">${t('看交接单','View handoff')} ↗</a></div>
  </div>
  <div class="c-files">${links('tally-',docs)}</div>
</section>
<section class="c-stock" id="stock"><div class="wrap c-job">
  <div class="c-notes">
    <div class="eyebrow"><i></i>02 &nbsp; / &nbsp; ${t('同一货号，多枚标签','MULTIPLE COPIES PER SKU')}</div>
    <h2>${t('正好 100 枚标签，<br>一种货号少一枚','100 labels, one hex nut label short')}</h2>
    <p>${t('两张 PDF 各有 50 枚仓储标签。用 Code 128 和订量表核对，六角螺母应印 18 枚，读到 17 枚。蝶形螺母应印 20 枚，读到 21 枚。','Each PDF has 50 stock labels. Select Code 128 and use the order list. The count for hex nuts is 17 of 18, while wing nuts come in at 21 of 20.')}</p>
    <p>${t('示例中，B 稿第 4 行第 5 列用错了货号。程序列出每枚的读数位置，具体该换哪枚需参考排版单。只查重复无法核对多份订量。','The sample has the wrong SKU in row 4, column 5 of B. Proof lists the reads. Use the layout plan to identify which copy to replace. Repeats alone cannot check quantities.')}</p>
    <a class="under" href="${open}&amp;sample=stock">${t('试查一百枚仓储标签','Try the 100-label job')} →</a>
  </div>
  <div>
    <a href="stock-sheet-b.pdf"><img loading="lazy" src="stock-labels.png" width="1200" height="630" alt="${t('六种零件标签的对账样张','Six types of parts labels and order counts')}"></a>
    <div class="c-files">${links('stock-',parts)}</div>
  </div>
</div></section>
<section class="wrap c-limit">
  <h2>${t('换上自己的稿件','Check your own files')}</h2>
  <div class="c-directions">
    <h3>${t('01　选一种码制','01　Choose one format')}</h3>
    <p>${t('下载离线版，选择「批量对账」。一次核对一种码制，支持 Code 128、EAN-13、QR 和 Data Matrix。最多 50 份 PDF，共 256 MiB、2,000 页、10,000 个读数。','Open the offline file and select Batch counts. Choose Code 128, EAN-13, QR or Data Matrix. A batch holds up to 50 PDFs, 256 MiB, 2,000 pages and 10,000 reads.')}</p>
    <h3>${t('02　按文本保存编号','02　Preserve leading zeros')}</h3>
    <p>${t('清单用 UTF-8 CSV 或 TSV，表头为 code,qty。每个码一行，填入合计数量。每种各一枚时只需 code 列。没有清单可跨文件查重，无法判断漏号。','Save a UTF-8 CSV or TSV with code,qty as the header. Use one row per ID and enter its total. A single code column means one of each. Without a list, Proof can only check for repeats.')}</p>
    <h3>${t('03　看原稿，扫纸样','03　Inspect a physical proof')}</h3>
    <p>${t('按可见整页解码，裁切线外的码也可能计入。小码或相连的条纹可能漏读。程序不识别票面文字，不访问网址，也不判断实物库存或印刷等级。上方票面数字取自示例设计稿。','The visible page may include trim waste. Tiny or touching symbols can be missed. Proof does not read captions, open links, count physical stock or grade print quality. The printed numbers above come from the sample design.')}</p>
    <div class="c-more"><a class="under" href="${t('compare-zh.html','compare.html')}">${t('核对二维码位置','Compare QR positions')} →</a><a class="under" href="${cli}">${t('批处理命令行','Command-line guide')} ↗</a></div>
  </div>
</section>
</main>
<footer><div class="wrap"><div>
  <h2>${t('省下了一次重印？','Caught an error before print?')}</h2>
  <p>${t('工具和导出都免费。可在 Royalty 选择一次性 5 美元或自定金额，支持项目贡献者。平台另收手续费，请先核对总额。','All checks and exports are free. A one-time $5 contribution or an amount you choose goes to the project’s contributor pool on Royalty. The platform adds a fee. Check the total before paying.')}</p></div>
  <a class="primary" href="${funding}">${t('自愿支持码窑','Support QRKiln')} ↗</a></div>
  <div class="wrap fine"><span>QRKiln Proof ${version}</span><a href="notices.txt">${t('许可','Licenses')}</a><a href="${repo}">GitHub ↗</a></div></footer>
</body>
</html>`
}
