<a href="https://qrkiln.deed.page/zh.html">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/demo-zh.webp" type="image/webp">
    <img src="public/share.png" alt="用一张表做出 12 个二维码桌牌，比较排版和切片结果。点击试用。" width="100%">
  </picture>
</a>

# QRKiln 码窑

**[给店员排一周班](https://wkg1.github.io/qrkiln/rota.html?lang=zh)**　用[免费 Excel 模板](https://qrkiln.deed.page/weekly-staff-schedule-zh.html)或 CSV 生成个人班次卡，改动带标记，扫码可存入手机日历。[咖啡店样例](examples/rota/README.md#中文) · [单独下载排班工具](https://github.com/wkg1/qrkiln/releases/tag/rota-v1.1.0)

[在线编辑 12 件桌牌](https://qrkiln.deed.page/studio.html?template=tables&lang=zh&from=workshop) · [下载离线工作台及样品](https://github.com/wkg1/qrkiln/releases/latest) · [Windows 安装](docs/windows.md#中文安装说明) · [看整套示例订单](examples) · [命令行](docs/cli.md) · [English](README.md) · [赞助项目](https://app.royalty.dev/wkg1/qrkiln)

[**印前核对**](https://qrkiln.deed.page/tally-zh.html)可以按货号核对多份 PDF 里的条码数量，对比签样和再版稿，也可以找出书稿中排错页的二维码。工具和导出免费，可离线使用。

输入一个链接，或粘贴一整张表，生成能交给 3D 打印机、激光切割机或印刷店的二维码牌。支持钥匙牌、方牌、拱牌和圆牌。每批最多 100 件。

[在线工作台](https://qrkiln.deed.page/studio.html?template=tables&lang=zh&from=workshop)由第三方 [deed.page](https://deed.page/privacy) 托管，请只用示例数据。处理客户资料和真实 Wi-Fi 信息请用离线版。

**先挑一份样单**

- [核对 100 枚仓储标签](https://qrkiln.deed.page/tally-zh.html#stock)。两张稿各 50 枚，按货号核对仍有一多一少。
- [对比两份标签 PDF](https://qrkiln.deed.page/compare-zh.html)。两个稿件都能读出六个码，找出互换的两张茶标和左移 6 mm 的码。
- [12 个桌号放上 220 毫米平台](https://qrkiln.deed.page/zh.html)。切换牌宽看排版，再比较切片后的顶层扫码效果。
- [用九宫格夹具做 20 件库存牌](https://qrkiln.deed.page/jig-zh.html)。查看每次装料的空槽，下载雕刻图，或直接修改夹具参数。
- [试算 12 件的报价](https://qrkiln.deed.page/studio.html?template=estimate&lang=zh&from=workshop)。调整模拟材料和机时费率，再导出给客户核对的校样单。

离线使用时下载[发布页](https://github.com/wkg1/qrkiln/releases/latest)的 **workshop.zip**。完整解压后打开 `workshop/zh.html`，可以对比两种尺寸的排版，并用示例内容改做餐厅桌牌、20 件激光库存标签或访客 Wi-Fi 拱牌。压缩包已含完整离线工作台。

## 跨文件查重，按货号核对条码数量

[![两份稿各 50 枚，六角螺母少一枚、蝶形螺母多一枚](examples/stock/stock.png)](https://qrkiln.deed.page/tally-zh.html#stock)

[**试查 100 枚标签**](https://qrkiln.deed.page/proof.html?lang=zh&mode=tally&sample=stock) · [试查十二张票](https://qrkiln.deed.page/proof.html?lang=zh&mode=tally) · [仓储稿件](examples/stock/README.zh-CN.md) · [命令行说明](docs/tally-cli.zh-CN.md)

两份稿各有 50 枚，合计刚好 100 枚。与订量表核对才知道，六角螺母只读到 17 枚，蝶形螺母却读到 21 枚。点选异常项跳到原稿。按示例排版单复查 B-20，再换修正版对照。

- 下载[发行附件](https://github.com/wkg1/qrkiln/releases/latest)中以 **-tally.zip** 结尾的工具和两套样例，或只用单文件 **-proof.html**，选择「批量对账」。
- 每次选择 Code 128、EAN-13、QR 或 Data Matrix 中的一种。最多 50 份 PDF，清单为 UTF-8 CSV 或 TSV，表头是 `code,qty`。请按文本保存编号，保留前导零。[票样](examples/tally)展示如何查重复票号。没有订量表时只能查重。
- 逐项 CSV 和可打印交接单省略文件名、图像和码值，须自行保存文件顺序和订量表。程序会统计可见整页，可能计入裁切线外的码。小码或相连条纹可能漏读。程序不核对印字或实物库存，须另做纸样实扫。

## 比对签样和重印稿

[直接试查六款茶标](https://qrkiln.deed.page/proof.html?lang=zh&mode=compare) · [签样](examples/revision/approved.pdf) · [重印稿](examples/revision/reprint.pdf) · [实际导出报告](examples/revision/comparison.csv) · [图文说明](examples/revision#两份-pdf-核对二维码)

两份 PDF 的网址、数量和页码都一致，但两张茶标互换了内容，还有一枚码移位。打开「对比两份 PDF」，逐项查看码中心位置和配对结果，再复查修正版。两种复核报告都不写入二维码原文。客户文件请使用离线版。

## 找出排错页的二维码

[![八页原创海岸笔记内页，一处码框为空](examples/proof/pages.png)](https://qrkiln.deed.page/proof.html?lang=zh)

[核对这本 8 页样书](https://qrkiln.deed.page/proof.html?lang=zh) · [页码清单](examples/proof/expected.csv) · [实际导出报告](examples/proof/review.csv) · [图文说明](examples/proof#中文使用)

**QRKiln Proof** 用于排版后终稿核对。逐页读取 PDF，检查错页、漏码和重复，选中记录可以跳到对应页面。报告可导出为 CSV 或打印交接单。默认都不带网址、标题或文件名。

客户文件请用[发行版](https://github.com/wkg1/qrkiln/releases/latest)里以 **-proof.html** 结尾的离线工具。页码按 PDF 页序计入封面。清单没有页码时只查内容和次数。有签样时可切到「对比两份 PDF」检查同页位置。实际网页内容和纸上可读性请另行确认。

## 为一本书制作整套二维码

[![有声书章节二维码与灯塔插画排版样稿](examples/press/book.jpg)](https://qrkiln.deed.page/press.html?lang=zh)

[试排 60 章](https://qrkiln.deed.page/press.html?lang=zh) · [图书印刷指南](examples/press#中文使用指南) · [看实尺寸校样](examples/press/proof-zh.pdf) · [命令行](docs/press-cli.md)

**QRKiln Press** 是配套的独立工具。下载发行版中以 **-press.html** 结尾的单文件，即可断网制作每章的 SVG 和 PNG，自动核对成品，再交付网址索引、实尺寸 PDF、扫码报告和空白复核表。程序不会打开客户网址。索引包含完整链接，转交前请确认接收人。请按最终尺寸试印，实际扫码并核对目的页。

## 做一批餐厅桌牌

[原始表格](public/tables.csv) · [旋转查看首件 STL](examples/table-01.stl) · [中文校样单](examples/sample-proof-zh.pdf) · [实尺寸纸样](examples/actual-size.pdf)

<table>
<tr><td width="50%"><img src="examples/table-01.jpg" alt="第一件黄色钥匙牌商品效果图"></td><td width="50%"><img src="examples/plate.png" alt="一版十二件排版图"></td></tr>
</table>

1. 从发布页下载文件名以 `offline.html` 结尾的单文件工作台，在浏览器中打开。选择「批量制作」和「连续编号」。
2. 第一行把示例域名替换成店里的真实菜单地址，保留用于编号的 `{n}`。第二行填 `TABLE {n}` 或自己的文字。起点填 1，数量填 12，补齐位数填 2。
3. 选择牌型和配色，在预览区翻看各件。打开平面图，用手机核对网址和桌号。
4. 在「整版预览」检查摆放。例子里将宽度从 48 毫米减到 47 毫米，12 件就能排进一张 220 毫米打印板。调整尺寸前先确认符合订单要求。
5. 在「批量导出」中选「报价与校样」，可附单价与运费。还可以下载 2000 像素的方形商品效果图。演示报价仅用于说明，未发生交易。
6. 双材料打印选 3MF，按实际平台大小自动分版。解压后在 `placement.csv` 里查每件的版号和摆放坐标。先切片试打一件，确认扫码正确再批量生产。

也可以导入[示例表格](public/tables.csv)。支持 UTF-8 CSV、从表格复制的两列和每行一条的纯文本。无表头时第一列是二维码内容，第二列是牌面文字。支持「链接,标签」或「标签,链接」表头。单件最多 512 个 UTF-8 字节，牌面文字最多 32 个字符。

## 打印前，先用切片回读找错码

图纸能扫出来，切片后还要再核对。用 PrusaSlicer 保留原始排版，关闭圆弧拟合与二进制输出，导出文本 G-code。在工作台点击「切片回读」，选好对应平台和版号，拖入文件。软件在本机还原喷头路径，把顶层与所有凸起叠加图分别扫码，逐件比对原始表格。报告只保留序号和检测信息。

[![12 桌数字模拟，45° 与 0° 填充的顶层分别读对 0 和 12 件，叠加三层均读对 12 件](docs/slice-check.png)](docs/slicer-test.md)

上图的灰线是喷头路线，黄色是空隙。示例换成 0° 后改善明显。不同机型、耗材和光线会影响实物结果，仍应试打一件。[查看参数和多种识别器的测试结果](docs/slicer-test.md)。切片回读不会连接打印机或执行指令。

## 从切片算成本，给客户发校样

先打开「使用指南 → 试算一份 12 桌样单」。试改耗材价格或时薪，再导出[模拟报价单](examples/sample-proof-zh.pdf)。这版预计用时 8 小时 56 分 31 秒。按演示费率计算，整批生产成本为 49.46 元，建议单价 6.40 元，含运费总计 84.80 元。两套中英文示例费率均为虚构。[查看逐项算法与限制](docs/pricing.md#中文操作)。

实际接单时选「导出文件 → 报价与校样 → 核算整批成本」。可手填整批用量，也可逐版接受通过回读的 PrusaSlicer 数据。没有可靠重量时需填写密度。确认后只有单价、运费和合计出现在报价栏，机时、耗材成本、手续费和利润保留在店内。常用费率能单独保存在本机。

## 九格夹具排 20 件，最后两件放哪儿

在「使用指南 → 试排 20 件库存牌的九宫格夹具」中查看三版示意。用自己的订单时，打开「批量导出 → 激光夹具」，按实测填写首槽中心、横纵中心距和行列数。首版可以跳过几个槽位。相同内容要做多件时，确认后会保留所有副本。

<table>
<tr><td width="50%"><img src="examples/jig/load-003.png" alt="第三版只放第 19 和 20 件，空出七槽"></td><td width="50%"><img src="examples/jig/tray/tray.png" alt="打包用的桌面分拣盘渲染，左上角有两枚库存牌"></td></tr>
</table>

[整批样品](examples/jig) · [中文装料单](examples/jig/checklist-zh.pdf) · [末版 SVG](examples/jig/load-003.svg) · [分拣盘 STL 与 OpenSCAD](examples/jig/tray)

导出前逐件从最终 SVG 回读，核对位置、文字轮廓和原始码值。压缩包内每版一份黑色雕刻文件，另有槽位表、墨迹边界表、夹具参数及装料核对单。导入后要按边界表复核实际位置。分拣盘仅用于桌面核对和打包。

## 根据设备选格式

| 设备或用途 | 格式 | 注意事项 |
| --- | --- | --- |
| 多材料打印 | 3MF | 底板和凸起分为两个实体，导入后检查耗材分配。 |
| PrusaSlicer | 3MF → PrusaSlicer | 2.9.8 可能把通用格式的两部分都放到平台上。专用格式保留部件位置，导入后请核对切片总高。 |
| OrcaSlicer | 3MF → 通用 3MF | 手动给两个部件分配耗材，核对分色与层高。 |
| 单喷头打印 | STL | 用浅色打底，底板完成后换成深色，默认换色高度 2.4 mm。 |
| 预切牌 | 激光夹具 | 固定槽位逐版导出，不带切割线。导入后与边界表对照。 |
| 激光加工 | 激光 SVG | 黑色填充为雕刻区，红色轮廓为切割线。核对顺序与设备参数。 |
| 发给客户校样 | PNG、彩色 SVG | 透明 PNG 长边 2400 像素，SVG 的文字已转成路径。 |
| 纸张打印 | PDF | 支持 A4 和 US Letter。选 100% 实际大小，量一下 20 mm 标尺。 |

金属环是佩戴示意，打印件保留穿孔。用本机字体绘制中文，换设备时字形可能不同。导出前工具会逐件回读二维码并提示尺寸和对比度风险。预检不会访问网址。四组样品通过了 24 次数字扫码，覆盖从 STL 和 3MF 顶面还原图案的检查。[12 件实测记录](docs/slicer-test.md)包含切片软件版本、换色层和扫码限制。尚未进行实体试打。

## 本地使用和隐私

下载最新版本中的 `offline.html` 文件，用浏览器打开即可断网制作。输入内容不上传，没有账户或追踪脚本。二维码直接包含填写的内容，拿到成品的人可以读取其中的密码等信息。建议使用访客网络。公开反馈请使用虚构样例。

项目用 OpenAI Codex 开发，采用 [MIT 许可](LICENSE)。你可以用自己的内容制作成品销售。[命令行工具包](docs/npm.md)支持用本地表格批量预检、导出和[核对切片文件](docs/cli.md)。也可以参考[代理技能](skills/qrkiln/SKILL.md)。源代码构建和样品验证见 [英文文档](README.md)。

全部功能免费开放。如果它帮你完成了一笔订单，可以选择[一次性赞助 5 美元或自定金额](https://app.royalty.dev/wkg1/qrkiln)。资金先进入 Royalty 的项目贡献者资金池。在付款页选择金额。按现行费率，5 美元加 1 美元手续费，合计 6 美元。请先核对结账页总额。分配遵循[平台规则](https://royalty.dev/docs/funding)。
