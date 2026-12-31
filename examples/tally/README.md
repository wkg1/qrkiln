# Seafold · 12 tickets, two wrong barcodes

[Interactive comparison](https://qrkiln.deed.page/tally.html) · [Open the sample](https://qrkiln.deed.page/proof.html?lang=en&mode=tally) · [CLI guide](../../docs/tally-cli.md) · [Warehouse quantities](../stock)

The type on the tickets runs from **000481** to **000492**. All 12 Code 128 symbols are readable. Two encode the wrong number. The ticket artwork and the event are fictional. These samples grant no admission.

![Ticket 07, printed number 000487, encoded value 000482](ticket-07.png)

1. Download the file ending in **-proof.html** or unzip **-tally.zip** from [Releases](https://github.com/wkg1/qrkiln/releases/latest). For a client job, work offline.
2. Open Proof, choose **Batch counts** and **Check 12 tickets**. The built-in PDFs are [A](sheet-a.pdf), [B](sheet-b.pdf), [C](sheet-c.pdf) in that order. The [order CSV](order.csv) has one unit per row. Keep codes as text.
3. Select **000482** and advance to the next occurrence. It appears on ticket 02 in A and ticket 07 in B. Compare the visible caption. Title, file name and decoded data are absent from the public [handoff](review-en.html) and [location CSV](review.csv).
4. Select **Recheck corrected set** to keep A, replace B with [fixed B](fixed-b.pdf) and C with [fixed C](fixed-c.pdf). The [handoff](matched-en.html) and [CSV](matched.csv) show 12 matches. Do not load both editions at once.

| Ticket | Caption | Machine read | Order result |
| --- | --- | --- | --- |
| [02](ticket-02.png) | 000482 | 000482 | Correct in A |
| [07](ticket-07.png) | 000487 | 000482 | Second copy in B, missing 000487 |
| [11](ticket-11.png) | 000491 | 000493 | Unlisted value in C, missing 000491 |

Twelve reads, nine order rows exactly matched, two units short and two extra. With **Repeats only**, 11 distinct values yield one repeated group. That check cannot discover the absent IDs.

## Reproduce from source

After `npm ci` with Node 24, run from the repository root. The first command returns 3 for review. The second returns 0. Pass `--fine` for a second check at 288 ppi instead of 216 ppi, subject to page limits.

```sh
node --import tsx tools/tallyCli.ts --format Code128 --list examples/tally/order.csv examples/tally/sheet-a.pdf examples/tally/sheet-b.pdf examples/tally/sheet-c.pdf
node --import tsx tools/tallyCli.ts --format Code128 --list examples/tally/order.csv examples/tally/sheet-a.pdf examples/tally/fixed-b.pdf examples/tally/fixed-c.pdf
```

- `npm run tally:demo` rebuilds the reports from real reads. `node --import tsx --test tests/tallyDemo.test.ts` checks the order, positions and rendered ticket details. The [stock sample](../stock) exercises multiple copies per SKU.
- [Artwork script](../../tools/tally_demo.py) uses ReportLab and the fonts from the project. Run `python tools/tally_demo.py --preview-only` with Poppler to render the supplied PDFs, or `--preview` to recreate them too. See the script header for Python versions. [Sheet A preview](tickets.png).
- The visible page can include trim waste. Tiny or touching codes may be missed. The tool does not read captions, open links, check print grades or validate actual tickets. Check a physical proof separately.

## 中文 · 票面连号，条纹里却重号

[切换查看三张票](https://qrkiln.deed.page/tally-zh.html) · [直接试查](https://qrkiln.deed.page/proof.html?lang=zh&mode=tally) · [中文命令行](../../docs/tally-cli.zh-CN.md) · [一百枚仓储标签](../stock/README.zh-CN.md)

票面印着连续的 000481 到 000492。打开「批量对账」，点「核对十二张票」。清单规定每种各一枚。选中 000482，点「下一处」。A 稿第 2 张和 B 稿第 3 张编码相同。C 稿第 3 张的条码读出清单外的 000493。因此，000487 和 000491 都没有读到。十二个读数里，清单九行刚好相符，另有一行超量、两行未读到和一个清单外编号。

[原稿交接单](review-zh.html)与[修正版交接单](matched-zh.html)均省略文件名、图像和码值。保留 A 稿，换用两个 fixed 文件，重新核对可得到十二行相符。没有清单时只能发现一组重复。票面号码来自已知设计稿，软件没有识别印字。可见整页内的裁切废边会计入，条码过小或紧贴时可能漏读。票样为虚构设计，不可用于入场。正式交印请做纸样实扫。
