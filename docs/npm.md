# QRKiln CLI for a workshop

Install the command-line tool from a [QRKiln release](https://github.com/wkg1/qrkiln/releases/latest). A sample order for 12 tables comes with it. You can scan the designs, export a print plate, and check the sliced paths on the same computer.

## Install once

Use **Node.js 24 with npm**. Put the release's `qrkiln-cli-1.2.0.tgz` and `SHA256SUMS.txt` in a new folder outside any existing Node project. Use the exact archive name from your release. Compare its SHA-256 digest with the matching line in the checksum file. On Windows use `Get-FileHash ./qrkiln-cli-1.2.0.tgz -Algorithm SHA256`. On macOS or Linux use `shasum -a 256 ./qrkiln-cli-1.2.0.tgz`.

Run these commands in that folder. They install the downloaded file locally and display the command reference.

```sh
npm install --ignore-scripts --include=optional --no-audit --no-fund --no-update-notifier ./qrkiln-cli-1.2.0.tgz
npx --offline --no -- qrkiln --help
```

The first install needs network access unless npm has already cached the exact renderer and its native package for your platform. In that case, add `--offline` to `npm install`. Keep optional dependencies enabled. The archive includes Manrope for Latin text. Install a matching system font for other scripts and inspect the result before production. If PowerShell blocks npm scripts, use `npm.cmd` and `npx.cmd`.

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

## Process private jobs

Use a protected local CSV or TSV with `payload,label` headers. The label is optional. For sensitive jobs invoke Node directly to keep filenames out of npm logs. Supply the data in the file or on standard input, never as command arguments.

```sh
node ./node_modules/qrkiln-cli/qrkiln.mjs "Order list.csv" --strict --check
```

The CLI works offline and reports row numbers without copying input values into diagnostics. Treat exported files as sensitive because the QR codes are readable. The [command reference](https://github.com/wkg1/qrkiln/blob/main/docs/cli.md) covers settings and formats. Replace the source command `node --import tsx tools/cli.ts` in those examples with the installed command above.

## Build from source

From a checkout with locked dependencies installed via `npm ci`, run `npm run pack:cli`. The local archive goes into `release/`. Its filename and native renderer version come from the project manifest. The package contains the MIT license, third-party notices, an executable, the font, this guide and the demo CSV. Packaging runs offline with lifecycle scripts disabled.
