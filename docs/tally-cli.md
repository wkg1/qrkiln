# QRKiln Tally for Node.js 24

[简体中文](tally-cli.zh-CN.md) · [Release files](https://github.com/wkg1/qrkiln/releases/latest)

Check how often each barcode occurs across a batch of local PDFs. The three Seafold sample sheets contain 12 tickets and 12 readable barcodes. Two expected values are missing. Run the original and corrected sets below to see how the handoff changes.

**Use trusted local files only.** The reader uses PDF.js in print mode over the entire visible page. Codes in bleed, registration areas or trim waste outside the `/TrimBox` can count. Prepare a copy cropped to the final pieces or verify the counts manually. Always scan a physical proof on the intended stock and device.

## Install in an empty folder

Download `qrkiln-tally-1.8.0.tgz` and `SHA256SUMS.txt` from the same release. Check the archive against the matching SHA-256 line before installing. Use `Get-FileHash ./qrkiln-tally-1.8.0.tgz -Algorithm SHA256` in PowerShell or `shasum -a 256 ./qrkiln-tally-1.8.0.tgz` on macOS or Linux.

Use a supported, patched Node.js 24 with npm. Work outside other Node projects. The commands below install locally. If PowerShell blocks scripts, use `npm.cmd` and `npx.cmd`.

```sh
npm install --ignore-scripts --include=optional --no-audit --no-fund --no-update-notifier ./qrkiln-tally-1.8.0.tgz
npx --offline --no -- qrkiln-tally --help
```

Installation needs the npm registry unless the dependencies and metadata are cached. With a populated cache add `--offline` to the install command. Include optional packages for the native canvas on this machine. Keep the two installed `.mjs` files and the dependency tree together. The actual checks run offline.

## Try the ticket run

Run each command separately from the installation folder. The sample folder contains **two alternatives for sheets B and C**. Never count all five files together as one order.

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list node_modules/qrkiln-tally/examples/tally/order.csv node_modules/qrkiln-tally/examples/tally/sheet-a.pdf node_modules/qrkiln-tally/examples/tally/sheet-b.pdf node_modules/qrkiln-tally/examples/tally/sheet-c.pdf --csv first.csv --html first.html --json first.json
```

Expect exit **3** and `status: "review"`. Nine of the twelve rows match. Ticket 000487 encodes 000482 again. Ticket 000491 encodes an unlisted 000493. The printed numbers still look right. In `first.csv`, look for two `MISSING` groups, one `OVER` and one `UNEXPECTED`. The report uses row and file numbers to keep the values private.

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list node_modules/qrkiln-tally/examples/tally/order.csv node_modules/qrkiln-tally/examples/tally/sheet-a.pdf node_modules/qrkiln-tally/examples/tally/fixed-b.pdf node_modules/qrkiln-tally/examples/tally/fixed-c.pdf --csv second.csv --html second.html --json second.json
```

Expect exit **0**, 12 matches, zero missing and zero excess. Open `second.html` to review the handoff. Report names must be new on every run.

## Check an order

Use one exact `--format` per run. Choose `Code128`, `QRCode`, `DataMatrix` or `EAN13`. Select one mode.

- `--list order.csv` compares the batch totals with a UTF-8 CSV or TSV. Use `code` alone for one of each, or `code,qty` for repeated quantities. Each code gets one row and each quantity is a positive integer. Data row 1 follows the header. Preserve leading zeros, capitalization and punctuation. Do not use blank records, leading or trailing spaces, embedded line breaks or hidden control characters.
- `--unique` checks the selected reads for repeats across all files. An absent value cannot be identified without a list.

```csv
code,qty
000481,2
000482,1
```

Supply PDF paths in the intended order or use `--dir` for one folder. Quote paths with spaces. Only files ending in `.pdf`, ignoring case, in that folder are selected. Sorting uses UTF-16 filename order, so `10.pdf` precedes `2.pdf`. Use zero-padded filenames or pass an explicit list. Use regular files in real directories. Symlinks, repeated references to the same file and hard-link aliases are rejected. Distinct copies count separately.

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format QRCode --unique --fine --dir "Approved batch" --csv totals.csv --html review.html
```

The command writes JSON to standard output. Add `--json result.json` for the same data in a file. `--csv` exports the job summary, file, page warning, group and location records. `--html` exports a printable review sheet with up to 24 flagged groups. Use CSV or JSON for the full list. Use `--lang zh` for Chinese HTML or `--lang en` for English, the default. Each report must use its corresponding extension in an existing directory. Files are never overwritten.

| Exit | Meaning | Action |
|---|---|---|
| 0 | `pass`, scan complete and checks passed | Verify placement, finishing and printed samples separately. |
| 3 | `review`, scan complete with issues | Inspect discrepancies, unsupported values, reduced resolution and pages with no reads of the selected type, even intentional blanks. |
| 2 | Input, processing or output error | Stop the handoff. A failed file can produce `incomplete` JSON and `PARTIAL` CSV rows. Discard provisional counts, fix the cause and rerun the entire batch. Invalid arguments may produce no JSON. |

In automation require exit 0, `complete: true` and `ok: true` together. Standard error uses short reasons. In JSON, `files[].id` maps `F01` to report file 1. Page and hit numbers start at 1 within each PDF. Keep the ordered file list locally. A group can have many locations. An empty page means no selected code was read. An unsupported hit cannot satisfy a list entry and is counted separately.

## Limits and safe operation

- Up to 50 PDFs, 64 MiB each, 256 MiB total. Up to 500 pages per file and 2,000 per batch. Up to 500 reads per page, 2,000 per file and 10,000 per batch. List size up to 2 MiB with at most 10,000 expected units. Each code must be a single plain UTF-8 value of 1–512 bytes.
- All four formats target 216 ppi by default (`quality: "normal"`) or 288 ppi with `--fine` (`quality: "fine"`). Both settings limit rendering to about 9.2 megapixels per page and 6,000 pixels on the long edge. Large pages may be downsampled. Even on standard sheets, tiny codes and closely spaced or overlapping bars can be missed. Check physical samples.
- Only the selected format counts. Multipart and binary data, GS1 field validation and EAN supplements are outside the check. EAN-13 uses the main 13 digits. Counts cannot establish position, sequence, matching captions, website availability or a print-quality grade.
- Each PDF gets a separate process. The time budget is 5 minutes per file and 15 per batch. V8 old space is limited to 512 MiB and resident memory is checked against 1 GiB between pages and after scanning. Native allocations can exceed that figure between checks. Process separation does not safely contain hostile PDFs.
- Use Node directly for private work. Barcode values, file names and paths are omitted from application reports and diagnostics. Shell history, process listings and wrappers can still record input paths. Protect the PDFs, list and reports. Counts and locations may be sensitive. No links are opened and the CLI does not send files to a printer.
- Keep the installation lockfile. For an upgrade verify a fresh release in a separate folder, install with scripts disabled and rerun both samples before switching production jobs. Do not mix versions or override individual decoder packages. A renderer mismatch or missing native module can leave the batch incomplete.

## Build and support

From a trusted source checkout with locked dependencies installed, run `npm run pack:tally`. The local archive appears under `release/`. The package contains the MIT license, third-party notices, two entry points, both guides and the six public sample files.

All checks are free. `npm fund` lists an [optional Royalty contribution](https://app.royalty.dev/wkg1/qrkiln) to the contributor pool. Royalty adds a fee. Contributions confer no product, service or entitlement.
