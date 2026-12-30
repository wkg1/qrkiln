# QRKiln Press for the command line

Turn a table of public links into numbered SVG and PNG files, an actual-size proof and a checklist. Press works offline after installation. It never visits a destination.

## Check a book before export

With the [local CLI package](npm.md) installed, save your table as `Book.csv` in the installation folder. Run the first command and check that it exits with code 0. Keep the same settings for export.

```sh
node ./node_modules/qrkiln-cli/qrkiln.mjs press Book.csv --check
node ./node_modules/qrkiln-cli/qrkiln.mjs press Book.csv --out codes.zip
```

From a source checkout, use Node 24 and install the locked dependencies once with `npm ci`. Try the [60-chapter sample](../examples/press/chapters.csv).

```sh
node --import tsx tools/cli.ts press examples/press/chapters.csv --check
node --import tsx tools/cli.ts press examples/press/chapters.csv --out chapters.zip
```

Expect `"verified":60` and `"matched":120`. Each chapter has two graphics. The preflight builds the same proof and ZIP in memory and returns `"written":false`. Export repeats the checks. Use a fresh `.zip` name in an existing local folder. Press never overwrites an existing file.

## Prepare the table

Supply one regular local UTF-8 CSV or TSV file, or pass `-` to read from a pipe. The limit is 256 KiB and 1 to 100 data rows. A UTF-8 BOM is accepted.

```csv
url,label
https://example.org/audio/001,The tide line
"https://example.org/audio/002?parts=1,2","Harbour, before dawn"
```

- Use `url` with an optional `label`. With headers you can reverse the columns. Without headers put the URL first. Keep a consistent column count and quote CSV values containing commas.
- Use HTTP or HTTPS URLs of at most 512 UTF-8 bytes. Do not include credentials, secrets or private access tokens. Keep labels to 96 characters or fewer and avoid spreadsheet formula prefixes.
- Press keeps source order. Each row gets its own file pair. The ZIP's `index.csv` contains the original links and labels. Anyone with the artwork can scan the codes. Share the package only with intended recipients.

## Set print dimensions and numbering

```sh
qrkiln press Book.csv --width 30.5 --dpi 600 --ecc H --prefix track --start 41 --paper letter --lang en --check
```

Here `qrkiln` stands for the installed command above. Use `qrkiln press --help` for a short reference.

| Flag | Meaning | Default |
| --- | --- | --- |
| `--width` | Side in mm, including four white modules per edge. Enter 12 to 60 in 0.1 mm steps. | `26` |
| `--dpi` | Minimum PNG resolution at that size, `300` or `600`. | `600` |
| `--ecc` | Error correction `M`, `Q` or `H`. | `Q` |
| `--prefix` | 1–16 ASCII letters, digits, underscores or hyphens, starting with a letter. | `chapter` |
| `--start` | First number, 1–9999. The last number must also fit. | `1` |
| `--paper` | Proof sheet size, `a4` or `letter`. | `a4` |
| `--lang` | Instructions and proof headings, `en` or `zh`. The proof falls back to English if Chinese outlines are unavailable. | `en` |

The example starts at `track-041`. If the final number needs four digits, all numbers use four. The batch shares one QR version and module pitch. Each PNG rounds up to whole pixels per module, so its effective resolution can exceed the requested minimum. Place the artwork at the selected physical size and keep the white margins intact.

## Interpret the result

Read the process exit code first. A successful check or a review request prints one JSON line. File errors and invalid inputs produce a short diagnostic on stderr. Diagnostics omit paths, links, captions and filename prefixes.

| Exit | Meaning |
| --- | --- |
| `0` | Checks passed. For export, verify `written` is true. |
| `1` | File, renderer or export error. Check permissions, dependencies, free space and the output name. |
| `2` | Invalid arguments or input. Fix the setting or table. |
| `3` | A graphic failed to read, or the job needs review. No ZIP was written. |

`rows` counts data rows. `verified` counts pairs that passed both scans. `matched` counts individual graphics that passed. Press compares each module center and the decoded URL bytes. A failed read stops the run. `failed` identifies the one-based data row and format. Neither review flag can bypass a failed scan.

- `repeated` lists each duplicate's `row` and the first matching `firstRow`. Check the source table. Use `--keep-repeats` only for deliberate repeats.
- `smallModules` means the pitch falls below the 0.3 mm review threshold. Try `--width` with `suggestedWidthMm`, or explicitly accept the smaller modules with `--allow-small`. Increasing PNG density alone keeps the same physical pitch.
- `required` lists any outstanding review flags. Keep the flags on both the check and export commands. `linkCheck` stays `NOT_VISITED` even when all graphics match.

## Check the physical copy

Use the SVGs for vector layout or the monochrome PNGs for raster workflows. Cross-check `index.csv` against `report.csv`. Print `proof.pdf` at 100% with page fitting disabled and measure the 20 mm reference. Scan the finished layout with a target phone and review trusted destinations against the book. Record those results in `manual-review.csv`. The CLI checks the digital SVGs and PNGs. It cannot verify a printed copy, a page layout or the content behind a link.
