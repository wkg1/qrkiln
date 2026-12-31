# QRKiln Proof

[![All eight pages from Soundings](pages.png)](https://qrkiln.deed.page/proof.html?lang=en)

[Check the book](https://qrkiln.deed.page/proof.html?lang=en) · [中文使用](#中文使用) · [Offline edition](https://github.com/wkg1/qrkiln/releases/latest)

## Catch a QR code on the wrong page

A typesetter has placed eight chapter codes in *Soundings*, an original, fictional coastal journal. Each chapter has a different recording. A scan of just the first and last pages looks fine. The middle tells another story.

1. Open [the sample reader](https://qrkiln.deed.page/proof.html?lang=en). Both the [galley PDF](galley.pdf) and [page list](expected.csv) are already loaded. Select **Check all pages**, or **Check the 8-page sample** on a small screen.
2. Select a finding. The preview jumps to the page with the code. A missing item takes you to its expected page if available. Select a code in the preview to see its record.
3. Open **Export review** to download an offline handoff sheet or a [CSV like this one](review.csv). Open the HTML in a browser and print at 100% on A4 or Letter. Disable browser headers and footers to avoid printing a file path.
4. Run **Check the corrected sample**. The [corrected PDF](fixed.pdf) has the same illustrations and chapters, with only the affected QR areas changed.

<details>
<summary>Answer key</summary>

| PDF page | Expected | Decoded | Correction |
| --- | --- | --- | --- |
| 2 | Harbour before dawn | First ferry | Swap with page 3 |
| 3 | First ferry | Harbour before dawn | Swap with page 2 |
| 5 | Sea salt | No code | Restore the missing image |
| 7 | The wind shifts | Along the reef | Replace the duplicate from page 6 |

The galley has seven scans. Four rows match. Five findings cover four pages because the replacement on page 7 creates both a missing URL and a surplus copy. The [handoff sheet](review-en.html) puts findings first. The corrected copy matches all eight records.

</details>

## A list that can detect swaps

Make a UTF-8 CSV with one line per required occurrence. Use the physical PDF page starting at 1, counting front matter, covers and blanks. Multiple rows can share a page or a URL. List a URL twice if you need two copies. Keep a header when using multiple columns. The title column is optional.

```csv
page,url,label
2,https://example.org/audio/002,Harbour before dawn
3,https://example.org/audio/003,First ferry
```

Use the standalone download ending in `-proof.html` for real work. Open it in a current desktop browser with JavaScript, WebAssembly and workers enabled. Select your PDF and CSV in either order. Changing one sample file removes the other to avoid pairing a sample with a client job. **Fine scan** raises the target from 144 to 216 pixels per inch. Large pages are scaled to a pixel budget and flagged for review.

A plain list of URLs, an unnumbered `url,label` table or the original [Press](../press) index only checks quantities and decoded values. Use a separate `page,url,label` list for placement. A leading zero in the page column is invalid. Preserve the URL spelling, including the trailing slash, case, query and percent escapes. A redirect cannot make two different values match.

- PDF limits are 64 MiB and 500 pages. Remove password protection only if authorized. The tool stops on rendering errors or after more than 500 decoded symbols.
- The list can contain 1–100 records, up to 256 KiB total, with HTTP or HTTPS URLs up to 512 UTF-8 bytes. The reader compares standard QR values. It does not combine multipart codes.
- Codes are matched on the requested page first. When a link occurs several times, a cross-page pairing identifies an unmatched occurrence, not its original identity. For positions on the same page, use [Compare PDFs](../revision) with an approved layout.
- The reports omit file names, chapter labels and URLs by default. **Include eligible URLs** adds links to the CSV only. Check this file before sharing. Unusable content stays hidden.
- `NOT_VISITED` means no destination was requested. Check the content at each address and test a printed copy under realistic conditions. A digital match does not certify print quality. Fonts, transparency, optional layers, unsupported elements and tiny or distorted graphics can affect rendering or decoding. Inspect the source PDF alongside the preview.

## 中文使用

[核对八页样书](https://qrkiln.deed.page/proof.html?lang=zh)　·　[原稿](galley.pdf)　·　[页码清单](expected.csv)　·　[修正版](fixed.pdf)　·　[中文交接单](review-zh.html)

进入工具后点击「核对全部页面」。手机上可用「核对样书 8 页」。选中错页记录会跳到实际读到该码的页面。没有读到时，先看清单要求放码的页码。浏览器中可以下载交接单和 CSV。打印交接单时关闭页眉页脚，避免显示本地路径。

样书第 2、3 页的码互换，第 5 页漏放，第 7 页重复放了第 6 页的码。第 7 页同时缺少应有的码，所以共有 5 条提示，涉及 4 页。「再核对修正版示例」应读到 8 个码且全部相符。示例链接不提供真正的音频。

实际项目请下载以 `-proof.html` 结尾的单文件离线版。点「换成我的文件」，选择 PDF 与清单，或直接粘贴表格。使用 UTF-8 编码，表头用 `page,url,label`，标题列可以省略。清单按实际需要出现的次数填写，页码从 1 开始，包含封面和空白页，不补零。可在同页放置多个码。程序先核对原页，再在其他页查找相同网址。

PDF 上限 64 MiB、500 页和 500 个读码结果。清单 1–100 行数据，最多 256 KiB。网址最长 512 个 UTF-8 字节，须是完整的 HTTP 或 HTTPS 网址。程序按原文比较，不改写大小写、斜杠或转义。无页码的清单和 Press 导出的 `index.csv` 只核对内容与次数，无法发现页码互换。

普通和精细模式的目标分辨率为 144 和 216 ppi。过大页面会限制渲染尺寸并提示复查。过小、变形或图层复杂的图形可能漏读，请对照原始文件。报告默认不含网址、标题和文件名。有签样时可用[双稿比对](../revision#两份-pdf-核对二维码)检查同页位置。请人工确认网址内容和实际印刷效果。

## Reproduce the checks

With Node 24, run `npm ci`, `npm run proof:demo`, `npm run bundle` and `npm test` from the repository root. The two PDFs are vector artwork without scripts, media or active links. Using the optional [QA dependencies](../../tools/requirements-qa.txt), run `python tools/verify_proof.py`. Pass the path to a workshop ZIP to compare its checker, examples and reports to the local outputs. The verifier uses PyMuPDF for rendering and ZXing-C++ natively. The browser uses PDF.js and the WebAssembly build of ZXing-C++.

[Optional project funding](https://app.royalty.dev/wkg1/qrkiln) goes to the contributor pool. Royalty adds a fee. All checks, downloads and reports are free.
