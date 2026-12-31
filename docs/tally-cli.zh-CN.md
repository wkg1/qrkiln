# 码窑 Tally 批量验码命令行工具

[English](tally-cli.md) · [下载发行文件](https://github.com/wkg1/qrkiln/releases/latest)

一张订单拆成多份 PDF 后，可以在本机逐码核对数量。随包的 Seafold 样单有 12 张票，能读到 12 个条码，却少了两个应交的号码。下面用同一份清单分别检查错版和修正版。

**仅处理可信的本地文件。** 工具按 PDF.js 打印模式读取整个可见页面。成品裁切框 `/TrimBox` 之外的出血、套准区或废边上的码也可能计入。请先把文件副本裁到成品范围，或人工核实计数。验码结果只反映 PDF。务必用实际纸张和目标读码设备抽检实物样张。

## 在空目录安装

从同一版本下载 `qrkiln-tally-1.8.0.tgz` 和 `SHA256SUMS.txt`，用对应行的 SHA-256 摘要核对安装包。PowerShell 可用 `Get-FileHash ./qrkiln-tally-1.8.0.tgz -Algorithm SHA256`。macOS 或 Linux 可用 `shasum -a 256 ./qrkiln-tally-1.8.0.tgz`。

使用已更新安全补丁且仍受支持的 Node.js 24 和 npm，选一个独立于其他 Node 项目的空目录。以下命令只在当前目录安装。若 PowerShell 限制运行脚本，可用 `npm.cmd` 和 `npx.cmd`。

```sh
npm install --ignore-scripts --include=optional --no-audit --no-fund --no-update-notifier ./qrkiln-tally-1.8.0.tgz
npx --offline --no -- qrkiln-tally --help
```

初次安装通常需要连接 npm 软件源。若本机已经缓存全部依赖和元数据，安装时可加 `--offline`。保留可选依赖，以便安装适合当前平台的原生画布模块。不要单独移动安装后的两个 `.mjs` 文件或依赖目录。验码过程可全程离线。

## 试跑票券样单

在安装目录逐条执行。样单中 **B、C 各有两个版本**，请按示例指定文件。直接对样单目录使用 `--dir` 会把新旧版一起计入。

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list node_modules/qrkiln-tally/examples/tally/order.csv node_modules/qrkiln-tally/examples/tally/sheet-a.pdf node_modules/qrkiln-tally/examples/tally/sheet-b.pdf node_modules/qrkiln-tally/examples/tally/sheet-c.pdf --lang zh --csv first.csv --html first.html --json first.json
```

错版应返回 **3**，状态为 `review`。12 行中 9 行数量相符。票面 000487 重用了 000482 的条码，票面 000491 编成了清单外的 000493。查看 `first.csv` 的 `GROUP` 记录，可见两组 `MISSING`、一组 `OVER` 和一组 `UNEXPECTED`。报告使用清单行号和文件编号定位，隐去条码原文。

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list node_modules/qrkiln-tally/examples/tally/order.csv node_modules/qrkiln-tally/examples/tally/sheet-a.pdf node_modules/qrkiln-tally/examples/tally/fixed-b.pdf node_modules/qrkiln-tally/examples/tally/fixed-c.pdf --lang zh --csv second.csv --html second.html --json second.json
```

修正版应返回 **0**，12 行全部相符，缺少和超额均为零。打开 `second.html` 查看交接单。再次运行时需为每份报告指定新文件名。

## 核对自己的订单

每次只统计 `--format` 指定的一种码制，大小写按 `Code128`、`QRCode`、`DataMatrix` 或 `EAN13` 书写。选择下列一种核对方式。

- `--list order.csv` 按清单逐码核对整个批次的数量。清单使用 UTF-8 编码的 CSV 或 TSV。只用 `code` 一列表头时每码应有一份，也可用 `code,qty`。每码只写一行，数量为不带前导零的正整数。表头之后为第 1 行数据。码值应保留前导零、大小写和标点。请勿加入空行、首尾空格、换行或隐藏控制字符。
- `--unique` 跨文件查找重复读数。无清单时无法判断缺少哪些码。

```csv
code,qty
000481,2
000482,1
```

文件按命令行传入顺序编号。也可用 `--dir` 选择文件夹，只读取当前层扩展名为 `.pdf` 的文件，扩展名不区分大小写。按文件名的 UTF-16 码元排序，`10.pdf` 会排在 `2.pdf` 前面。可用前导零对齐文件名，或显式列出文件。带空格的路径请加引号。仅使用普通目录和常规文件。符号链接、同一文件重复传入或通过硬链接重复传入都会被拒绝。独立副本会分别计数。

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format QRCode --unique --fine --dir "Approved batch" --lang zh --csv totals.csv --html review.html
```

标准输出为 JSON。`--json result.json` 将相同内容保存到文件。`--csv` 导出整单汇总、文件、页面警告、分组和每次读码的位置。`--html` 导出可打印的复核单，最多列出前 24 个异常组，全量记录请看 CSV 或 JSON。`--lang zh` 输出中文 HTML，默认 `--lang en`。报告目录必须存在，扩展名须与格式相符，不覆盖已有文件。

| 退出码 | 含义 | 处理方式 |
|---|---|---|
| 0 | `pass`，扫描完成且通过核对 | 另行检查位置、加工和实物样张。 |
| 3 | `review`，扫描完成但需复核 | 逐一检查数量差异、不支持的读数、降采样页和未读到所选码制的页面，包括刻意留白页。 |
| 2 | 参数、输入、处理或输出失败 | 暂停交付。若有文件扫描失败，JSON 可能为 `incomplete`，CSV 标有 `PARTIAL`。不可用部分统计放行。排除问题后整批重跑。参数错误时可能没有 JSON。 |

接入自动流程时须同时满足退出码 0、`complete: true` 和 `ok: true`。标准错误只给出简短原因。JSON 的 `files[].id` 中，`F01` 对应报告第 1 号文件。每份 PDF 的页号、读数序号都从 1 开始。请自行在本机保管有序文件清单。一个分组可以有多个读码位置。未读到所选码制的页会标记为空。不受支持的读数单独统计，不能抵消清单缺口。

## 限额、隐私和实际交付

- 每批最多 50 份 PDF，每份不超过 64 MiB、500 页，整批不超过 256 MiB、2,000 页。每页最多 500 次读数，每份文件最多 2,000 次，每批最多 10,000 次。清单最多 2 MiB，应有总数最多 10,000 件。每个码值须为单个 UTF-8 纯文本，长度 1 至 512 字节。
- 四种码制的默认目标分辨率均为 216 ppi（`quality: "normal"`），加 `--fine` 提高到 288 ppi（`quality: "fine"`）。两档都受每页约 920 万像素、长边 6,000 像素的上限约束，大幅面可能降采样。即使纸张尺寸常规，微小码、紧邻或重叠的一维码仍可能漏读，务必抽检实物。
- 只统计所选码制。不校验分段或二进制数据、GS1 字段和 EAN 附加码。EAN-13 只看 13 位主码。数量核对无法确认位置、顺序、图文对应、链接可用性或印刷质量等级。
- 每份 PDF 由独立进程处理，单份限时 5 分钟，整批限时 15 分钟。V8 老生代上限 512 MiB，在页间和扫描结束时按 1 GiB 检查常驻内存。两次检查之间原生分配可能超过此值。进程隔离无法安全处理恶意 PDF。
- 敏感业务建议直接用 Node 运行。应用报告和错误提示省略码值、文件名及路径。命令历史、进程列表和外围脚本可能记下路径。妥善保管原始 PDF、清单和报告，数量与位置也可能涉及业务隐私。工具不会打开码中链接或向打印机发送文件。
- 保留安装生成的锁文件。升级时另建目录，校验新版安装包，禁用安装脚本，重新核对两组样单后再切换生产任务。请勿混用版本或单独替换解码依赖。渲染器版本不符或原生模块缺失可能导致检查无法完成。

## 源码打包与支持

在可信仓库中按锁文件安装依赖后，运行 `npm run pack:tally`。安装包生成在 `release/`，包含 MIT 许可、第三方声明、两个入口、双语指南和六份公开样例文件。

全部验码功能免费。`npm fund` 可列出[自愿支持项目的 Royalty 链接](https://app.royalty.dev/wkg1/qrkiln)。Royalty 另收手续费，支持款分配给项目贡献者，不附带商品、服务或其他权益。
