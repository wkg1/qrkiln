import {funding,repo,type Language} from '../src/locale'

import {exampleEstimate} from '../src/estimateExample'
import {reviewPrice} from '../src/order'
import {cents,money} from '../src/pricing'

const base='https://wkg1.github.io/qrkiln/workshop/'
const arrow='<span aria-hidden="true">↗</span>'
const release=repo+'/releases/latest'

export function guide(lang:Language,version:string){
  const order=exampleEstimate(lang)
  const price=reviewPrice(order,12)!
  const orderShipping=cents(order.proof.shipping)
  const zh=lang==='zh', t=(a:string,b:string)=>zh?a:b
  const proof='../proof.html?lang='+lang+'&amp;from=workshop'
  const press='../press.html?lang='+lang+'&amp;from=workshop'
  const studio=(name:string)=>'../studio.html?template='+name+'&amp;lang='+lang+'&amp;from=workshop'
  const title=t('一次排好 12 张二维码桌牌，附 3MF、激光 SVG 和校样','3D print 12 QR table tags from a CSV, with 3MF, laser SVG and proofs')
  const summary=t('打开真实尺寸的 3D 打印和激光雕刻样品，修改访客 Wi-Fi 牌或库存标签。免费离线制作，附切片回读对照。','Try free, editable QR keychains, a guest Wi-Fi sign and a 20-label laser sheet. Compare two real plate layouts and inspect sliced QR paths locally.')
  const plate=(w:number)=>`<label for="w${w}">${w} mm</label>`
  const link=(href:string,name:string)=>`<a href="${href}" download>${name} <span aria-hidden="true">↓</span></a>`
  const label=t('示例','Sample')
  const alt=t('桌号 01 的黄色二维码钥匙牌效果图，附金属环','A rendering of a yellow TABLE 01 QR tag on a metal key ring')
  return `<!doctype html>
<html lang="${t('zh-CN','en')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>${title} · QRKiln</title>
  <meta name="description" content="${summary}">
  <link rel="canonical" href="${base}${t('zh.html','')}">
  <link rel="alternate" hreflang="en" href="${base}">
  <link rel="alternate" hreflang="zh-CN" href="${base}zh.html">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${summary}">
  <meta property="og:image" content="${base}table-01.jpg">
  <meta property="og:type" content="article">
  <link rel="icon" href="icon.svg">
  <link rel="stylesheet" href="workshop.css">
</head>
<body>
<header><div class="wrap"><a href="${studio('tables')}" class="brand"><img width="36" height="36" alt="" src="icon.svg">QRKiln</a>
  <nav><a class="press-nav" href="#book">${t('图书印刷','Books')}</a><a class="laser-nav" href="${t('jig-zh.html','jig.html')}">${t('激光夹具','Laser jig')}</a><a href="#pricing">${t('试算报价','Estimate')}</a><a href="#more">${t('更多样品','More templates')}</a><a href="${t('index.html','zh.html')}" lang="${t('en','zh-CN')}">${t('English','简体中文')}</a>
    <a class="compact" href="${release}">${t('下载','Download')} ${arrow}</a></nav>
</div></header>
<main>
  <section class="wrap hero">
    <div class="copy">
      <div class="eyebrow"><i></i>${t('码窑  /  打印工作室样品册','QRKILN  /  WORKSHOP NOTES')}</div>
      <h1>${t('12 个桌号<br>一版打完','12 table tags.<br>One plate.')}</h1>
      <p>${t('从一张菜单链接表开始，做出编号钥匙牌、客户校样和双色 3MF。用这份样品试改一单，所有文件都能在本机导出。','Turn a CSV of menu links into numbered QR key tags, a customer proof and a two-color 3MF. Edit this sample and export it all on your device.')}</p>
      <div class="buttons"><a class="primary" href="${studio('tables')}">${t('编辑这批桌牌','Edit the 12 tags')} <b aria-hidden="true">→</b></a>
      <a class="under" href="sample-proof-${lang}.pdf">${t('看客户校样','View sample proof')} ${arrow}</a></div>
      <small>${t('免费开源 · 无需登录 · 示例金额仅作演示','Free and open source · No sign-in · Illustrative prices')}</small>
      <div class="proof-options"><a class="quick-proof" href="${t('tally-zh.html','tally.html')}">${t('跨 PDF 核对条码数量','Check barcode quantities')} →</a>
      <a class="quick-proof" href="${t('compare-zh.html','compare.html')}">${t('查标签换码与移位','Compare two label PDFs')} →</a>
      <a class="quick-proof" href="#proof">${t('检查书稿 PDF 里的二维码','Check QR codes in a finished PDF')} →</a></div>
      <a class="laser-short" href="${t('jig-zh.html','jig.html')}">${t('查看九宫格激光夹具示例','Try a nine-slot laser jig')} →</a>
    </div>
    <figure><img src="table-01.jpg" alt="${alt}" width="960" height="960">
      <figcaption>01 / 12 <span>47 × 67.445 mm</span></figcaption></figure>
  </section>

  <section class="wrap paper" id="layout">
    <div class="copy">
      <p class="kicker">01 &nbsp; / &nbsp; ${t('排版','LAYOUT')}</p>
      <h2>${t('少一毫米，省一版','One millimeter saves a print run')}</h2>
      <p>${t('这批 12 件带字钥匙牌的间距是 3 毫米，四边各留 4 毫米。平台可用高度为 212 毫米。宽度 48 毫米时，三排至少要 212.64 毫米。缩到 47 毫米后只用 208.335 毫米。','A 220 mm bed with a 4 mm margin leaves 212 mm. At 48 mm wide, three rows with 3 mm gaps need 212.64 mm. Shrink each tag to 47 mm and those rows need just 208.335 mm.')}</p>
      <p>${t('切换牌宽查看实际排版。更改成品规格前先确认尺寸和扫码效果。','Switch widths to see the actual layout. Confirm size and scan quality before changing an order.')}</p>
      <div class="links">${link('tables.csv',t('菜单链接表','Menu CSV'))}${link('placement.csv',t('47 mm 排版表','47 mm positions'))}${link('actual-size.pdf',t('实尺寸 PDF','Actual-size PDF'))}</div>
    </div>
    <fieldset class="bed">
      <legend>${t('切换牌宽','Compare tag widths')}</legend>
      <input type="radio" name="width" id="w48"><input type="radio" name="width" id="w47" checked>
      <div class="selector">${plate(48)}${plate(47)}</div>
      <div class="layout before"><div class="beds"><img loading="lazy" src="wide-1.png" width="880" height="880" alt="${t('第一版 8 件','Eight tags on the first plate')}"><img loading="lazy" src="wide-2.png" width="880" height="880" alt="${t('第二版 4 件','Four on the second plate')}"></div><p>${t('2 版 · 8 件 + 4 件','2 PLATES · 8 + 4 TAGS')}</p></div>
      <div class="layout after"><div class="beds"><img src="plate.png" width="1100" height="1100" alt="${t('12 件排在一版上','Twelve tags on one plate')}"></div><p>${t('1 版 · 12 件','1 PLATE · 12 TAGS')}</p></div>
    </fieldset>
  </section>

  <section class="wrap article">
    <div class="body">
      <p class="kicker">02 &nbsp; / &nbsp; ${t('切片','SLICING')}</p>
      <h2>${t('图纸能扫，切片后呢？','Check the QR after slicing')}</h2>
      <p>${t('先在 PrusaSlicer 里选专用 3MF，检查浅色底板和深色凸起是否分属两种耗材。这个例子的底板厚 2.4 毫米，凸起 0.6 毫米，总高 3 毫米。单喷头可选单体 STL，在底板结束后换色。','For PrusaSlicer, choose its dedicated 3MF. Check the light base and dark relief are on separate filament slots. The 2.4 mm base and 0.6 mm relief should reach 3.0 mm. With one extruder use the solid STL and change filament above the base.')}</p>
      <div class="links">${link('12-tables-prusa.3mf','PrusaSlicer 3MF') }${link('12-tables-standard.3mf',t('通用 3MF','Standard 3MF'))}${link('table-01.stl',t('首件 STL','First STL'))}</div>
    </div>
    <figure class="test"><a href="slice-check.png"><img src="slice-check.png" loading="lazy" width="1800" height="934" alt="${t('模拟扫码时，45 度与 0 度填充顶层读对数分别为 0 和 12，两者叠加三层都读对 12 件','In simulation, top-layer matches rose from 0 to 12 at zero-degree fill. Both stacks matched all 12.')}"></a></figure>
    <div class="body">
      <p>${t('保留原位，导出不含圆弧的 PrusaSlicer 文本 G-code。在工作台点「切片回读」，用原表格检查对应版号。图中黄色标出了首件定位图案的微小空隙。45° 填充时，12 件都需要叠加三层才匹配。改成 0° 后，12 件都能单独读对顶层。','Preserve positions and export PrusaSlicer text G-code without arcs. In QRKiln, select G-code and check it against the same rows and plate. Yellow marks gaps on the first tag. At 45° fill all 12 needed the three-layer projection for a match. At 0° all 12 also matched on the top layer alone.')}</p>
      <p class="note">${t('这是数字模拟，无法预测实物扫码率。请用实际材料试打一件，在现场光线下用目标手机扫码。','These are simulated paths. Check one physical print with the intended phones, filament and lighting.')}</p>
      <a class="under" href="${repo}/blob/main/docs/slicer-test.md">${t('试验参数与其他扫码器结果','Test settings and reader comparison')} ${arrow}</a>
    </div>
  </section>

  <section class="wrap paper example-quote" id="pricing">
    <div class="copy">
      <p class="kicker">03 &nbsp; / &nbsp; ${t('模拟报价','SAMPLE QUOTE')}</p>
      <h2>${t('算好成本，再给客户报价','Show the price. Keep your costs private.')}</h2>
      <p>${t('这版预计要打 8 小时 56 分 31 秒。两种耗材只有体积，没有可靠重量。样单按演示密度和费率算出单价，试着改一项看看合计。','This plate took an estimated 8 h 56 min 31 s. The slicer gave two filament volumes but no reliable weights. Try changing a sample density, hourly rate or target margin.')}</p>
      <p>${t('店内保留用量、机时与利润，客户只看到你确认的单价、运费和合计。','Keep usage, time and margin in the studio. Only your approved price, shipping and total appear on the proof.')}</p>
      <div class="buttons"><a class="primary" href="${studio('estimate')}">${t('试算这笔报价','Try this quote')} <b aria-hidden="true">→</b></a>
        <a class="under" href="sample-proof-${lang}.pdf">${t('核对校样 PDF','Check the PDF')} ${arrow}</a></div>
    </div>
    <div class="receipt">
      <div><span>DEMO-012</span><span>${t('模拟','Sample')} · ${order.proof.currency}</span></div>
      <div><span>${t('单价','Unit price')} × 12</span><b>${money(price.unit)} × 12</b></div>
      <div><span>${t('商品小计','Items')}</span><b>${money(price.subtotal)}</b></div>
      <div><span>${t('运费','Shipping')}</span><b>${money(orderShipping)}</b></div>
      <div><strong>${t('合计','Total')}</strong><strong>${order.proof.currency} ${money(price.charge)}</strong></div>
      <small>${t('仅供试算，未发生交易。','Illustrative prices. No sale took place.')}</small>
    </div>
  </section>

  <section class="wrap picks" id="more">
    <p class="kicker">04 &nbsp; / &nbsp; ${t('更多样品','MORE TEMPLATES')}</p>
    <h2>${t('从样品开始下一单','Start another job')}</h2>
    <div class="samples">
      <article>
        <a href="${studio('inventory')}"><img loading="lazy" width="960" height="960" src="inventory.jpg" alt="${t('蓝色库存标签 BIN 001 效果图','Render of a blue BIN 001 inventory label')}"></a>
        <h3>${t('20 张库存标签','20 inventory labels')}</h3>
        <p>${t('标签文字为 BIN 001，扫码内容是 BIN-001。整版 SVG 用黑色填充表示雕刻，红线表示切割。文字已转曲。用排版前的表格核对编号，先在设备软件里检查实际图层设置。','BIN 001 encodes BIN-001. In the laser SVG the black fill is engraving and red outlines are cuts. Lettering is outlined. Compare the numbers with the CSV and verify the operations in the laser software.')}</p>
        <div class="links">${link('inventory.csv','CSV')}${link('inventory-cut.svg',t('切割 SVG','Cut SVG'))}${link('inventory.pdf',t('纸样 PDF','Proof PDF'))}</div>
        <div class="sample-links"><a class="under" href="${studio('inventory')}">${t('更改编号规则','Edit the numbering')} →</a>
        <a class="under" href="${t('jig-zh.html','jig.html')}">${t('九宫格夹具','Nine-slot laser jig')} →</a></div>
      </article>
      <article>
        <a href="${studio('guest')}"><img loading="lazy" width="960" height="960" src="guest.jpg" alt="${t('薄荷绿访客 Wi-Fi 拱形牌效果图','Render of a mint guest Wi-Fi arch')}"></a>
        <h3>${t('访客 Wi-Fi 牌','Guest Wi-Fi sign')}</h3>
        <p>${t('68 毫米宽的拱形牌。样品使用虚构的网络和密码。二维码可被拿到成品的任何人读取。请在离线版填入访客网络信息，公开展示商品时使用示例数据。','A 68 mm arch with a fictional network and password. Anyone who sees the code can read its contents. Enter guest credentials in the offline edition. Use only sample data in public listings.')}</p>
        <div class="links">${link('guest.stl','STL')}${link('guest.svg',t('彩色 SVG','Color SVG'))}${link('guest.pdf',t('纸样 PDF','Proof PDF'))}</div>
        <a class="under" href="${studio('guest')}">${t('打开示例网络','Open sample network')} →</a>
      </article>
    </div>
  </section>
  <section class="wrap paper press-job" id="book">
    <div class="copy">
      <p class="kicker">05 &nbsp; / &nbsp; QRKILN PRESS</p>
      <h2>${t('一本书，60 个二维码','One book, 60 QR codes')}</h2>
      <p>${t('一行对应一章。印刷版工作台会核对每份 SVG 和 PNG，再打包链接索引、实尺寸校样、扫码报告与空白核对表。','Give each chapter its own code. Press checks every SVG and PNG against the source table and includes an index, a print proof, a scan report and a manual checklist.')}</p>
      <p class="note">${t('这是虚构的有声书。程序不打开网址，正式印刷前请核实目标内容并试印。','The listening guide is fictional. Press never visits the links. Check each destination and scan a printed sample.')}</p>
      <div class="buttons"><a class="primary" href="${press}">${t('编辑图书示例','Edit the book sample')} →</a>
        <a href="${t('press-proof-zh.pdf','press-proof.pdf')}" class="under">${t('看校样 PDF','Proof PDF')} ${arrow}</a></div>
    </div>
    <a class="press-pic" href="${press}"><img src="press-book.jpg" loading="lazy" width="1280" height="1032" alt="${t('有声书示意图，灯塔插画与首章二维码','A lighthouse illustration facing a chapter title and its QR code')}"></a>
  </section>
  <section class="wrap paper press-job final-pdf" id="proof">
    <div class="copy">
      <p class="kicker">06 &nbsp; / &nbsp; QRKILN PROOF</p>
      <h2>${t('哪一页放错了码？','Can you spot the wrong QR?')}</h2>
      <p>${t('这份八页 PDF 里，有两章的码互换了，还有漏放和重复。把终稿和清单一起核对，点选异常就能看原页。换成修正版再验一次。','Two chapters in this illustrated PDF have traded codes. Another code is missing and one appears twice. Compare the galley with the page list, jump to a mismatch, then check the corrected edition.')}</p>
      <div class="buttons"><a class="primary" href="${proof}">${t('试查 8 页终稿','Check all eight pages')} →</a>
        <a class="under" href="proof-review-${lang}.html">${t('看交接单','Review sheet')} ${arrow}</a></div>
      <div class="links">${link('proof-galley.pdf',t('原稿','Galley'))}${link('proof-expected.csv',t('清单','CSV'))}${link('proof-fixed.pdf',t('修正版','Corrected'))}</div>
      <p class="note">${t('页码按 PDF 图像顺序计算，封面也算一页。用清单时只核对到页。若要查同页位置，切到「对比两份 PDF」。请核验网址并试印实扫。','Count from the first PDF page, including covers. The list checks page numbers. For positions on the same page use Compare PDFs. Verify each destination and scan a print at actual size.')}</p>
    </div>
    <a class="press-pic" href="${proof}"><img src="proof-pages.png" loading="lazy" width="1280" height="910" alt="${t('八页海岸笔记印前样张，有一页右下角的码框是空的','Eight illustrated coastal journal pages with a missing QR in the lower row')}"></a>
  </section>
  <section class="wrap paper press-job packaging" id="packaging">
    <div>
      <p class="kicker">07 &nbsp; / &nbsp; QRKILN PROOF</p>
      <h2>${t('同一页上，两个商品的码换了位置','Two products trade QR codes on the same page')}</h2>
      <p>${t('在这六张茶标里，红茶和黄茶互换了网址，还有一枚码向左移了 6 mm。两份 PDF 的网址和数量完全一样。对照签样和重印稿，查看三个变动位置。','In a set of six tea labels, two codes have switched places and another sits 6 mm to the left. Both PDFs have the same six URLs. Compare the approved sheet and the reprint to spot all three changes.')}</p>
      <div class="buttons"><a class="primary" href="${t('compare-zh.html','compare.html')}">${t('对照两张样稿','Compare the sheets')} →</a>
        <a class="under" href="${proof}&amp;mode=compare">${t('打开工具','Open Proof')} ${arrow}</a></div>
    </div>
    <a class="press-pic" href="${t('compare-zh.html','compare.html')}"><img src="revision-reprint.png" loading="lazy" width="1200" height="1698" alt="${t('六款山地茶包装上各有一个二维码','Six mountain tea labels with a QR code on each')}"></a>
  </section>
<section class="wrap paper press-job final-pdf" id="counts">
    <div>
      <p class="kicker">08 &nbsp; / &nbsp; QRKILN PROOF</p>
      <h2>${t('总数没错，货号却印错了','100 labels and the wrong quantities')}</h2>
      <p>${t('两张稿都能扫出 50 枚标签。和订量表核对才发现六角螺母少了一枚，蝶形螺母多了一枚。试试按货号对账，或在十二张票里找出重号。','Two PDFs have 50 labels each. Check the order and find one fewer hex nut label and one extra wing nut label. Try the stock example or spot a repeated number across three sheets of tickets.')}</p>
      <div class="buttons"><a class="primary" href="${t('tally-zh.html','tally.html')}#stock">${t('查看仓储标签示例','Check stock labels')} →</a>
        <a class="under" href="${proof}&amp;mode=tally">${t('试查票号','Try tickets')} ${arrow}</a></div>
    </div>
    <a class="press-pic" href="${t('tally-zh.html','tally.html')}#stock"><img src="stock-labels.png" loading="lazy" width="1200" height="630" alt="${t('六角螺母应有 18 枚，读到 17 枚。蝶形螺母应有 20 枚，读到 21 枚。','17 of 18 hex nuts, 21 of 20 wing nuts')}"></a>
  </section>
</main>
<footer><div class="wrap"><div><h2>${t('用码窑完成了一单？','Did QRKiln help ship an order?')}</h2>
  <p>${t('所有导出免费，可销售用自己内容制作的成品。自愿赞助进入 Royalty 的贡献者资金池，平台另收手续费。','All exports are free. Sell pieces made with your own content. Optional funding goes to the contributor pool on Royalty, which adds a processing fee.')}</p></div>
  <a class="primary" href="${funding}">${t('自愿赞助项目','Support QRKiln')} ${arrow}</a></div>
  <div class="wrap fine"><span>QRKiln ${version} · ${label}</span><a href="notices.txt">${t('许可','Licenses')}</a><a href="${repo}">GitHub ${arrow}</a></div></footer>
</body>
</html>`
}
