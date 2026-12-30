[![QRKiln makes printable QR tags from a CSV](public/share.png)](https://wkg1.github.io/qrkiln/)

# QRKiln

[Open the studio](https://wkg1.github.io/qrkiln/) · [Offline download and sample files](https://github.com/wkg1/qrkiln/releases/latest) · [简体中文](README.zh-CN.md) · [Fund the project](https://app.royalty.dev/wkg1/qrkiln)

Turn a list of table links, inventory IDs or guest network details into finished QR tags. Get two-color **3MF** plates, watertight **STL** solids, outlined **SVG** files, transparent **PNG** proofs or actual-size **PDF** sheets. The whole job runs in your browser.

**Try a twelve-table order.** Open **Batch → Series**. Replace `https://example.com/menu?t={n}` with your own URL pattern. Use `TABLE {n}` for the caption and choose two digits. Preview each tag, then export 3MF for a 220 mm bed. The ZIP includes plate coordinates matched to the input rows. You can also import [this CSV](public/tables.csv).

### What you get

- Key tags with a hanging hole, rounded tiles, arches and discs. The metal ring is preview hardware.
- Up to 100 entries per batch. Paste one value per line, two spreadsheet columns, or UTF-8 CSV with `url,label` or `label,url` headers. Quote values containing commas. Each payload can be up to 512 UTF-8 bytes.
- A local scan check on the rendered design and warnings for small modules, narrow lettering and low contrast. The check never visits the link.
- Artwork with outlined text, including CJK when the device has a suitable font. No font installation at the cutter.
- English and Chinese interfaces. No account, analytics script or remote QR API.

| Job | Output | Workshop note |
| --- | --- | --- |
| Two materials | 3MF | Each tag is a two-part assembly. Check filament slots after import. |
| One extruder | Binary STL | Switch to the darker color after the base, 2.4 mm by default. |
| Laser | Cut SVG | Black fill for engraving, red hairline for cutting. Set the process order in your machine software. |
| Artwork | Color SVG or PNG | True-size vector paths or 2,400 px on the long side. |
| Print shop | A4 or US Letter PDF | Print at 100% and measure the 20 mm calibration line. |

The code contains the data itself. Anyone with a tag can read it, including Wi-Fi credentials. Use a guest network. For sensitive lists, open the standalone HTML file offline. The hosted page is served by GitHub Pages. External sites only receive a visit when you follow a link to them.

### What has been checked

A decoder reads the rendered contours back before export. The separate [sample verifier](tools/verify_samples.py) also reconstructs QR artwork from the **actual top triangles** of the exported STL and 3MF files. It checks dimensions, mesh validity, two-part alignment, flat artwork and the A4 sheet. The four reference designs passed 24 digital reads. No physical print has been tested here. Print and scan a single sample with your material, surface finish and lighting before running a batch.

### Build locally

Use Node 24 with npm. From the repository root, run

```sh
npm ci
npm run dev
```

For a full build, tests, standalone HTML and sample ZIP, run

```sh
npm test
npm run samples
npm run bundle
```

The web build is in `dist/`, and the portable files are in `release/`. For the optional independent checks, install the packages in [tools/requirements-qa.txt](tools/requirements-qa.txt) in an isolated Python environment and run `python tools/verify_samples.py`. The sample generator needs a CJK system font for the Chinese caption.

### Use and support

The code is [MIT licensed](LICENSE). You may sell pieces you make with your own content. Use links, names and designs you have permission to reproduce. Third-party licenses are included in the offline file and in [notices.txt](https://wkg1.github.io/qrkiln/notices.txt).

If QRKiln saved you a setup fee or helped finish an order, [support its contributors on Royalty](https://app.royalty.dev/wkg1/qrkiln). Contributions are optional. Royalty adds its own fee at checkout, collects funds for the repository and distributes them under its [funding rules](https://royalty.dev/docs/funding). Every export format stays free.

Developed with OpenAI Codex. Problems and reproducible examples are welcome in [Issues](https://github.com/wkg1/qrkiln/issues). Replace real passwords and customer data with dummy values before sharing.
