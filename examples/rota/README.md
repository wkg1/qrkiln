# QRKiln Rota

[Make a weekly staff schedule](https://wkg1.github.io/qrkiln/rota.html?lang=en) · [Download the offline app and examples](https://github.com/wkg1/qrkiln/releases/tag/rota-v1.1.0) · [中文](#中文)

[![Mira's personal card with the two changed shifts highlighted.](https://wkg1.github.io/qrkiln/rota-share.png)](https://wkg1.github.io/qrkiln/rota.html?lang=en)

**Using Excel?** Fill in the first tab of [the weekly schedule template](QRKiln-Rota-Weekly-EN.xlsx) and save a copy. In Rota 1.1, select the week, choose **Open file** and select your XLSX. The importer reads text from the first sheet only. Keep its layout and tab name. Check dates in Rota, including after changing the week in Excel. Import another copy with **Compare by name** to create a revision. [See the walkthrough](https://qrkiln.deed.page/weekly-staff-schedule.html).

The café has already shared next week's hours. Mira is starting later on Thursday and picking up Saturday. Theo will close on Saturday. The other three staff need no updates.

1. Open `rota.html` from the café ZIP. Use **Open file** to load [en-cafe.json](en-cafe.json). This restores both versions for January 4–10, 2027. All names and shifts are examples.
2. Select Mira to check her 38 hours. Thursday has moved from 10:00–16:00 to 12:00–20:00. Saturday was off and now runs 10:00–16:00. Inspect [her card](en-card.png) or [the five calendar events](en-card.ics).
3. Choose **Changed only**. Use the manager list inside this ZIP to match the two numbered folders to their recipients. Share only each person's files. Redo the check for each export.
4. To start from a spreadsheet, select a week and import [en-first.csv](en-first.csv) as version 1. Choose **Open file** again, select **Compare by name** and import [en-second.csv](en-second.csv). Keep names identical. Leave cancelled hours blank. For manual edits, choose **New revision** before changing a published week.
5. Choose **Save work** to save a local JSON with the current and previous week versions. Closing the app erases unsaved edits. CSV contains no dates or version history.

Use UTF-8 CSV with eight columns. Up to 20 unique names, one shift per day. A shift like `18-1` ends the next day. Check overlaps between weeks separately. Totals use scheduled wall-clock time and include breaks. Calendar entries use the device's local time. Check the time zone and remove old events before importing a revision. There is no calendar subscription, messaging or automatic cancellation.

**Privacy** · Use the downloaded file and initials for private work. No files are uploaded by the app. PNGs display names. The URL fragment in a QR or personal link contains the hours, changes, version, dates and random calendar identifier for one row. Anyone with the link can read it and forward it. Scanning opens GitHub Pages and requires a connection. Old links stay unchanged. Only share with intended recipients.

All exports are free. [Voluntary contributions](https://app.royalty.dev/wkg1/qrkiln) go to the QRKiln contributor pool. Check the amount and platform fee before payment.

## 中文

[在线试用](https://wkg1.github.io/qrkiln/rota.html?lang=zh) · [独立发行包](https://github.com/wkg1/qrkiln/releases/tag/rota-v1.1.0) · [个人卡](zh-card.png) · [日历样本](zh-card.ics)

**使用 Excel**　填好[周排班模板](QRKiln-Rota-Weekly-ZH.xlsx)第一张表并另存。在排班 1.1 中先选周次，再点「打开 / 导入」选择 XLSX。程序只读首张表的文本。保留首表名称和布局，在工具中核对日期，Excel 里的日期只供打印参考。改完可选择「按姓名与本版比对」导入新文件。[查看说明](https://qrkiln.deed.page/weekly-staff-schedule-zh.html)

解压后打开 `rota.html`，选「打开 / 导入」，载入 [zh-cafe.json](zh-cafe.json)。这是 2027 年 1 月 4 日至 10 日的虚构咖啡店排班。阿岚周四改为 12 点上班，周六新增 6 小时，总共 38 小时。小林周六延长至次日 1 点下班。选择「只发改班」，下载的压缩包里有两人的卡片和日历。每次按包内 manager.txt 逐一核对，只发给对应本人。

用表格试算时，先选好日期，导入[首版](zh-first.csv)，再按姓名比对[第二版](zh-second.csv)。请保留姓名，撤班时将相应格子留空。手动改班前点「新一版」，离开前点「保存进度」保存两版 JSON。CSV 不存日期和版本。最多 20 人，每天一个班次，按当地钟面时间计算，包含休息。跨周衔接需另行核对。

真实数据建议使用离线版和代号。个人图片显示姓名，二维码和链接只包含该行的日期、时间、版本、变动和随机日历标识。任何持有链接的人均可查看，扫码需联网访问 GitHub Pages。改班后另发新版，导入前先删除旧日历事件，核对时区。系统不会自动发送通知、同步或删除旧班次。

### Build

In the source repository with Node 24, run `npm ci`, `npm run check`, `npm run rota`, then `node --import tsx tools/rota-kit.ts`. For the preview use `node --import tsx tools/rota-cover.ts`. System fonts affect rendered CJK characters. The production HTML includes third-party licenses.
