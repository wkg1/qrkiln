# A nine-slot laser jig for 20 QR tags

[20 source records](items.csv) · [Jig dimensions](jig.json) · [Checklist, A4](checklist-en.pdf) · [Slot coordinates](slots.csv) · [Ink bounds](loads.csv) · [中文核对单](checklist-zh.pdf)

| Load 1 | Load 2 | Load 3 |
| --- | --- | --- |
| [![Nine inventory tags from 001 to 009](load-001.png)](load-001.svg) | [![Nine more from 010 to 018](load-002.png)](load-002.svg) | [![019 and 020 occupy only the first two slots](load-003.png)](load-003.svg) |
| [Items 1–9](load-001.svg) | [Items 10–18](load-002.svg) | [Items 19–20](load-003.svg) |

## Make a set with your own data

1. Open the [offline studio](https://github.com/wkg1/qrkiln/releases/latest). For a disposable practice run, choose **Guide → Try 20 tags on a nine-slot laser jig**.
2. For your own job, open **Batch → CSV / list**. Use one row per blank with the QR payload first and the visible caption second. Keep an ID like 001 in a text column to preserve leading zeros. Choose **Tile**, 40 mm wide. With a caption this produces a 40 × 48.2 mm tag.
3. Choose **Export batch → Laser jig → Load JSON** and select the dimensions above. The example uses 180 × 180 mm with 3 columns and 3 rows. The first center is 30 mm right and 30 mm down from the upper left. Both center spacings are 60 mm. The first-load skip is zero. Measure your fixture and blanks and adjust these fields for your job.
4. Check the sequence with **Items**. Change to **Artwork** and compare the captions. QR data that repeats requires confirmation. Export reads the black paths in the final SVGs, checks every caption outline and compares the QR bytes with each source record. Keep the files private.
5. Load one engraving SVG at a time. In [LightBurn](https://forum.lightburnsoftware.com/t/justified-svg-on-lightburn/168825) or another editor, the blank page margins may be lost during import. Compare the selected artwork’s size and top-left offset with the **ink bounds for that load**. The last SVG is only 86.53242 mm wide **across its ink**, even though the sheet remains 180 mm wide. Its ink begins 16.73379 mm from the left and 12.63379 mm from the top. A new job or font can change the numbers.

There are no cut lines or registration marks in these three SVGs. The illustrated grids and PDFs are for reference only. Positions are fixture-relative, not hardware coordinates. This sample was verified digitally. Test alignment, contrast and a real scan before running the rest.

## 九格夹具分三版核对

1. 打开[离线版](https://github.com/wkg1/qrkiln/releases/latest)，从「使用指南 → 试排 20 件库存牌的九宫格夹具」练习，不会覆盖手头订单。
2. 自己制作时，选「批量制作 → 导入列表」。首列放网址或码值，第二列放标签。编号以文本保存，保留开头的零。选 40 毫米宽的「方牌」，带字后尺寸为 40 × 48.2 毫米。
3. 选择「批量导出 → 激光夹具 → 载入 JSON」。样例板为 180 × 180 毫米，首槽中心距左边和上边各 30 毫米，横纵中心距均为 60 毫米。三列三行，首版跳过零槽。按实测夹具和毛坯修改。
4. 用件号视图看顺序，切换到图案检查文字。码值重复时需确认。下载时逐槽回读最终 SVG，核对位置、图案与原始数据。拿到图案的人可扫码，请妥善保管。
5. 每次导入一个黑色雕刻 SVG。部分软件会丢掉空白边距，请选中整版图案，对照边界表复核左上角和宽高。末版墨迹宽 86.53242 毫米，距左侧 16.73379 毫米，距上侧 12.63379 毫米。换字体或订单后以新表为准。此处坐标以夹具左上角为原点，不可直接当作机床坐标。

三版 SVG 均无切割线、定位线或空槽图案。示意图与 PDF 只供核对。尚无实物测试，请先核实对位、对比度和首件扫码情况。

## Packing bench · 桌面分拣

[![Rendered 3D-printable sorting tray, third load](tray/tray.png)](tray/README.md)

The [optional printed tray](tray/README.md) is for sorting at the packing bench. Keep it out of laser machines. The STL and OpenSCAD files describe the tray alone.

[分拣盘](tray/README.md)仅供桌面核对与包装，请勿放入激光设备。STL 和 OpenSCAD 文件只含盘体。

[QRKiln source code](https://github.com/wkg1/qrkiln) · [Optional project funding](https://app.royalty.dev/wkg1/qrkiln)
