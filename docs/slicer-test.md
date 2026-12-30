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

One follow-up used two perimeters instead of three on the same test plate. ZXing then read all 12 isolated top layers at both resolutions. This is a result for the stated test, and other setups may differ.

Reader choice and resolution matter. Print one sample, then check with the intended phones and lighting. If needed, make the tag wider or shorten the encoded content so each QR module is larger.

## 中文摘要

测试文件为专用版 3MF。PrusaSlicer 2.9.8 使用双 0.4 毫米喷嘴和 0.2 毫米层高时，导入了 12 个对象，每件含两个部件。位置与排版表一致，共 15 层，底板在 2.4 毫米结束，2.6 毫米开始打印深色图案，总高 3 毫米。切片过程中没有报警。通用版在这次测试中将凸起放到了平台上，使用此软件请选专用版。

将三层深色路径叠加后，ZXing 在两种分辨率下都读对了全部 12 个码，OpenCV 读对了 9 个。默认设置下单独取最上层高分辨率图像时，ZXing 未成功读取。另一次在相同条件下将轮廓圈数从三圈改为两圈，ZXing 在两种分辨率下都读回了顶层的 12 个码。材料、光照和手机型号均会影响实物识别。请先试打并扫码。
