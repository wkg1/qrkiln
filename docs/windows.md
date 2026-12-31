# QRKiln for Windows

[Staff schedules with QRKiln Rota](#qrkiln-rota) · [中文安装说明](#中文安装说明) · [小店排班](#小店排班)

## QRKiln Rota

[QRKiln Rota](../examples/rota) is a separate download for weekly staff schedules. It works offline for up to 20 people. To convert **CSV to ICS**, select the week, import your CSV, select a person and choose **Calendar · ICS**. Each shift calendar contains only that person's current shifts. Before importing a revised calendar, remove the old events and check the time zone.

**With Scoop and Git** · Review the [Rota manifest](../bucket/qrkiln-rota.json). Add the project bucket once. If you already added it for the print tools, run `scoop update` in place of the first line.

```powershell
scoop bucket add qrkiln https://github.com/wkg1/qrkiln.git
scoop install qrkiln/qrkiln-rota
scoop prefix qrkiln-rota
```

Open **QRKiln Rota** from Start, or open `rota.html` in a browser from the directory shown by the last command. Under **Open file**, load `en-cafe.json` from that directory. Choose **Changed only** to export the two revised cards. Check the included manager list each time and send only the intended person's files. Save your JSON outside the installation directory. Opening a card's QR link requires a connection.

**Without Scoop** · Get `QRKiln-Rota-1.1.0-cafe.zip` and `Rota-SHA256SUMS.txt` from the [Rota release](https://github.com/wkg1/qrkiln/releases/tag/rota-v1.1.0). Check `Get-FileHash .\QRKiln-Rota-1.1.0-cafe.zip -Algorithm SHA256` against the ZIP entry before extracting. If they match, extract the archive and open `rota.html`.

Run `scoop update` followed by `scoop update qrkiln-rota` to update Rota. Use `scoop uninstall qrkiln-rota` to remove it. Keep the shared bucket while you use either package.

## Print tools

Use the **workshop ZIP** for all three tools, two interactive samples and the artwork. The same archive works on macOS and Linux. Extract it before opening any pages. The browser tools run on the device. Keep customer PDFs and exports outside the installation folder.

| Open from the Start menu | Or open the file | Use it to |
| --- | --- | --- |
| QRKiln Proof | `proof.html` | Check a page list, compare two PDFs or count barcodes across files |
| QRKiln Press | `press.html` | Prepare numbered graphics and a scan checklist |
| QRKiln Studio | `studio.html` | Make 3D tags, laser sheets and customer proofs |
| QRKiln Samples | `workshop/index.html` | Try finished jobs in English |
| QRKiln Samples - Chinese | `workshop/zh.html` | Try finished jobs in Chinese |

### Without a package manager

Download the file ending in **-workshop.zip** and **SHA256SUMS.txt** from the [same release](https://github.com/wkg1/qrkiln/releases/latest). Compare the SHA-256 from PowerShell with the entry for that exact filename. For example, use `Get-FileHash .\QRKiln-1.8.0-workshop.zip -Algorithm SHA256`. If the values differ, stop. Select **Extract All** and open `workshop/index.html` in a modern desktop browser. This route adds no shortcuts.

For barcode counts alone, the smaller **-tally.zip** contains the same Proof file, two order lists and the original and corrected PDFs. Extract all files and open `proof.html`, then choose **Batch counts**. Try [the 100-label job](../examples/stock) without using a client PDF.

### With Scoop

If [Scoop](https://scoop.sh/) and Git are already installed, review the [project-maintained manifest](../bucket/qrkiln.json) before adding this third-party bucket. The manifest pins a versioned GitHub release with a SHA-256 digest. It has five HTML shortcuts and no installer scripts or command-line shims. The [Node.js CLI](npm.md) is a separate download.

```powershell
scoop bucket add qrkiln https://github.com/wkg1/qrkiln.git
scoop install qrkiln/qrkiln
scoop prefix qrkiln
```

Open **QRKiln Proof** from Start. Choose **Compare PDFs** and try the sample. The reprint has six readable QR codes, two swapped labels and a third code that moved about 6 mm. The corrected proof has six matches. If Windows opens a text editor, use the path printed by `scoop prefix qrkiln` and open `proof.html` in a browser.

Review changes to the manifest when updating. Run `scoop update` to refresh Scoop and its buckets, then `scoop update qrkiln` to get the version in the bucket. Keep your own files outside the package directory. To remove the print tools, run the first command below. Remove the bucket only when you no longer use either package.

```powershell
scoop uninstall qrkiln
scoop bucket rm qrkiln
```

## 中文安装说明

### 小店排班

[码窑排班](../examples/rota#中文)可独立安装，支持最多 20 人，无需安装印刷工具。选好周次，导入 CSV，选中一位员工，点击「日历 · ICS」即可导出此人的班次。新版日历不会自动移除旧班次，导入前请移除旧事件并核对时区。

**使用 Scoop 和 Git**　先核对[排班清单](../bucket/qrkiln-rota.json)。若已为印刷工具添加过同一软件源，请将第一行换成 `scoop update`。

```powershell
scoop bucket add qrkiln https://github.com/wkg1/qrkiln.git
scoop install qrkiln/qrkiln-rota
scoop prefix qrkiln-rota
```

在开始菜单打开 **QRKiln Rota**，或进入最后一条命令输出的目录，用浏览器打开 `rota.html`。点击「打开 / 导入」，选择同目录下的 `zh-cafe.json`。点击「只发改班」可得到两人的新版卡片。每次按包内名单核对编号，只把对应文件发给本人。请将排班 JSON 另存到安装目录之外。制作排班卡可离线完成，扫码打开链接需联网。

**直接下载**　在[排班独立发布页](https://github.com/wkg1/qrkiln/releases/tag/rota-v1.1.0)下载 `QRKiln-Rota-1.1.0-cafe.zip` 和 `Rota-SHA256SUMS.txt`。运行 `Get-FileHash .\QRKiln-Rota-1.1.0-cafe.zip -Algorithm SHA256`，与清单中同名 ZIP 条目核对一致后，解压并打开 `rota.html`。

更新时依次运行 `scoop update` 和 `scoop update qrkiln-rota`。单独移除排班工具可用 `scoop uninstall qrkiln-rota`。两个工具共用软件源，仍在用其中一个时请保留该源。

### 印刷工具

**直接下载**　从[同一版发布页](https://github.com/wkg1/qrkiln/releases/latest)下载文件名以 **-workshop.zip** 结尾的完整离线包和 **SHA256SUMS.txt**。在下载目录用 PowerShell 运行 `Get-FileHash .\QRKiln-1.8.0-workshop.zip -Algorithm SHA256`，文件名以实际版本为准。核对同名文件的散列值，若不一致请停止。选择「全部提取」，用新版桌面浏览器打开 `workshop/zh.html`。直接解压不会添加快捷方式。

**只需核对条码**　可选更小的 **-tally.zip**。解压后打开 `proof.html`，选择「批量对账」。内含[百枚标签](../examples/stock/README.zh-CN.md)和[十二张票](../examples/tally)两组样例、订量表和报告。

**已在用 Scoop**　安装前请核对[本项目维护的第三方软件源清单](../bucket/qrkiln.json)。需已安装 Git 和 Scoop。在 PowerShell 运行以下命令。软件源锁定发布版本和文件散列值，安装时为五个网页添加快捷方式，无安装脚本。另有[命令行工具](npm.md)可单独下载。

```powershell
scoop bucket add qrkiln https://github.com/wkg1/qrkiln.git
scoop install qrkiln/qrkiln
scoop prefix qrkiln
```

开始菜单中，**QRKiln Proof** 查印刷稿，**QRKiln Press** 批量生成图书二维码，**QRKiln Studio** 做桌牌和激光排版，**QRKiln Samples - Chinese** 看中文实例。若系统将网页交给文本编辑器打开，请进入最后一条命令输出的目录，用浏览器打开 `proof.html`。在两份 PDF 的对比示例里，六枚二维码都能读出，两个贴错，一枚移动约 6 毫米。切到修正版应有六枚相符。

**更新与移除**　客户原稿和输出请另存到安装目录之外。运行 `scoop update` 刷新 Scoop 和各软件源，复核清单后运行 `scoop update qrkiln` 更新本工具。移除印刷工具使用 `scoop uninstall qrkiln`，两个工具都不再使用时可用 `scoop bucket rm qrkiln` 移除本源。
