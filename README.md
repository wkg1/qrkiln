<a href="https://qrkiln.deed.page/">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/demo-en.webp" type="image/webp">
    <img src="public/share.png" alt="Turn one CSV into 12 QR tags, compare the number of plates and scan the sliced paths before printing. Try QRKiln." width="100%">
  </picture>
</a>

# QRKiln

**[Make a weekly staff rota](https://wkg1.github.io/qrkiln/rota.html?lang=en)** · Use the [free Excel template](https://qrkiln.deed.page/weekly-staff-schedule.html) or a CSV to make one QR shift card per person. Highlight changes and save shifts to a phone calendar. [See the café example](examples/rota) or [get Rota offline](https://github.com/wkg1/qrkiln/releases/tag/rota-v1.1.0).

[Edit 12 table tags](https://qrkiln.deed.page/studio.html?template=tables&lang=en&from=workshop) · [Download the offline studio](https://github.com/wkg1/qrkiln/releases/latest) · [Windows & Scoop](docs/windows.md) · [See a finished order](examples) · [Command line](docs/cli.md) · [简体中文](README.zh-CN.md) · [Fund the project](https://app.royalty.dev/wkg1/qrkiln)

**[Check a print job](https://qrkiln.deed.page/tally.html)** against the barcode quantities in your order. Compare two editions of a PDF or catch QR codes on the wrong book pages. The [free offline tools](https://github.com/wkg1/qrkiln/releases/latest) work with your files locally.

Turn a list of table links, inventory IDs or guest network details into finished QR tags. Get two-color **3MF** plates, watertight **STL** solids, outlined **SVG** files, transparent **PNG** proofs or actual-size **PDF** sheets. The whole job runs in your browser.

Download the **offline.html** file from [Releases](https://github.com/wkg1/qrkiln/releases/latest) and open it in a modern browser. The studio includes fonts, geometry tools and a QR decoder. Non-Latin lettering uses available system fonts. Use only sample data in the [online demo](https://qrkiln.deed.page/studio.html?template=tables&lang=en&from=workshop), hosted by [deed.page](https://deed.page/privacy). Use the standalone file for customer jobs and Wi-Fi credentials.

**Start with a sample job**

- [Check a run of 100 labels](https://qrkiln.deed.page/tally.html#stock). Two sheets of 50, one shortage and one overrun.
- [Compare two label PDFs](https://qrkiln.deed.page/compare.html). Both sheets have six working QR codes. Find the two swapped labels and the 6 mm shift.
- [Find the misplaced codes in an illustrated PDF](https://qrkiln.deed.page/proof.html?lang=en). Check both the faulty and corrected versions on your device.
- [Fit 12 table tags on one 220 mm plate](https://qrkiln.deed.page/). Switch widths and compare the top layer after slicing.
- [Fit 20 inventory labels in a nine-slot jig](https://qrkiln.deed.page/jig.html). See which slots stay empty, download the SVGs or edit the layout.
- [Estimate a 12-piece order](https://qrkiln.deed.page/studio.html?template=estimate&lang=en&from=workshop). Adjust sample material and machine rates before exporting a customer proof.

For the complete set of examples, get the **workshop.zip** from [Releases](https://github.com/wkg1/qrkiln/releases/latest). Extract it and open `workshop/index.html`. Switch between 47 and 48 mm to see the actual plate count. Try the editable 12-table order, a 20-bin laser sheet or a guest Wi-Fi arch. The archive includes the studio and works offline.

### Check barcode counts across PDFs

[![100 labels with the wrong mix. One hex nut label short and one wing nut label over.](examples/stock/stock.png)](https://qrkiln.deed.page/tally.html#stock)

[**Try 100 labels**](https://qrkiln.deed.page/proof.html?lang=en&mode=tally&sample=stock) · [Try 12 tickets](https://qrkiln.deed.page/proof.html?lang=en&mode=tally) · [Sample sheets](examples/stock) · [Command line](docs/tally-cli.md)

Two sheets of 50 labels can still leave you short. In **Batch counts**, compare each barcode with its total on an order list. Select a finding to see the reads on the original PDFs, then recheck the corrected set. With no list, choose **Repeats only** to find IDs used more than once.

- Download the **-tally.zip** from [Releases](https://github.com/wkg1/qrkiln/releases/latest) for the tool and both jobs. Or open **-proof.html** on its own. No setup or account needed.
- Choose one format per run from Code 128, EAN-13, QR Code or Data Matrix. Add up to 50 PDFs and a UTF-8 `code,qty` CSV or TSV. Preserve leading zeros. Use the [ticket example](examples/tally) to check one copy per ID.
- CSV and printable reports omit filenames, images and decoded values. Keep your own file order and original list. The reader checks the visible page including trim waste and can miss small or touching codes. It does not check printed captions or physical stock. Scan a printed proof.

### QR codes for books and print

[![A sample chapter with a working QR graphic](examples/press/cover.jpg)](https://qrkiln.deed.page/press.html?lang=en)

[Try 60 chapters](https://qrkiln.deed.page/press.html?lang=en) · [Inspect the print kit](examples/press) · [Check the sample PDF](examples/press/proof.pdf) · [Use the press command](docs/press-cli.md)

**QRKiln Press** is a separate offline tool. Download the file ending in **-press.html** for client work. Paste a column of URLs or import a CSV to create numbered SVGs, PNGs, a URL index and an actual-size PDF. Each image is decoded after rendering. A blank checklist lets the proofreader record printed scans and destination checks. Press never opens the links. It includes them in `index.csv`.

### Compare QR codes in two PDFs

[**Try the six tea labels**](https://qrkiln.deed.page/proof.html?lang=en&mode=compare) · [Approved PDF](examples/revision/approved.pdf) · [Reprint](examples/revision/reprint.pdf) · [Comparison CSV](examples/revision/comparison.csv) · [Method and limits](examples/revision)

The same six URLs appear on the same page in both files. Two products have traded codes and a third has moved. QRKiln Proof compares the decoded text and the center of each code, highlights changes on both sheets and exports a report without the code contents. Use the corrected sample to check the fix. For private files, use **Compare PDFs** in the offline **-proof.html** download.

### Check QR codes after page layout

[![Eight original sample pages with QR codes and a missing image](examples/proof/pages.png)](https://qrkiln.deed.page/proof.html?lang=en)

[**Check the eight-page book**](https://qrkiln.deed.page/proof.html?lang=en) · [View the page list](examples/proof/expected.csv) · [See a real review CSV](examples/proof/review.csv) · [How it works](examples/proof)

The pictures can all be correct before layout and still end up on the wrong pages. In **QRKiln Proof**, compare a final PDF to a list of page numbers and URLs. Select a finding to see the page, then export a printable handoff sheet or a CSV. Both omit URLs and filenames by default. Recheck after corrections.

For a private job, download the file ending in **-proof.html** from [Releases](https://github.com/wkg1/qrkiln/releases/latest). Use PDF page numbers, counting covers. With a plain list of URLs you can compare contents and quantities only. Use Compare PDFs for positions within a page. Open each destination separately. Test a printed copy.

### A sample order for 12 tables

[See the CSV](public/tables.csv) · [Rotate the first STL](examples/table-01.stl) · [Review the proof](examples/sample-proof-en.pdf) · [Download both 3MF variants](examples)

<table>
<tr><td width="50%"><img src="examples/table-01.jpg" alt="Product rendering of yellow QR key tag TABLE 01"></td><td width="50%"><img src="examples/plate.png" alt="Twelve QR tags on one square build plate"></td></tr>
</table>

In **Batch → Series**, replace the sample URL with your own pattern. Keep `{n}` in the URL and caption. Use **Plates** to check the print run. Here, reducing the width from 48 to 47 mm lets 12 pieces fit on one 220 mm plate instead of two. The ZIP includes coordinates matched to each input row. Confirm the final size with your customer.

### Check the sliced plate before printing

A clean QR drawing can change in the slicer. In **G-code**, drop a PrusaSlicer text export and keep the same bed size and positions. QRKiln reconstructs the nozzle paths on this device, reads each code twice and compares both reads with its original row. A CSV report flags problems by number without copying customer data.

[![Simulated jsQR matches on twelve tags. Top layer 0/12 at 45° and 12/12 at 0°. All three relief layers together match at both angles.](docs/slice-check.png)](docs/slicer-test.md)

The [test settings and reader comparison](docs/slicer-test.md) explain why the two projections can disagree. Filament, glare and phone cameras still need a physical test. Keep a copy of the table, use the original arrangement and export plain text without arcs. QRKiln never sends instructions to a printer.

### Quote the order without sharing your cost sheet

Open **Guide → Try a sample quote for 12 tags**. Change a filament price or hourly rate, then download the [two-page customer proof](examples/sample-proof-en.pdf). With the example rates the tags cost USD 22.88 to make and the illustrative quote is USD 41.76 including shipping. [See the calculation](docs/pricing.md).

For your own order, go to **Export → Quote & proof**. Enter the whole job manually or accept every checked PrusaSlicer plate. A missing weight needs a material density. Save rates locally for repeat jobs. The proof shows your agreed unit price, shipping and total. Material costs, machine time, fees and margin stay out of the PDF.

### Engrave 20 different QR tags in a nine-slot jig

Open **Guide → Try 20 tags on a nine-slot laser jig** to see where the last two labels belong. For your own pre-cut blanks use **Export → Laser jig**. Set the first center, spacing and number of rows and columns. A first-load skip leaves selected starting positions empty. Duplicate codes require confirmation and keep their original rows.

<table>
<tr><td width="50%"><img src="examples/jig/load-003.png" alt="Load three has tags 019 and 020 in the first two slots and seven empty cells"></td><td width="50%"><img src="examples/jig/tray/tray.png" alt="The 3D-printable desktop sorting tray holding the same two tags"></td></tr>
</table>

[Get the 20-tag kit](examples/jig) · [Check the instructions](examples/jig/checklist-en.pdf) · [Inspect a partial load](examples/jig/load-003.svg) · [Customize the OpenSCAD sorting tray](examples/jig/tray)

The tool re-reads each finished SVG and checks placement and code bytes against the input. You get three black-only engraving files, a printable checklist, maps for the slots and ink bounds, and a reusable fixture preset. Check the artwork's position after import. The optional tray is for the packing bench only.

### What you get

- Key tags with a hanging hole, rounded tiles, arches and discs. The metal ring is preview hardware.
- Up to 100 entries per batch. Paste one value per line, two spreadsheet columns, or UTF-8 CSV with `url,label` or `label,url` headers. Quote values containing commas. Each payload can be up to 512 UTF-8 bytes.
- A local scan check on the rendered design and warnings for small modules, narrow lettering and low contrast. The check never visits the link.
- Artwork with outlined text, including CJK when the device has a suitable font. No font installation at the cutter.
- Customer proofs with optional unit price and shipping in USD, EUR, GBP or CNY. Download a 2,000 px square product rendering for your listings.
- A [downloadable CLI](docs/npm.md) with [scan and export options](docs/cli.md) and [agent skill](skills/qrkiln/SKILL.md) for turning recurring lists into checked files.
- English and Chinese interfaces. No account, analytics script or remote QR API.

| Job | Output | Workshop note |
| --- | --- | --- |
| Two materials | 3MF | Check both parts and filament slots after import. |
| PrusaSlicer | 3MF → PrusaSlicer | Select this variant to keep the relief above the base. Standard 3MF can flatten both parts in PrusaSlicer 2.9.8. |
| OrcaSlicer | 3MF → Standard | Assign light and dark filaments to the two parts manually. Check the sliced layers. |
| One extruder | Binary STL | Switch to the darker color after the base, 2.4 mm by default. |
| Pre-cut blanks | Laser jig | Fixed positions, no cutting paths. Verify every load against the ink bounds. |
| Laser | Cut SVG | Black fill for engraving, red hairline for cutting. Set the process order in your machine software. |
| Artwork | Color SVG or PNG | True-size vector paths or 2,400 px on the long side. |
| Print shop | A4 or US Letter PDF | Print at 100% and measure the 20 mm calibration line. |

The code contains the data itself. Anyone with a tag can read it, including Wi-Fi credentials. Use a guest network. For sensitive lists, open the standalone HTML file offline. The offline edition has no runtime network dependency. External sites only receive a visit when you follow a link to them.

### What has been checked

A decoder reads the rendered contours back before export. The separate [sample verifier](tools/verify_samples.py) also reconstructs QR artwork from the **actual top triangles** of the exported STL and 3MF files. It checks dimensions, mesh validity, two-part alignment, flat artwork and the A4 sheet. The four reference designs passed 24 digital reads.

[The 12-table PrusaSlicer test](docs/slicer-test.md) produced 15 layers at 0.2 mm and preserved all 12 positions. Some scans of the simulated paths failed depending on the reader and resolution. No physical print has been tested here. Print and scan a single sample with your material, surface finish and lighting before running a batch.

### Build locally

Use Node 24 with npm. From the repository root, run

```sh
npm ci
npm run dev
```

For a full build, tests, standalone HTML and sample ZIP, run

```sh
npm run samples
npm run bundle
npm test
```

Use `npm run test:proof` for the browser test kit covering comparison and batch counts. Run `npm run tally:demo` to regenerate the ticket reports or `npm run stock:demo` to regenerate the warehouse example. See [the label example](examples/revision) for independent decoding checks.

To regenerate the [twelve-table files](examples) with your local fonts, use `npm run workshop`. The web build is in `dist/`, and the portable files are in `release/`. For the optional independent checks, install the packages in [tools/requirements-qa.txt](tools/requirements-qa.txt) in an isolated Python environment and run `python tools/verify_samples.py`. Run `python tools/verify_workshop.py release/QRKiln-1.8.0-workshop.zip` for independent checks of the guide assets. Use `npm run jig` to regenerate the fixture artwork and `python tools/verify_jig.py examples/jig` to read the final engravings at three resolutions. Substitute the current archive name if needed. The sample generator needs a CJK system font for the Chinese caption.

To regenerate the two fictional book PDFs, run `npm run proof:demo`. Run `python tools/verify_proof.py` to compare their pages and the review report independently. The browser checker bundles its own PDF.js worker, image codecs, character maps and ZXing reader. Its notices are inside the standalone file under Guide → Licenses.

### Use and support

The code is [MIT licensed](LICENSE). You may sell pieces you make with your own content. Use links, names and designs you have permission to reproduce. The standalone files include third-party notices. The studio and Press notices are also in the generated `dist/notices.txt`.

If QRKiln saved you a setup fee or helped finish an order, [consider a one-time $5 contribution on Royalty](https://app.royalty.dev/wkg1/qrkiln). Contributions are optional. Choose the amount on the checkout page. A $5 contribution with the current $1 fee totals $6. Check the total before you pay. Royalty collects funds for the repository and distributes them under its [funding rules](https://royalty.dev/docs/funding). Every export format stays free.

Developed with OpenAI Codex. Problems and reproducible examples are welcome in [Issues](https://github.com/wkg1/qrkiln/issues). Replace real passwords and customer data with dummy values before sharing.
