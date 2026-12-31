# A 100-label stock order with two wrong counts

[简体中文](README.zh-CN.md) · [Order CSV](order.csv) · [Sheet A](sheet-a.pdf) · [Sheet B](sheet-b.pdf) · [Corrected B](fixed-b.pdf)

Rivetmere Parts Depot needs six kinds of M6 bin label. Both A4 sheets have 50 readable Code 128 labels. **One hex nut label is missing and one extra wing nut label takes its place.** The words, printed SKU and barcode agree on every label.

![Detail of sheet B and the two counts. Hex nuts are 17 of 18 and wing nuts are 21 of 20.](stock.png)

## Check the handoff

Use `order.csv` as a quantity list in QRKiln Tally. Import `code` as text to preserve the leading zeros. Repeated SKUs are intentional. Choose **Code128** and compare the two PDFs together in the order below. Keep the two versions of B separate.

| Batch | Expected | Reads | Short | Over | Saved reports |
|---|---:|---:|---:|---:|---|
| A + B | 100 | 100 | 1 | 1 | [CSV](first.csv) · [English](first.en.html) · [中文](first.zh-CN.html) |
| A + corrected B | 100 | 100 | 0 | 0 | [CSV](fixed.csv) · [English](fixed.en.html) · [中文](fixed.zh-CN.html) |

Download the HTML to view or print it locally. The reports omit file names and SKU values. In the first CSV, filter `record` to `GROUP`. Data row 2 (`000214`) reads 17 of 18. Row 4 (`000418`) reads 21 of 20. Rows exclude the header. File 1 is A and file 2 is B.

Compare the two B sheets at **B-20**, row 4, column 5. This known edit explains the discrepancy. Counts alone cannot tell you which physical label to replace. The `LOCATION` rows list all reads by file, page and hit.

## Run offline

[Install the local CLI](../../docs/tally-cli.md). Copy the order and three PDFs into the installation folder. Run each command separately with new output names.

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list order.csv sheet-a.pdf sheet-b.pdf --csv trial-01.csv --html trial-01.html
```

Expect exit **3** for review. Keep A and replace only B.

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list order.csv sheet-a.pdf fixed-b.pdf --csv trial-02.csv --html trial-02.html
```

Expect exit **0**. Exit **2** means an error. Discard partial counts. The reports above use the 216 ppi default. Both checks also work with `--fine` at 288 ppi.

This fictional example checks the visible PDF page, including any trim waste. For a paper proof, print A4 at 100%, check the 25.4 mm ruler and cut at the perimeter marks. Each label measures 38.1 × 25.4 mm. Verify printed scans, actual inventory and any marketplace rules separately.

To rebuild from a source checkout with locked dependencies installed, run `node --import tsx tools/stock-demo.ts` at the repository root.
