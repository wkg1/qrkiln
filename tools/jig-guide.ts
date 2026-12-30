import {funding,repo,type Language} from '../src/locale'

export function laserGuide(lang:Language,version:string,bounds:readonly number[]){
  const t=(zh:string,en:string)=>lang==='zh'?zh:en
  const base='https://wkg1.github.io/qrkiln/workshop/'
  const studio='../studio.html?template=jig&amp;lang='+lang+'&amp;from=workshop'
  const other=t('jig.html','jig-zh.html')
  const title=t('用 CSV 给激光夹具排二维码，20 件分三版雕刻','Batch QR codes from CSV for a laser jig, with fixed-slot SVGs')
  const description=t('九槽夹具放 20 块预切牌，分成 9、9、2 件。下载带坐标的 SVG、CSV、工位核对单，在电脑上回读每一个二维码。','Fill a nine-slot jig with 20 different QR labels. Download the SVGs, CSV maps and printable checklist. Check positions and scan data before engraving.')
  const slide=(n:number,a:number,b:number)=>{
    const start=String(a).padStart(3,'0'),end=String(b).padStart(3,'0')
    const caption=t('第 '+n+' 版 · '+(b-a+1)+' 件 · '+(8+a-b)+' 个空槽','Load '+n+' · '+(b-a+1)+' tags · '+(8+a-b)+' empty slots')
    return `<div class="jig-slide jig-slide-${n}">
      <img src="jig/load-00${n}.png" width="1176" height="1176" alt="${caption}, BIN ${start} – BIN ${end}">
      <div><span>${caption}</span><a download href="jig/load-00${n}.svg">SVG ↓</a></div>
    </div>`
  }
  return `<!doctype html>
<html lang="${t('zh-CN','en')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>${title} · QRKiln</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${base}${t('jig-zh.html','jig.html')}">
  <link rel="alternate" hreflang="en" href="${base}jig.html">
  <link rel="alternate" hreflang="zh-CN" href="${base}jig-zh.html">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${base}jig/load-003.png">
  <meta property="og:type" content="article">
  <link rel="icon" href="icon.svg">
  <link rel="stylesheet" href="workshop.css">
</head>
<body class="laser">
<header><div class="wrap"><a href="${t('zh.html','index.html')}" class="brand"><img width="36" height="36" alt="" src="icon.svg">QRKiln</a>
  <nav><a href="${t('zh.html','index.html')}">${t('3D 打印样单','3D printing')}</a><a href="${other}" lang="${t('en','zh-CN')}">${t('English','简体中文')}</a>
    <a class="compact" href="${repo}/releases/latest">${t('下载','Download')} ↗</a></nav></div></header>
<main>
  <section class="wrap hero">
    <div class="copy">
      <div class="eyebrow"><i></i>${t('码窑  /  激光雕刻','QRKILN  /  LASER ENGRAVING')}</div>
      <h1>${t('9 个槽位<br>20 个不同的码','9 slots.<br>20 QR tags.')}</h1>
      <p>${t('库存牌已经切好，按顺序装入夹具。前两版各刻九件，最后一版只保留左上角两件。点选版号，看看每件该放哪儿。','Your blanks are already cut. Fill the jig twice, then use just the first two slots. Switch loads to see exactly where each label goes.')}</p>
      <div class="buttons"><a class="primary" href="${studio}">${t('试排这 20 件','Try the 20 tags')} <b aria-hidden="true">→</b></a>
        <a class="under" href="jig/checklist-${lang}.pdf">${t('看装料单 PDF','View the checklist')} ↗</a></div>
      <small>${t('真实订单请用离线版 · 示例只做过数字核验','Use the offline studio for real orders. Digital checks only.')}</small>
    </div>
    <fieldset class="bed jig-deck">
      <legend>${t('选择版次','Choose a load')}</legend>
      <input type="radio" name="jig-page" id="p1"><input type="radio" name="jig-page" id="p2"><input type="radio" name="jig-page" id="p3" checked>
      <div class="selector">${[1,2,3].map(n=>'<'+'label for="p'+n+'">'+t('第 '+n+' 版','Load '+n)+'</label>').join('')}</div>
      ${slide(1,1,9)}${slide(2,10,18)}${slide(3,19,20)}
    </fieldset>
  </section>

  <section class="wrap paper laser-input">
    <div class="copy">
      <p class="kicker">01 &nbsp; / &nbsp; ${t('两列表格','TWO COLUMNS')}</p>
      <h2>${t('网址和编号逐行配对','Match each code with a caption')}</h2>
      <p>${t('第一列是扫码得到的内容，第二列是铭牌上的文字。可以把库存码换成网址。相同链接要做多件时，确认重复后所有副本都会保留。','The first column is the scan result. The second is the visible caption. Replace an ID with a URL if needed. Confirm any repeated codes to keep all the requested copies.')}</p>
      <div class="links"><a download href="jig/items.csv">${t('20 件原表','20-row CSV')} ↓</a><a download href="jig/jig.json">${t('夹具参数','Jig JSON')} ↓</a></div>
    </div>
    <div class="label-data"><table><thead><tr><th>#</th><th>payload</th><th>label</th></tr></thead>
      <tbody>${[1,2,3,0,19,20].map(n=>{
        const id=String(n).padStart(3,'0')
        return n?`<tr><td>${n}</td><td>BIN-${id}</td><td>BIN ${id}</td></tr>`:'<tr><td>…</td><td>…</td><td>…</td></tr>'
      }).join('')}</tbody></table></div>
  </section>

  <section class="wrap article"><div class="body">
    <p class="kicker">02 &nbsp; / &nbsp; ${t('从左上角量起','FROM THE TOP LEFT')}</p>
    <h2>${t('换版后，第一格仍在原位','Keep the first slot in place')}</h2>
    <p>${t('用离线工作台打开「批量制作 → 导入列表」，载入表格，设为宽 40 毫米的方牌。选择「批量导出 → 激光夹具」，载入上面的 JSON。示例按带字方牌 40 × 48.2 毫米排版，夹具 180 × 180 毫米，三列三行。','In the offline studio choose Batch → CSV / list, load the CSV and select a 40 mm tile. Open Export batch → Laser jig and load the JSON above. Each captioned tile measures 40 × 48.2 mm. The sample jig measures 180 × 180 mm with three columns and three rows.')}</p>
    <p>${t('从左上角向右和向下各量 30 毫米，就是首槽中心。横纵中心距都是 60 毫米。空出首版前几个槽时填写跳过数。第二版从第一个槽继续放下一件。件号不含表头和空行。','The first center is 30 mm right and 30 mm down from the upper-left corner. Both pitches are 60 mm. If the first few slots are unavailable, enter a first-load skip. The next load starts at slot one with the next unused item. Item numbers exclude headers and blank lines.')}</p>
    <div class="links"><a download href="jig/slots.csv">${t('逐件槽位表','Slot map CSV')} ↓</a><a download href="jig/loads.csv">${t('图案边界表','Ink bounds CSV')} ↓</a></div>
    </div>
  </section>

  <section class="wrap paper laser-compare">
    <div class="copy">
      <p class="kicker">03 &nbsp; / &nbsp; ${t('导入后核对','AFTER IMPORT')}</p>
      <h2>${t('末版别铺满','Keep the last two at full size')}</h2>
      <p>${t('导入软件可能忽略 SVG 的空白边缘。选中这一版的所有黑色图案，核对实际宽高和相对夹具左上角的位置。空槽没有图形。不要把最后两件放大或重新居中。','An importer can drop the blank margins in an SVG. Select the black artwork for one load and check its size and position relative to the jig’s upper-left corner. Empty slots contain no paths. Keep the two tags at their original size and offset.')}</p>
      <a class="under" href="https://forum.lightburnsoftware.com/t/justified-svg-on-lightburn/168825">${t('LightBurn 导入实例','LightBurn import example')} ↗</a>
    </div>
    <div class="receipt">
      <div><span>load-003.svg</span><span>mm</span></div>
      <div><span>${t('左边距','Left')}</span><b>${bounds[0]}</b></div>
      <div><span>${t('上边距','Top')}</span><b>${bounds[1]}</b></div>
      <div><span>${t('宽度','Width')}</span><b>${bounds[2]}</b></div>
      <div><span>${t('高度','Height')}</span><b>${bounds[3]}</b></div>
      <div><strong>${t('第 3 版','Load 3')}</strong><strong>#19 + #20</strong></div>
      <small>${t('数值对应本页文件。字体或内容变化后，以新导出的表格为准。','Values for the linked sample only. Use the new map if fonts or content change.')}</small>
    </div>
  </section>
  <section class="wrap article"><div class="body">
    <p class="kicker">04 &nbsp; / &nbsp; ${t('交付前核对','BEFORE HANDOFF')}</p>
    <h2>${t('逐槽验码，先试一件','Check each slot. Test one blank.')}</h2>
    <p>${t('导出前，码窑从最终 SVG 逐件回读，检查图形位置、行序和二维码字节。每版有独立的黑色雕刻文件。装料核对单只供核对，不含切割线。','Before download, QRKiln reads the finished SVGs and checks each position, item number and QR payload. Every load has its own black-fill engraving file. The checklist is for assembly only.')}</p>
    <p class="note">${t('这里只检查了数字文件，无法代替设备和实物测试。用实际材料核实位置、对比度和扫码结果，确认后再批量制作。','These are digital checks. Verify placement, contrast and scanning on one physical piece with the intended material before making a batch.')}</p>
    <div class="buttons"><a class="primary" href="${studio}">${t('试排夹具','Open the jig')} →</a>
      <a class="under" href="${repo}/tree/main/examples/jig">${t('查看整套样品','Get the full kit')} ↗</a></div>
  </div></section>
  <section class="wrap paper laser-tray">
    <div class="copy">
      <p class="kicker">05 &nbsp; / &nbsp; ${t('桌面分拣','PACKING BENCH')}</p>
      <h2>${t('打包前，再数一遍','Count them as you pack')}</h2>
      <p>${t('这只可打印的桌面分拣盘按装料单编号，最后两件放在 1、2 格。模型经过数字试配，未实物试装。只用于工作台分拣，请勿放入激光设备。','Use the numbered pockets in this printable sorting tray to check the batch before packing. Items 19 and 20 belong in pockets 1 and 2. The fit was checked digitally only. For desktop sorting. Keep it out of laser machines.')}</p>
      <div class="links"><a download href="jig/tray/tray.stl">STL ↓</a><a download href="jig/tray/tray.scad">OpenSCAD ↓</a><a href="${repo}/tree/main/examples/jig/tray">${t('尺寸说明','Dimensions')} ↗</a></div>
    </div>
    <img src="jig/tray/tray.png" loading="lazy" width="1400" height="1184" alt="${t('分拣盘三维渲染，左上只放两件','Rendering of the sorting tray holding BIN 019 and BIN 020')}">
  </section>
</main>
<footer><div class="wrap"><div><h2>${t('省下了排版时间？','Saved a setup?')}</h2>
<p>${t('码窑开源，所有导出免费。如有帮助，可在 Royalty 一次性支持 5 美元或自定金额。平台另收费用，资助进入项目贡献者资金池。','All exports are free. Choose $5 or another one-time amount to support the contributors. Royalty adds a fee and collects the funds for the repository.')}</p></div>
<a class="primary" href="${funding}">${t('自愿支持码窑','Support QRKiln')} ↗</a></div>
<div class="wrap fine"><span>QRKiln ${version}</span><a href="notices.txt">${t('许可','Licenses')}</a><a href="${repo}">GitHub ↗</a></div></footer>
</body>
</html>`
}
