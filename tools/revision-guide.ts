import {funding,repo,type Language} from '../src/locale'

const base='https://wkg1.github.io/qrkiln/workshop/'

/** A script-free case study. Both 1200 px views come from real PDF renders. */
export function revisionGuide(lang:Language,version:string){
  const zh=lang==='zh',t=(a:string,b:string)=>zh?a:b
  const name=t('compare-zh.html','compare.html')
  const open='../proof.html?lang='+lang+'&amp;mode=compare&amp;from=workshop'
  const list='../proof.html?lang='+lang+'&amp;from=workshop'
  const offline=repo+'/releases/download/v'+version+'/QRKiln-'+version+'-proof.html'
  const title=t('对比两份 PDF 的二维码和位置，查出标签换码与移位','Compare QR codes in two PDFs by content and position')
  const summary=t('用签样核对修订稿，发现同一页的标签换码、移位、漏码和新增码。含六款茶标 PDF、可打印复核表和可离线使用的免费工具。','Check a reprint against an approved label sheet. Find swapped, shifted, missing and new QR codes with a free offline tool and export a printable review.')
  const editions=[
    {id:'approved',label:t('签样','Approved')},
    {id:'reprint',label:t('重印稿','Reprint')},
    {id:'spots',label:t('标出差异','Reveal changes')}
  ]
  const changes=[
    ['02','Ember Tor','02','05',t('内容变了','Changed')],
    ['05','Goldwing','05','02',t('内容变了','Changed')],
    ['06','Blue Tarn','06','06',t('左移 6 mm','6 mm left')]
  ]
  const example=(i:number)=>'<code>…/tea/'+i.toString().padStart(2,'0')+'</code>'
  const status=(s:string)=>'<span class="r-change">'+s+'</span>'
  return `<!doctype html>
<html lang="${t('zh-CN','en')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>${title} · QRKiln Proof</title>
  <meta name="description" content="${summary}">
  <link rel="canonical" href="${base+name}">
  <link rel="alternate" hreflang="en" href="${base}compare.html">
  <link rel="alternate" hreflang="zh-CN" href="${base}compare-zh.html">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${summary}">
  <meta property="og:image" content="${base}revision-reprint.png">
  <meta property="og:image:alt" content="${t('山地茶六款包装标签拼在一页 A4 上','Six mountain tea labels on one A4 sheet')}">
  <link rel="icon" href="icon.svg">
  <link rel="stylesheet" href="workshop.css">
  <link rel="stylesheet" href="compare.css">
</head>
<body class="label-guide">
<header><div class="wrap">
  <a class="brand" href="${t('zh.html','index.html')}"><img width="36" height="36" alt="" src="icon.svg">QRKiln</a>
  <nav><a href="#samples">${t('下载样稿','Sample files')}</a><a href="${t('compare.html','compare-zh.html')}" lang="${t('en','zh-CN')}">${t('English','简体中文')}</a>
    <a class="compact" href="${open}">${t('打开工具','Open Proof')} →</a>
  </nav>
</div></header>
<main>
  <section class="wrap r-lead">
    <div>
      <div class="eyebrow"><i></i>${t('印前检查　/　包装再版','QRKILN PROOF  /  LABEL REPRINTS')}</div>
      <h1>${t('六个码都能扫，<br>哪几处印错了？','All six codes scan.<br>Which labels are wrong?')}</h1>
      <p>${t('六款茶标排在同一页。两个码互换了，还有一个偏离了原位。把重印稿和签样放在一起，核对每个码的内容和位置。','Two QR codes have traded places on this sheet of tea labels. A third has shifted. Compare the reprint with the approved PDF to find all three changes.')}</p>
      <div class="buttons"><a class="primary" href="${open}">${t('试查两份 PDF','Compare sample PDFs')} <b>→</b></a>
        <a class="under" href="${offline}">${t('下载离线版','Get offline edition')} ↗</a></div>
      <p class="r-small">${t('无需登录，免费使用。在线体验请用虚构茶标，客户文件请在离线版打开。','Free with no sign-in. Use this fictional example online. For client work, open the downloaded file offline.')}</p>
    </div>
    <figure class="r-figure">
      <fieldset>
        <legend>${t('选择要看的样稿','Select a view of the label sheet')}</legend>
        ${editions.map(({id,label})=>'<input type="radio" name="edition" id="'+id+'"'+(id==='reprint'?' checked':'')+'><label for="'+id+'">'+label+'</label>').join('\n        ')}
        <div class="r-board">
          <img class="sheet-a" src="revision-labels.png" width="1200" height="1698" alt="${t('签样，六个二维码都对齐在每款茶标的右下方','Approved sheet with a QR code at the lower right of each label')}">
          <img class="sheet-b" src="revision-reprint.png" width="1200" height="1698" alt="${t('重印稿，02 和 05 内容互换，06 的码向左移动','Reprint with the data swapped on labels 02 and 05, and the code on 06 shifted left')}">
          <div class="r-markers" aria-hidden="true">${[[182,81,'02'],[86,267,'05'],[176,267,'06']].map(([x,y,n])=>'<i style="left:'+Number(x)*100/210+'%;top:'+Number(y)*100/297+'%"><b>'+n+'</b></i>').join('')}</div>
        </div>
      </fieldset>
      <figcaption><span>YAROFELL &nbsp; / &nbsp; A4</span><a href="#results">${t('看读码结果','See the reads')} ↓</a></figcaption>
    </figure>
  </section>
  <section id="results" class="wrap r-data">
    <div>
      <div class="kicker">01 &nbsp; / &nbsp; ${t('对码结果','THE READS')}</div>
      <h2>${t('两处换码，一处移位','Two changed codes and a 6 mm shift')}</h2>
      <p>${t('两版的六个网址都在第 1 页。只核对网址和次数，就会漏掉 02 红茶与 05 黄茶之间的换码。表中列出示例网址的末尾。','Both PDFs have the same six URLs on page one. Matching counts alone would miss a black tea label pointing to yellow tea. The table shows the end of each example URL.')}</p>
    </div>
    <div><table>
      <thead><tr><th>${t('茶标','Label')}</th><th>${t('签样','Approved')}</th><th>${t('重印稿','Reprint')}</th><th>${t('结果','Finding')}</th></tr></thead>
      <tbody>${changes.map(([n,tea,a,b,result])=>'<tr><th scope="row"><b>'+n+'</b><span>'+tea+'</span></th><td>'+example(Number(a))+'</td><td>'+example(Number(b))+'</td><td>'+status(result)+'</td></tr>').join('')}</tbody>
    </table>
    <p class="r-small">${t('06 茶标的码中心原本距左边 182 mm，重印稿里变成了 176 mm。表内为设计值，检测时按像素估算。01、03、04 相符。','Label 06 moves from 182 to 176 mm from the left. These are design values. Actual reads are estimated from pixels. Labels 01, 03 and 04 match.')}</p></div>
  </section>
  <section class="wrap r-pack" id="samples">
    <div>
      <div class="kicker">02 &nbsp; / &nbsp; ${t('样稿和报告','SAMPLE FILES')}</div>
      <h2>${t('把修正版也查一遍','Check the correction')}</h2>
      <p>${t('打开两稿比对，选择「比对六款茶标」。点击某一项，再选「看细节」。报告中的 A 和 B 编号按各自的扫描顺序排列。最后点「再核对修正版示例」，六个读数应全部相符。','Open the comparison and select Check six labels. Select a row, then Detail. A and B numbers follow scan order within each document. Check the corrected sample to confirm all six reads match.')}</p>
      <div class="buttons"><a class="primary" href="${open}">${t('试查两份 PDF','Compare sample PDFs')} →</a></div>
    </div>
    <div class="r-files">
      ${[['approved.pdf',t('签样','Approved sheet')],['reprint.pdf',t('带错重印稿','Reprint with changes')],['corrected.pdf',t('修正版','Corrected sheet')],['comparison-'+lang+'.html',t('可打印交接单','Printable handoff')],['comparison.csv',t('逐项报告','Detailed findings')]].map(([file,label])=>'<a href="revision-'+file+'"><span>'+label+'</span><small>'+file.split('.').at(-1)!.toUpperCase()+' ↗</small></a>').join('\n      ')}
    </div>
  </section>
  <section class="wrap r-notes">
    <h2>${t('正式交印前','Before the print run')}</h2>
    <div>
      <p>${t('每份文件上限 64 MiB、500 页、500 个读数。默认中心容差为 1 mm。对照完整内容和相对于页面左上角的坐标，另查页数与页面尺寸。两种报告均不含原文。','Each PDF can have up to 500 pages and 500 reads, up to 64 MiB. Proof compares decoded data and centers from the top left, with a 1 mm default tolerance. It flags page count and size changes. Reports omit code contents.')}</p>
      <p>${t('两边都漏读或本来就错的码可能无法发现。程序不打开网址，也不检验包装的其他图文。请先核准签样、核实目标内容，再试印实扫。','A mistake or missed read common to both files can go unnoticed. Links stay closed and other artwork is unchecked. Verify the original, check each destination and scan a test print.')}</p>
      <p><a class="under" href="${t('tally-zh.html','tally.html')}">${t('跨文件核对条码数量','Check quantities across PDFs')} →</a></p>
      <a class="under" href="${list}">${t('只有一份稿？用清单查页码','Only one PDF? Check against a list')} →</a>
    </div>
  </section>
</main>
<footer><div class="wrap"><div>
  <h2>${t('少重印了一批标签？','Saved a reprint?')}</h2>
  <p>${t('检查和报告都免费。可在 Royalty 选择一次性 5 美元或自定金额，支持项目贡献者。平台另收手续费，请先核对总额。','Every check and report is free. To support the contributors, you can choose $5 one time or another amount on Royalty. The platform adds a fee. Check the total before paying.')}</p></div>
  <a class="primary" href="${funding}">${t('自愿支持码窑','Support QRKiln')} ↗</a></div>
  <div class="wrap fine"><span>QRKiln Proof ${version}</span><a href="notices.txt">${t('许可','Licenses')}</a><a href="${repo}">GitHub ↗</a></div></footer>
</body>
</html>`
}
