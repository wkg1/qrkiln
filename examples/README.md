# Twelve table tags, one plate

**Sample order** · [Input CSV](../public/tables.csv) · [Rotate the first STL](table-01.stl) · [Check all 12 designs](sample-proof-en.pdf) · [中文校样单](sample-proof-zh.pdf)

The links go to example.com. Both quotes use fictitious prices. These are demonstration files, with no sale or payment attached. Replace the data before making customer pieces.

<table>
<tr><td width="50%"><img src="table-01.jpg" alt="Yellow TABLE 01 tag rendered with a metal ring"></td><td width="50%"><img src="plate.png" alt="Twelve numbered yellow tags on one build plate"></td></tr>
<tr><td>Product rendering. The ring is for display.</td><td>220 mm square bed. Row 1 starts at the bottom left.</td></tr>
</table>

### Reproduce this order

1. In [QRKiln](https://github.com/wkg1/qrkiln/releases/latest) choose **Batch → Series**. Keep `TABLE {n}` and start at 1 with two digits and 12 tags. Use your real menu URL with the same `{n}` placeholder.
2. Open **Plates**. At 48 mm width the third row misses a 220 mm bed by 0.64 mm once gaps and margins are included. Change to 47 mm if the final dimensions suit the order. With the demo data and a 0.4 mm nozzle all twelve then fit on one plate. The arrangement reserves 3 mm gaps and at least 4 mm on each edge.
3. Use **Quote & proof** to check the lettering, codes and dimensions. The optional quote includes shipping once. Open **Guide → Try a sample quote for 12 tags** for the fictional USD 41.76 sample. For a physical size check, use [the A4 PDF](actual-size.pdf) instead. Print it at 100% and measure the 20 mm line.
4. Send the plate to your own slicer and verify its coordinates against [placement.csv](placement.csv). The sample uses a 2.4 mm light base and 0.6 mm dark relief for a total of 3.0 mm. Check the first physical piece before making a batch.

| Machine | File | What to check |
| --- | --- | --- |
| PrusaSlicer | [12-tables-prusa.3mf](12-tables-prusa.3mf) | Each tag has two parts for filament slots 1 and 2. Apply your own printer and material settings. |
| Other assembly-aware slicers | [12-tables-standard.3mf](12-tables-standard.3mf) | Preserve the base and relief alignment. PrusaSlicer 2.9.8 can drop both parts to bed height in this variant. |
| Single extruder | [table-01.stl](table-01.stl) | One fused solid. Change to the dark material directly above the base. |
| Laser | [12-tables-cut.svg](12-tables-cut.svg) | Engrave the black regions before cutting red contours. Check the imported scale and line settings. |

For regular orders, see the [command line guide](../docs/cli.md). If this example saved you a setup step, you can [support QRKiln on Royalty](https://app.royalty.dev/wkg1/qrkiln). All files are free.

## 同一份 12 桌示例

文件中的菜单网址、工作室名称、订单编号和报价都是演示数据。生产前请换成自己的内容。图中金属环仅作佩戴示意。

1. 在「批量制作」选择「连续编号」。保留内容模板和文字中的 `{n}`，从 1 开始，数量 12，补齐到 2 位。
2. 打开「整版预览」。示例钥匙牌宽 48 毫米时，三排加间距和边距共需 220.64 毫米。订单允许的情况下调到 47 毫米，12 件就能排进 220 毫米方形平台。
3. 用[客户校样单](sample-proof-zh.pdf)核对各码、文字和尺寸。在「使用指南」里试算的中文示例合计 84.80 元，含 8 元演示运费。量实物尺寸请用 [A4 纸样](actual-size.pdf)，按实际大小打印，核对 20 毫米标尺。
4. PrusaSlicer 请选择文件名带 `prusa` 的版本。导入后检查耗材、位置和切片，底板厚 2.4 毫米，凸起高 0.6 毫米，总高 3 毫米。单喷头可以使用单体 STL，在底板完成时换料。激光 SVG 黑色为雕刻区，红色为切割线。先做一件实物扫码，再批量制作。
