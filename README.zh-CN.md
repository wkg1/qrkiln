[![一张表格，做出一批二维码牌](public/share.png)](https://github.com/wkg1/qrkiln/releases/latest)

# QRKiln 码窑

[在线试用](https://livecodes.io/?mode=result&raw=html&x=https://cdn.jsdelivr.net/gh/wkg1/qrkiln@23f1c8676d650a42ee8c6a9ac6567d538f380290/studio.html) · [下载离线工作台及样品](https://github.com/wkg1/qrkiln/releases/latest) · [看整套示例订单](examples) · [命令行](docs/cli.md) · [English](README.md) · [赞助项目](https://app.royalty.dev/wkg1/qrkiln)

输入一个链接，或粘贴一整张表，生成能交给 3D 打印机、激光切割机或印刷店的二维码牌。支持钥匙牌、方牌、拱牌和圆牌。每批最多 100 件。

在线试用使用第三方 LiveCodes 沙盒，适合用示例数据体验，部分浏览器会阻止下载。处理客户资料、真实 Wi-Fi 信息或保存文件请用离线版。

## 做一批餐厅桌牌

[原始表格](public/tables.csv) · [旋转查看首件 STL](examples/table-01.stl) · [中文校样单](examples/sample-proof-zh.pdf) · [实尺寸纸样](examples/actual-size.pdf)

<table>
<tr><td width="50%"><img src="examples/table-01.jpg" alt="第一件黄色钥匙牌商品效果图"></td><td width="50%"><img src="examples/plate.png" alt="一版十二件排版图"></td></tr>
</table>

1. 从发布页下载文件名以 `offline.html` 结尾的单文件工作台，在浏览器中打开。选择「批量制作」和「连续编号」。
2. 第一行把示例域名替换成店里的真实菜单地址，保留用于编号的 `{n}`。第二行填 `TABLE {n}` 或自己的文字。起点填 1，数量填 12，补齐位数填 2。
3. 选择牌型和配色，在预览区翻看各件。打开平面图，用手机核对网址和桌号。
4. 在「整版预览」检查摆放。例子里将宽度从 48 毫米减到 47 毫米，12 件就能排进一张 220 毫米打印板。调整尺寸前先确认符合订单要求。
5. 在「批量导出」中选「客户校样单」，可附单价与运费。还可以下载 2000 像素的方形商品效果图。演示报价仅用于说明，未发生交易。
6. 双材料打印选 3MF，按实际平台大小自动分版。解压后在 `placement.csv` 里查每件的版号和摆放坐标。先切片试打一件，确认扫码正确再批量生产。

也可以导入[示例表格](public/tables.csv)。支持 UTF-8 CSV、从表格复制的两列和每行一条的纯文本。无表头时第一列是二维码内容，第二列是牌面文字。支持「链接,标签」或「标签,链接」表头。单件最多 512 个 UTF-8 字节，牌面文字最多 32 个字符。

## 根据设备选格式

| 设备或用途 | 格式 | 注意事项 |
| --- | --- | --- |
| 多材料打印 | 3MF | 底板和凸起分为两个实体，导入后检查耗材分配。 |
| PrusaSlicer | 3MF → PrusaSlicer | 2.9.8 可能把通用格式的两部分都放到平台上。专用格式保留部件位置，导入后请核对切片总高。 |
| OrcaSlicer | 3MF → 通用 3MF | 手动给两个部件分配耗材，核对分色与层高。 |
| 单喷头打印 | STL | 用浅色打底，底板完成后换成深色，默认换色高度 2.4 mm。 |
| 激光加工 | 激光 SVG | 黑色填充为雕刻区，红色轮廓为切割线。核对顺序与设备参数。 |
| 发给客户校样 | PNG、彩色 SVG | 透明 PNG 长边 2400 像素，SVG 的文字已转成路径。 |
| 纸张打印 | PDF | 支持 A4 和 US Letter。选 100% 实际大小，量一下 20 mm 标尺。 |

金属环是佩戴示意，打印件保留穿孔。用本机字体绘制中文，换设备时字形可能不同。导出前工具会逐件回读二维码并提示尺寸和对比度风险。预检不会访问网址。四组样品通过了 24 次数字扫码，覆盖从 STL 和 3MF 顶面还原图案的检查。[12 件实测记录](docs/slicer-test.md)包含切片软件版本、换色层和扫码限制。尚未进行实体试打。

## 本地使用和隐私

下载最新版本中的 `offline.html` 文件，用浏览器打开即可断网制作。输入内容不上传，没有账户或追踪脚本。二维码直接包含填写的内容，拿到成品的人可以读取其中的密码等信息。建议使用访客网络。公开反馈请使用虚构样例。

项目用 OpenAI Codex 开发，采用 [MIT 许可](LICENSE)。你可以用自己的内容制作成品销售。[命令行](docs/cli.md)支持拿本地表格批量预检和导出。也可以参考[代理技能](skills/qrkiln/SKILL.md)。源代码构建和样品验证见 [英文文档](README.md)。

全部功能免费开放。如果它帮你完成了一笔订单，欢迎[自愿赞助开源项目](https://app.royalty.dev/wkg1/qrkiln)。资金先进入 Royalty 的项目贡献者资金池。平台另收费用，具体金额以结账页为准，分配遵循[平台规则](https://royalty.dev/docs/funding)。
