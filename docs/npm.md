# QRKiln CLI for a workshop

Install the command-line tool from a [QRKiln release](https://github.com/wkg1/qrkiln/releases/latest). A sample order for 12 tables comes with it. You can scan the designs, export a print plate, and check the sliced paths on the same computer.

## Install once

Use **Node.js 24 with npm**. Put the release's `qrkiln-cli-1.6.0.tgz` and `SHA256SUMS.txt` in a new folder outside any existing Node project. Use the exact archive name from your release. Compare its SHA-256 digest with the matching line in the checksum file. On Windows use `Get-FileHash ./qrkiln-cli-1.6.0.tgz -Algorithm SHA256`. On macOS or Linux use `shasum -a 256 ./qrkiln-cli-1.6.0.tgz`.

Run these commands in that folder. They install the downloaded file locally and display the command reference.

```sh
npm install --ignore-scripts --include=optional --no-audit --no-fund --no-update-notifier ./qrkiln-cli-1.6.0.tgz
npx --offline --no -- qrkiln --help
```

The first install needs network access unless npm has already cached the exact renderer and its native package for your platform. In that case, add `--offline` to `npm install`. Keep optional dependencies enabled. The archive includes Manrope for Latin text. Install a matching system font for other scripts and inspect the result before production. If PowerShell blocks npm scripts, use `npm.cmd` and `npx.cmd`.

## Print QR graphics for a book

The `press` command creates SVG and PNG pairs, a proof PDF, a URL index, a digital report and a blank checklist. Try it with the twelve public links bundled with this package.

```sh
npx --offline --no -- qrkiln press node_modules/qrkiln-cli/tables.csv --check
npx --offline --no -- qrkiln press node_modules/qrkiln-cli/tables.csv --out artwork.zip
```

The index includes the actual links and captions. Each graphic is read back and compared with its source URL. No link is visited. Check trusted destinations manually and test the final layout on paper. See the [print command reference](https://github.com/wkg1/qrkiln/blob/main/docs/press-cli.md).

## Make the sample order

Stay in the installation folder. The first command should return `"verified":12` and `"written":false`. Continue only on exit code 0. Each export needs a fresh output path.

```sh
npx --offline --no -- qrkiln node_modules/qrkiln-cli/tables.csv --width 47 --strict --check
npx --offline --no -- qrkiln node_modules/qrkiln-cli/tables.csv --width 47 --strict --prusa --out "Table plates.zip"
npx --offline --no -- qrkiln node_modules/qrkiln-cli/tables.csv --width 47 --strict --format pdf --out "Table proof.pdf"
```

The ZIP contains the two-part 3MF plate and a placement map. Print the PDF at 100% and check the 20 mm reference line. To inspect the sliced plate, preserve the layout in PrusaSlicer on a 220 mm square bed. Export plain text G-code without arcs, then run

```sh
npx --offline --no -- qrkiln node_modules/qrkiln-cli/tables.csv --width 47 --check --gcode "Table plate.gcode"
```

Keep the same design settings and input order. The inspector reads the text file locally. Exit code 3 means the result needs review. A passing digital check still needs a physical test print and scan. See the [slicing study](https://github.com/wkg1/qrkiln/blob/main/docs/slicer-test.md) for examples.

## Send a customer the agreed price

To include usage estimates for a **single plate** in your local diagnostic JSON, add `--usage` to the G-code check. Never treat a missing weight as zero. The offline studio can combine accepted plates, ask for missing densities, and [estimate a whole order](https://github.com/wkg1/qrkiln/blob/main/docs/pricing.md). Review the proposed price first.

For the English example, save the following **fictional, approved amounts only** as `demo-quote.json` in the installation folder. Keep rate cards and internal costs separate.

```json
{
  "shop": "QRKiln Studio · Sample quote",
  "reference": "DEMO-012",
  "lang": "en",
  "currency": "USD",
  "unit": "2.98",
  "shipping": "6.00",
  "showPrice": true
}
```

```sh
node ./node_modules/qrkiln-cli/qrkiln.mjs node_modules/qrkiln-cli/tables.csv --width 47 --strict --format proof --proof demo-quote.json --out sample-order.pdf
```

The two pages should each show USD 41.76 for the order. Print the separate actual-size PDF if dimensions matter.

## Process private jobs

Use a protected local CSV or TSV with `payload,label` headers. The label is optional. For sensitive jobs invoke Node directly to keep filenames out of npm logs. Supply the data in the file or on standard input, never as command arguments.

```sh
node ./node_modules/qrkiln-cli/qrkiln.mjs "Order list.csv" --strict --check
```

The CLI works offline and reports row numbers without copying input values into diagnostics. Treat exported files as sensitive because the QR codes are readable. The [command reference](https://github.com/wkg1/qrkiln/blob/main/docs/cli.md) covers settings and formats. Replace the source command `node --import tsx tools/cli.ts` in those examples with the installed command above.

## Support the project

All formats are free. `npm fund` can list the [optional Royalty link](https://app.royalty.dev/wkg1/qrkiln) for this local package. Royalty adds a fee and allocates support to the repository contributor pool.

## Build from source

From a checkout with locked dependencies installed via `npm ci`, run `npm run pack:cli`. The local archive goes into `release/`. Its filename and native renderer version come from the project manifest. The package contains the MIT license, third-party notices, an executable, the font, this guide and the demo CSV. Packaging runs offline with lifecycle scripts disabled.
## Laser jig

For pre-cut labels, download `items.csv` and `jig.json` from the [nine-slot example](https://github.com/wkg1/qrkiln/tree/main/examples/jig) or use your own local files. Check the dimensions against your fixture. Keep the same flags when switching from a dry run to export.

```sh
npx --no -- qrkiln items.csv --format jig --jig jig.json --shape tile --width 40 --check
npx --no -- qrkiln items.csv --format jig --jig jig.json --shape tile --width 40 --out jig.zip
```

The example reports 20 verified designs and 20 final SVG checks, with 9, 9 and 2 filled slots across three loads. Review the instructions in the ZIP before import. To handle intentionally repeated codes, see [fixed laser jig settings](https://github.com/wkg1/qrkiln/blob/main/docs/cli.md#lay-out-a-fixed-laser-jig).
