# QRKiln command line

Check a whole customer list before you cut or print. The CLI runs on your own machine, uses the same outlines and file writers as the [studio](https://github.com/wkg1/qrkiln/releases/latest), and works without a browser or a local server.

## Try a twelve-table order

Use Node 24 and npm from the repository root. Install the locked dependencies once with `npm ci`, including development dependencies. After installation the commands run offline.

```sh
node --import tsx tools/cli.ts public/tables.csv --width 47 --strict --check
node --import tsx tools/cli.ts public/tables.csv --width 47 --strict --prusa --out plates.zip
node --import tsx tools/cli.ts public/tables.csv --width 47 --strict --format pdf --out proof.pdf
```

These examples use the [sample table](../public/tables.csv). The first command writes no file. The second packs 12 PrusaSlicer 3MF tags onto one 220 mm square bed. The last command creates an A4 print sheet. Print the PDF at 100% and measure its 20 mm scale before producing a batch.

Use a **new output filename** in an existing folder. The CLI never overwrites a file and never creates directories. Quote paths with spaces. A Windows example is

```powershell
node --import tsx tools/cli.ts "C:\Orders\Table list.tsv" --shape tile --width 54 --plate 256 --out "C:\Orders\Table plates.zip"
```

Prefer a packaged command? See [using the downloadable CLI](npm.md) for the Node 24 package. It accepts the same options as the source commands here.

## Input

Supply one regular local UTF-8 CSV or TSV file, or use `-` for piped standard input. A UTF-8 BOM is accepted. The limit is 100 data rows and 1 MiB per run. An optional caption becomes part of the artwork.

```csv
payload,label
https://example.org/menu?t=01,TABLE 01
"Box 22, shelf 8",STOCK
```

- Without headers use `payload` or `payload,label` in that order. With headers you may reverse the columns. `url` also works as a payload header.
- Quote CSV values containing commas, double quotes or line breaks. Double literal quotes inside a quoted field. Keep the column count consistent.
- Each payload can contain up to 512 UTF-8 bytes. Keep captions to 32 characters or fewer. Install a local font covering any non-Latin characters and inspect a proof.
- Data is encoded as supplied. No link is opened. Never put customer data or credentials in command arguments. For private jobs, use a protected input file or pipe data from a trusted local process. Anyone with a finished design can read its QR code.

For a single tag, a POSIX shell can redirect a one-row table into the CLI.

```sh
node --import tsx tools/cli.ts - --shape arch --format stl --out counter.stl < single.csv
```

## File formats

| `--format` | One tag | Two or more tags |
| --- | --- | --- |
| `3mf` (default) | `.3mf` with base and relief | `.zip` of packed plates and `placement.csv` |
| `stl` | `.stl` with one solid | `.zip` with a solid per row |
| `svg` | `.svg` with lettering as paths | `.zip` with artwork per row |
| `cut` | `.svg` with black engraving and red cut paths | `.zip` of packed SVG sheets and `placement.csv` |
| `png` | `.png` with transparent background | `.zip` with a proof per row |
| `pdf` | `.pdf` print sheet | One `.pdf` with as many pages as needed |

The output suffix must match the table. Placement coordinates are millimetres from the lower left corner of the bed. Packed plates have 3 mm gaps and 4 mm margins. One tag exports at its own dimensions. When you explicitly set `--plate`, the CLI also checks that a single tag fits.

## Settings

Use `node --import tsx tools/cli.ts --help` for a compact reference. All sizes are in millimetres.

| Option | Values | Default |
| --- | --- | --- |
| `--shape` | `keytag`, `tile`, `arch`, `disc` | `keytag` |
| `--width` | 32–160 | 48 |
| `--base` | 1–8 | 2.4 |
| `--relief` | 0.2–2 | 0.6 |
| `--nozzle` | 0.2–1 | 0.4 |
| `--ecc` | `L`, `M`, `Q`, `H` | `M` |
| `--background`, `--ink` | Six hexadecimal digits each | `FFCF36`, `22231F` |
| `--plate` | Square bed side, 40–2000, for `3mf` or `cut` | 220 |
| `--paper` | `a4` or `letter`, PDF only | `a4` |

**For PrusaSlicer use `--prusa` with `--format 3mf`.** It groups each tag into one object with two parts for slots 1 and 2. Standard 3MF uses assemblies that PrusaSlicer 2.9.8 may flatten onto the bed. With a 2.4 mm base and 0.6 mm relief, verify the full height reaches 3.0 mm. This is geometry only. Choose your own machine, bed and material settings.

The color settings affect the scan check and full-color formats. Check filament assignments after importing 3MF. With single-color STL, plan a material change immediately after the base layer stack. Check your laser's process order before running cut SVG.

## Checks and automation

Every export checks each rendered tag against its original payload. A failed scan blocks the entire output. Use `--check` instead of `--out` for a dry run. Add `--strict` to either mode to also block on small modules, small lettering or low contrast. These checks use a digital rendering. Test one physical sample with the intended material and lighting.

Completed checks print one JSON line to standard output. The arrays contain one-based tag numbers, excluding headers and blank lines. The CLI does not echo source data, labels or file paths.

```json
{"tags":12,"verified":12,"failed":[],"smallModules":[],"smallLabels":[],"lowContrast":[],"written":false}
```

| Exit code | Meaning |
| --- | --- |
| 0 | Checks passed. For export, `written` is true. |
| 1 | File, renderer or export error. Check that the destination is new and writable. |
| 2 | Invalid options, table, tag data or plate fit. Check the diagnostic on standard error. |
| 3 | A scan failed, a slice needs review or strict checks found a warning. No file was written. |

If a scan fails, try a shorter payload, a wider tag or darker ink on a light background. For large exports, split the input into smaller jobs. Before sending a job downstream, check the exit code and `written`.
## Check a sliced plate

After slicing the [12-tag example](../examples) with **PrusaSlicer**, export plain text G-code in millimetres with arcs and binary output disabled. Keep the original plate arrangement. Supply the same rows, dimensions, shape and bed used in the export.

```sh
node --import tsx tools/cli.ts public/tables.csv --width 47 --plate 220 --check --gcode plate.gcode
```

Only `--check` accepts `--gcode`. If the whole plate was centered by the slicer, add `--centered`. Select a later plate with `--plate-index 2` or the appropriate one-based number. For a single item, the original 3MF starts at the origin and a centered import needs `--centered`. Individual rearrangement, rotation, mixed heights and other G-code dialects are outside this check.

The top-level `verified` count covers **designs in the table**. Within `slice`, `matched` counts the **tags on the selected plate** that match in both projections. A row marked `fragile` gives one matching projection, `wrong` decodes to different data, `unreadable` yields no read and `missing` has no detected relief. A tool or height discrepancy, missing base, extra layer or estimated line width can also set `slice.review` and exit 3 even with readable codes. The `above` and `noBase` lists use original tag numbers. No source values, filenames or machine comments are printed.

This reads files only. It never runs G-code or connects to hardware. It supports up to 64 MiB, 4,096 layers and a million model extrusion segments. It assumes dark relief on a light base. Inspect actual materials, tool changes, machine instructions and the first print separately. See the [reader comparison](slicer-test.md) for limitations.
