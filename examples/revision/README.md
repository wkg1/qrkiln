# Compare QR codes in two PDFs

[Try the six-label example](https://qrkiln.deed.page/proof.html?lang=en&mode=compare) · [Reveal changes](https://qrkiln.deed.page/compare.html) · [中文说明](#两份-pdf-核对二维码)

<a href="https://qrkiln.deed.page/compare.html"><img src="reprint.png" width="460" alt="Six original mountain tea labels arranged in two columns on an A4 sheet. Each has a QR code beside its name."></a>

Each PDF has one page and six different URLs. A list of URLs and page numbers would match both editions. A print operator also needs to know which product each code belongs to.

| Sheet | Compare with the approved file | Expected result |
|---|---|---|
| [Approved](approved.pdf) | Layout reference | All six designs have the intended URL |
| [Reprint](reprint.pdf) | Two labels swap data. A third code moves. | 2 changed, 1 moved and 3 matched |
| [Corrected](corrected.pdf) | Label codes restored, revision number updated | 6 matched |

1. Open **Compare PDFs**, choose **Check six labels** and leave the tolerance at 1 mm.
2. Select a finding. **Detail** gives you a pair of magnified windows at the same scale. For far-apart or cross-page pairs, each window is centered separately.
3. Look at labels 02 and 05. Ember Tor points to Goldwing's brew notes and Goldwing points to Ember Tor's. Label 06, Blue Tarn, still has the correct content. Its center moved left from 182 to 176 mm on the sheet.
4. Choose **Export review** for the [actual printable handoff](comparison-en.html) or the [CSV](comparison.csv) from this example. Then **Check the corrected sample**. The changed footer is outside the QR comparison.

The tea collection and brewing links are fictional. The codes hold `https://example.org/tea/01` through `/06`. No real instructions or product claims are attached.

### What the results mean

- Open a downloaded copy of the file ending in **-proof.html** from [Releases](https://github.com/wkg1/qrkiln/releases/latest) for private work. Choose the approved PDF for A and the revision for B. Start at page 1, including covers and blanks. Scan numbers are assigned within each file. They can change if a detection is missing or two symbols are at similar heights.
- Each input may have 1–500 pages, up to 500 reads and a file size of up to 64 MiB. We compare nonempty, single-message UTF-8 data up to 512 bytes. Other reads need manual review.
- Center coordinates are estimates in millimeters from the top left of the visible, rotated page. X increases to the right and Y down. The normal and fine targets are 144 and 216 ppi. Large pages can be capped. The CSV keeps extra digits for comparisons and does not imply physical measurement precision.
- Choose 0.5, 1, 2 or 5 mm. Within the selected radius on the same page, match identical contents first, then pair differing contents as **Changed**. Remaining identical reads are paired as **Moved**, first on the same page and then across pages. Each pass favors more matches, then shorter distances. Identical copies do not carry individual identities.
- An unmatched read can be a real removal or addition, or a detection error. Added and lost pages, changes in width or height over 0.5 mm, resolution caps, unsupported reads and empty scans require review. A clean result is limited to what was read. Shared errors, codes missed on both sides, symbol resizing, rotation in place or other artwork changes can go undetected.
- The comparison and both reports omit QR contents. Reports also omit names and images. Close the job or clear both files to release the previews. Disable print headers and footers if the local path is private. Inspect destinations separately and test a printed copy.

### Reproduce the case

From the project root with Node 24 and the project dependencies installed, run `npm run revision:demo` to rebuild the PDFs. Add `-- --preview` with Poppler's `pdftoppm` available to render both PNGs. The supplied reports are real browser exports from a normal scan. Scan order and the last digits can differ by renderer.

```sh
npm run test:proof
```

Open the printed local address and choose **Run comparison tests**. The browser uses only synthetic files. For independent PDF decoding install [the QA dependencies](../../tools/requirements-qa.txt) in an isolated environment, then run `python tools/verify_revision.py`. Add `--poppler` for a second renderer or include the path to a workshop ZIP to verify its contents too.

## 两份 PDF 核对二维码

[对照虚构的六款茶标](https://qrkiln.deed.page/compare-zh.html) · [直接开始核对](https://qrkiln.deed.page/proof.html?lang=zh&mode=compare) · [中文交接单](comparison-zh.html)

签样和重印稿都有六个网址，全部印在第 1 页。即使逐个扫码、核对网址与次数，也可能看漏商品之间的换码。

1. 在「对比两份 PDF」选择「比对六款茶标」，默认中心容差 1 mm。
2. 点击复核项，再点「看细节」。02 红茶和 05 黄茶互换了内容。06 的内容正确，码中心距左边从 182 mm 变为 176 mm，向左偏移 6 mm。
3. 导出交接单或逐项 CSV。再点「再核对修正版示例」，应显示六个相符。页脚修订号的改变不在检查范围内。

[签样](approved.pdf) · [重印稿](reprint.pdf) · [修正版](corrected.pdf) · [逐项报告](comparison.csv)

**使用客户文件时**，先从[发行页](https://github.com/wkg1/qrkiln/releases/latest)下载文件名以 `-proof.html` 结尾的离线工具。A 选核准的签样，B 选重印稿。每份文件最多 64 MiB、500 页、500 个读数，支持单个二维码内 1–512 字节的 UTF-8 内容。坐标从旋转、裁切后可见页面的左上角开始，以毫米表示。A、B 编号是各自的扫描顺序，和商品编号不一定相同。

同页容差内优先配对相同内容，再查原位置的换码。剩余相同内容先在同页、再跨页找移位。重复内容的配对请人工确认。页数变化、宽高变化超过 0.5 mm、渲染受限、无法比对或没有读数都会提示复核。双稿模式的两种报告都不含二维码原文、文件名或图像。

普通和精细扫描的目标分辨率分别为 144、216 ppi。毫米值按像素估算，CSV 保留多位小数供复算。两份稿件都放错或都漏读、原位旋转、尺寸及其他图文改变等情况可能无法识别。交印前请确认签样与实际目标内容，按实物尺寸打样扫码。
