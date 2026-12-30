# A 12-tag slicing check

We used the [demo CSV](../public/tables.csv) and [PrusaSlicer 3MF](../examples/12-tables-prusa.3mf) to check that a real slicer preserved the plate. This is a digital toolpath check. It does not simulate material spread, glare, stringing, or your camera.

| Setting | Test value |
| --- | --- |
| Slicer | PrusaSlicer 2.9.8, Windows x64 command line |
| Plate | 220 × 220 mm, no rearrangement or skirt |
| Tag | 47 × 67.445 mm, light base 2.4 mm, dark relief 0.6 mm |
| Nozzles | Two 0.4 mm nozzles |
| Layers | First and later layer heights 0.2 mm |
| 3MF file SHA-256 | `0ded4a78e61641d8f18312e761ed52e4cc73426fa1860c96203e0527bd7a56d2` |

All 12 placements matched [placement.csv](../examples/placement.csv). PrusaSlicer imported 12 objects with two parts each. The slicer finished without warnings and produced 15 layers. The base used tool 0 up to 2.4 mm. The first layer of relief used tool 1 at 2.6 mm. The final layer reached 3.0 mm.

The same test with the [standard assembly](../examples/12-tables-standard.3mf) in PrusaSlicer 2.9.8 dropped the relief to the bed. Use the **PrusaSlicer** option for this slicer, or print a single solid STL with a material change.

### What the scanner saw

We projected 113,671 dark-material extrusion segments onto a white background, using their indicated line widths. Each crop was compared against the corresponding CSV payload. The combined three-layer projection models an opaque pattern viewed from above. Testing an isolated top layer makes gaps in individual paths more visible.

| Path projection | ZXing, 20 px/mm | ZXing, 5 px/mm | OpenCV, 20 px/mm |
| --- | --- | --- | --- |
| Three relief layers combined | 12/12 | 12/12 | 9/12 |
| Top layer alone | 0/12 | 12/12 | 1/12 |

### Follow-up at higher precision

The two-perimeter setting first looked promising when we rasterized the paths directly at 20 px/mm. That improvement depended on how we rounded line widths. We repeated the top layer test by rasterizing at **80 px/mm** and downsampling, with the same 12 payloads in both a browser export and a CLI export. At nominal extrusion widths the two files gave matching results.

| Top surface settings | ZXing at 20 px/mm | ZXing at 5 px/mm | OpenCV at 20 px/mm | OpenCV at 5 px/mm |
| --- | --- | --- | --- | --- |
| 3 perimeters, 45° fill | 0/12 | 0/12 | 0/12 | 0/12 |
| 2 perimeters, 45° fill | 10/12 | 12/12 | 0/12 | 10/12 |
| 3 perimeters, 0° fill | 12/12 | 12/12 | 12/12 | 12/12 |

At 0° fill, both readers also decoded all 12 at 95% and 105% simulated line width. This makes **0° fill** worth testing on this design. Always inspect a physical sample. The model assumes the relief is dark regardless of actual filament, lighting or extrusion.

### Check the sliced result in QRKiln

![The top-layer simulation improved from 0 of 12 at 45 degrees to 12 of 12 at 0 degrees. Three layers together matched all 12 at either angle.](slice-check.png)

The zoomed areas use the paths of tag 01 in a **browser export** of the same 12 rows. Font outlines can vary between the downloadable sample and a browser. With jsQR the top layer alone matched 0/12 at 45° and 12/12 at 0°. The combined layers matched 12/12 in both. The gray strokes trace the center of the extrusion. Yellow highlights gaps. These measurements do not predict a physical success rate.

To reproduce, keep the [sample table](../public/tables.csv) in QRKiln with 47 mm key tags and the default heights. Export a PrusaSlicer 3MF on a 220 mm plate. In PrusaSlicer keep all XY positions, use the table of settings above, three perimeters, **45° fill angle** and then **0° fill angle**. Export each as plain G-code with arc fitting off. Use **G-code → As exported** in QRKiln and check both files separately. In the CSV, row is the one-based tag number in the original batch, excluding the header. A check that flags the slice is a prompt to inspect it and run a first article.

From a local checkout with dependencies installed, these commands read both files and rebuild the comparison graphic. The first check is expected to exit 3 with this test case. The image command replaces `docs/slice-check.png`. Use the two matching demonstration files only.

```sh
node --import tsx tools/cli.ts public/tables.csv --width 47 --check --gcode standard.gcode
node --import tsx tools/cli.ts public/tables.csv --width 47 --check --gcode fill0.gcode
node --import tsx tools/compare-slices.ts standard.gcode fill0.gcode
```

### Other import and layer checks

- OrcaSlicer 2.5.5 kept two parts per tag for the **standard** 3MF. With the PrusaSlicer variant it kept only one part per tag. In six CLI tests the output used filament 1 only, even with both colors available. Choose standard, assign materials to parts manually and verify the sliced preview.
- A separate test with a 2.2 mm base and a 0.2 mm relief at 0.3 mm layer height lost the entire relief without a warning. At 0.2 mm layer height it reappeared. Check that the relief survives slicing and reserve several layers for it.

Reader choice and resolution matter. Print one sample, then check with the intended phones and lighting. If needed, make the tag wider or shorten the encoded content so each QR module is larger.

## 中文摘要

测试文件为专用版 3MF。PrusaSlicer 2.9.8 使用双 0.4 毫米喷嘴和 0.2 毫米层高时，导入了 12 个对象，每件含两个部件。位置与排版表一致，共 15 层，底板在 2.4 毫米结束，2.6 毫米开始打印深色图案，总高 3 毫米。切片过程中没有报警。通用版在这次测试中将凸起放到了平台上，使用此软件请选专用版。

将三层深色路径叠加后，ZXing 在两种分辨率下都读对了全部 12 个码，OpenCV 读对了 9 个。默认设置下单独取最上层高分辨率图像时，ZXing 未成功读取。调整轮廓圈数后的改善受模拟精度影响。用更高精度复核后，保留三圈并将填充角度改为 0° 的样品，在两种分辨率以及正负 5% 的线宽变化下，两个扫码器都读回了 12 个码。此结果只适用于本组模拟。OrcaSlicer 2.5.5 建议选通用 3MF 后手动分配耗材。凸起高度应覆盖多层，务必确认切片中仍有图案。材料、光照和手机型号均会影响实物识别。请先试打并扫码。
