# 100 枚库存标签，两个货号的数量有误

[English](README.md) · [订单 CSV](order.csv) · [A 页](sheet-a.pdf) · [B 页](sheet-b.pdf) · [修正版 B 页](fixed-b.pdf)

虚构的 Rivetmere 零件仓订了六种 M6 零件的货架标签。两张 A4 各有 50 枚可读的 Code 128 条码。每枚的品名、印刷货号和条码都相符，但**六角螺母少一枚，蝶形螺母多一枚**。

![B 页局部和两条差异。六角螺母应有 18 枚、实读 17 枚，蝶形螺母应有 20 枚、实读 21 枚。](stock.png)

## 按订单验收

在码窑 Tally 中选 **Code128**，用 `order.csv` 按清单核对数量。若在表格软件中打开，请将 `code` 列按文本导入，保留前导零。同一货号可以订多枚，不适合只查重。每次按下表顺序一起检查两份 PDF，切勿把两版 B 页同时计入。

| 批次 | 应有 | 实读 | 缺少 | 超额 | 已导出报告 |
|---|---:|---:|---:|---:|---|
| A + B | 100 | 100 | 1 | 1 | [CSV](first.csv) · [中文](first.zh-CN.html) · [English](first.en.html) |
| A + 修正版 B | 100 | 100 | 0 | 0 | [CSV](fixed.csv) · [中文](fixed.zh-CN.html) · [English](fixed.en.html) |

下载 HTML 后可在本机打开或打印。报告省略文件名和货号原文。打开首份报告 CSV，将 `record` 筛选为 `GROUP`。清单第 2 行（`000214`）应有 18 枚，实读 17 枚。第 4 行（`000418`）应有 20 枚，实读 21 枚。行号不计表头。第 1 号文件是 A 页，第 2 号文件是 B 页。

对照两版 B 页的 **B-20**（第 4 行第 5 列），即可看到样例中有意换错的整枚标签。仅凭数量差异无法判定实物中该更换哪一枚。`LOCATION` 记录列出全部读数所在的文件、页和读数序号。

## 在本机运行

[安装命令行工具](../../docs/tally-cli.zh-CN.md)。把订单和三份 PDF 复制到安装目录，逐条执行以下命令，每次使用新的报告文件名。

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list order.csv sheet-a.pdf sheet-b.pdf --lang zh --csv trial-01.csv --html trial-01.html
```

预期退出码为 **3**，需复核。保留 A 页，仅更换 B 页。

```sh
node ./node_modules/qrkiln-tally/tallyCli.mjs --format Code128 --list order.csv sheet-a.pdf fixed-b.pdf --lang zh --csv trial-02.csv --html trial-02.html
```

预期退出码为 **0**。如遇退出码 **2**，请排除故障后重跑，不采用部分统计。上表报告使用默认的 216 ppi。加 `--fine` 以 288 ppi 检查，两次核对结果相同。

工具统计整个可见 PDF 页面，可能计入裁切废边上的码。纸样请按 A4 原大 100% 打印，检查页脚的 25.4 mm 校尺，再按外缘标记裁切。每枚 38.1 × 25.4 mm。实物能否扫读、仓库实际库存和销售平台合规要求仍须另行核实。

从源码重建时，按锁文件安装依赖，在仓库根目录运行 `node --import tsx tools/stock-demo.ts`。
