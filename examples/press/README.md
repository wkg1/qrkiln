# QRKiln Press

[![Original illustration and the first chapter code from a 60-chapter sample](cover.jpg)](https://qrkiln.deed.page/press.html?lang=en)

[Open the sample book](https://qrkiln.deed.page/press.html?lang=en) · [中文试用](https://qrkiln.deed.page/press.html?lang=zh) · [Standalone HTML](https://github.com/wkg1/qrkiln/releases/latest) · [Command line](../../docs/press-cli.md)

The editor has to place 60 different audio links in a book. The designer needs consistent graphics, and the proofreader needs to know which file belongs to which chapter. This fictional listening guide shows the whole handoff. Its example.org addresses do not play audio.

## Inspect one chapter

[Source table](chapters.csv) · [First SVG](chapter-001.svg) · [First PNG](chapter-001.png) · [Page proof](proof.pdf) · [Full ZIP](press-60.zip)

The first URL is `https://example.org/audio/001`. It belongs to *The tide line*. Find `chapter-001` in [index.csv](index.csv), then look up the same name in [report.csv](report.csv). Every item has its own SVG and PNG. Each PNG is 629 pixels square. At the requested 26 mm that is about 614.5 pixels per inch. All 60 symbols use version 3 and correction level Q with a four-module white border.

The book image is a layout illustration. The export includes the individual graphics and a proof, without any decorative art over the codes.

## Produce a print kit

1. Download the release file ending in **-press.html**. Open it in a modern browser. A hosted demo is available for sample data.
2. Paste a column of complete HTTP or HTTPS URLs. To include titles, use `url,label` or `label,url` on the first line. Paste from a spreadsheet with tabs or use a UTF-8 CSV. Put fields containing commas inside double quotes. Use up to 100 rows and 512 UTF-8 bytes per URL.
3. Pick a final size from 12 to 60 mm, including the four-module margin on every edge. Leave room for that margin in the layout. Review repeated URLs and small modules before continuing. All rows keep the order of the input.
4. **Check & package** renders the finished SVGs and PNGs and reads them with a separate decoder. If either format fails, the batch stops. A successful run enables **Download ZIP**.
5. Place the SVGs at their original size. When using PNG, set the physical size in the design program and check the effective resolution. Avoid stretching, recoloring or cropping the white border.

| Inside the ZIP | What to check |
| --- | --- |
| `SVG/` and `PNG/` | Each sequential filename maps to one input row. Different filenames can point to the same destination. |
| `index.csv` | All titles, full URLs and paths. Share only with intended recipients. |
| `report.csv` | MATCH means the decoded bytes equal the input URL. NOT_VISITED means the page, media and redirects were never accessed. |
| `proof.pdf` | A4 or US Letter. Print at 100% and measure the 20 mm scale. Each code has space for a manual check. |
| `manual-review.csv` | Record the printed scan, destination check and reviewer independently. Starts blank. |
| `README.txt` | Handoff notes in the chosen language. |

Print the final imposed pages and scan them again. An independently scannable asset can still be misplaced, compressed or cropped by layout software. Check every trusted destination on the intended devices before approving a run. No digital test confirms what a link will serve in the future.

## 中文使用指南

[导入 60 章中文样表](chapters-zh.csv) · [首章矢量图](chapter-001.svg) · [整套英文样品](press-60.zip) · [印前核对单](proof.pdf)

《听海笔记》是虚构的有声书样稿。第一章《潮线》对应 `chapter-001`。示例网址只用于核对，不会播放录音。书页插图用于展示摆放效果，交付包内的图片只保留黑白码和留白。

1. 从[发行页](https://github.com/wkg1/qrkiln/releases/latest)下载文件名以 **-press.html** 结尾的单文件。真实订单请用离线版。使用浏览器打开后可切换中文。
2. 直接粘贴一列完整的 http 或 https 网址，或导入 UTF-8 编码的 CSV／TSV。双列首行可写 `网址,标题`。网址里有英文逗号时请用双引号包住整个字段。每批 1 至 100 行，每个网址最多 512 个 UTF-8 字节。
3. 选择 12 至 60 毫米的成品边长。该数字包含每边 4 个模块的白边。整批按所需的最大二维码版本统一网格。PNG 像素数按每格的整数倍向上取整。样稿为 26 毫米、629 像素、约 614.5 ppi。
4. 检查索引、重复链接和小尺寸提示，点「核对并打包」。程序会分别读取导出后的 PNG 和 SVG，任一件不符就停止。全部一致后点「下载 ZIP」。
5. 用 `index.csv` 配对文件、标题和完整网址。收到索引和图案的人都能读取内容。报告里的 MATCH 表示解码字节相符，NOT_VISITED 表示没有打开目的页。不能据此判断音频或视频内容正确。
6. 将 `proof.pdf` 按 100% 原大输出，核对 20 毫米标尺。对最终排好版的实物逐码扫描，人工核对可信的网址和内容，在 `manual-review.csv` 中登记结果。开始印刷前应保留原表和本次导出文件。

## Check the finished layout

Open [QRKiln Proof](../proof) with the final PDF and a CSV containing `page,url,label`. Include the cover in your page count. A Press `index.csv` works for checking occurrences only. Supply page numbers to detect a swap.

[中文实尺寸校样](proof-zh.pdf)　·　[核对书稿页码](../proof#中文使用)。在原始链接清单增加 page 列后即可检查错页。直接使用 Press 导出的文件索引只能核查网址和出现次数。中文校样用 26 毫米和 A4 生成，不同系统的文字轮廓可能有差别。

## Reproduce the example

From the repository root after `npm ci`, run `npm run press:samples`. To check the ZIP with a different scanner, use the dependencies in [tools/requirements-qa.txt](../../tools/requirements-qa.txt) in an isolated Python environment, then run

```sh
python tools/verify_press.py examples/press/press-60.zip examples/press/chapters.csv
```

The verifier expects the original two-column CSV with an English `url,label` header and an unmodified Press ZIP. It reads the graphics and proof pages locally. It does not follow the URLs.

[Optional project funding](https://app.royalty.dev/wkg1/qrkiln) goes into the project's contributor pool. Royalty adds a fee. The software and sample files remain free.
