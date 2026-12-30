# Quote a batch of 3D printed QR tags

[English example proof](../examples/sample-proof-en.pdf) · [中文报价示例](../examples/sample-proof-zh.pdf) · [Download the offline studio](https://github.com/wkg1/qrkiln/releases/latest)

Open **Guide → Try a sample quote for 12 tags**. Raise the price of one filament and download the new sample proof. This exercise uses a separate copy of the twelve table designs. The time and volumes come from the [0° slice test](slicer-test.md). Densities, charges, shop names and order references are fictional. No payment took place.

## Estimate your own job

1. Load the customer list, choose the size and check the final layout. A change to the design or contents clears the current estimate and quote.
2. In **Export → Quote & proof → Estimate batch costs**, enter totals for **all** pieces. Blank quantities count as zero. Include waste, failed prints, packaging, setup and finish work where applicable. The machine rate can include power and wear. Include fixed fees in other costs.
3. Alternatively, use **G-code** to check each PrusaSlicer plate. Keep its original position or select **Centered** for a group translation. Compare the plate number, tool slots and preview with the slicer before accepting each plate. Rechecking a plate invalidates its estimate and any linked price. The calculator opens once all plates in the same layout have been accepted.
4. Pick CNY, USD, GBP or EUR. Switching currency clears prices and rates. Verify the rate for each active slot. If the file provides volume without reliable mass, enter that material’s density in g/cm³. Use manual totals if a slot means different materials on different plates.
5. Set shipping, fees and a target margin. Review the result before choosing **Use price and shipping**. You can override the unit price on the proof. A warning flags a margin below your target. Turn off pricing to produce an artwork-only proof.
6. Download the PDF. Check links, dimensions, amount and currency before sharing. The preview is scaled. Use the separate actual-size PDF to check physical dimensions.

Use the offline file with customer data. A rate card is a private, local JSON file, saved on request. It contains the currency, per-slot prices and densities, machine and labor rates, fee and margin settings. It omits QR data, order identifiers, quantities, totals and shipping. Opening a rate card replaces the rates in the current calculator. Use the same currency and confirm each slot before applying it.

## Worked example

The English and Chinese examples are **different fictional rate cards** for the same slice. There is no currency conversion. One 220 mm plate holds all twelve tags at 47 mm width. The slicer estimated 8 h 56 min 31 s. Its profile had zero density and reported zero total mass, so both weight estimates below use an illustrative 1.24 g/cm³.

| Cost or price | How the example is set | USD | CNY |
| --- | --- | ---: | ---: |
| T0 | 59.26 cm³ × 1.24 g/cm³ at 18 or 79 per kg | 1.33 | 5.81 |
| T1 | 4.68 cm³ × 1.24 g/cm³ at 22 or 98 per kg | 0.13 | 0.57 |
| Machine | 32,191 seconds at 1.50 or 3 per hour | 13.42 | 26.83 |
| Hands-on work | 15 minutes at 24 or 45 per hour | 6.00 | 11.25 |
| Other costs | Once per order | 2.00 | 5.00 |
| **Production cost** | Before shipping and selling fees | **22.88** | **49.46** |
| Suggested unit price | Smallest cent meeting 30% margin | 2.98 | 6.40 |
| Goods subtotal | Unit price × 12 | 35.76 | 76.80 |
| Shipping | Billed at cost, once | 6.00 | 8.00 |
| **Customer total** | Goods plus shipping | **41.76** | **84.80** |
| Selling fee | 5% of customer total | 2.09 | 4.24 |
| Estimated profit | Goods less production cost and fee | 10.79 | 23.10 |
| Estimated margin | Profit divided by goods subtotal | 30.17% | 30.07% |

Costs per material, machine time, labor and selling fees round **up** to whole cents. The target is a margin on the goods subtotal, before tax. A zero target seeks break-even. Shipping is charged at cost but still attracts the selling fee. Percentages on the results round down to two decimals. The calculator does not model tax, returns, postage markups, tiered fees or platform-specific rounding. Use the actual settlement terms of your shop when deciding the final quote.

### Limits of the slice estimates

The importer reads the English normal-mode time and per-tool comments in supported PrusaSlicer 2.x **text** exports. Time and material use are the slicer's estimates for the entire file. They can include brims, purge structures or unrelated objects. Check the preview and remove unrelated objects before slicing. The importer cannot verify the authenticity of comments or measure actual consumption. An approved scan is a digital comparison, and a first physical print is still necessary.

The import requires a complete, unambiguous tool breakdown, supported time, compatible plate and no scan warnings. It supports up to eight material slots. For a merged plate total without per-tool data, enter the quantities yourself. The [command line](cli.md) provides opt-in usage output and an A4 proof using an approved quote file. Never send a rate card or internal diagnostics to the customer.

## 中文操作

在「使用指南」中点「试算一份 12 桌样单」。试改某一种材料的单价，再导出模拟校样。样单独立于工作台里的订单。表中两套费率均为演示数据，未发生交易。

1. 确定名单、尺寸和排版后再报价。更改设计或内容会清除当前报价。选「导出文件 → 报价与校样 → 核算整批成本」，手工填写**所有件的总用量**。未填数量的项目按零计。
2. 也可用 PrusaSlicer 导出英文注释的文本 G-code。按版号逐一回读，核对耗材槽、位置和图案后计入。只合并同一排版的完整记录。重新检查已计入的版会清空该版用量和关联单价。遇到警告、无法区分耗材或时长不全时，先手动核对。
3. 密度用每立方厘米的克数。这里两种材料的体积为 59.26 和 4.68 立方厘米，假设密度均为 1.24，每公斤分别 79 和 98 元。不同版的同一槽位若用了不同材料，请按实际用量手填。
4. 示例机时费每小时 3 元，人工每小时 45 元、用时 15 分钟，其他开支 5 元。整批成本为 49.46 元。运费按实收实付 8 元计入一次，手续费为含运费总额的 5%。未计算税费、退货或阶梯费率。
5. 目标利润率设为 30%。系统从满足目标的最小单价起算，逐项费用向上取整到分。12 件每件 6.40 元，含运费总计 84.80 元。扣除手续费 4.24 元后，预计利润为 23.10 元。利润率以商品小计为分母，显示到 30.07%。
6. 确认后带入客户校样，可以再改单价或取消报价栏。客户 PDF 不含成本、利润和材料明细。费率表仅在主动保存时下载，不含订单编号、客户资料、用量、运费或合计。换币种会清空价格和费率，不做汇率转换。

切片数据可能包含擦料塔、裙边及其他物体的用量，软件无法鉴别注释的真实性。正式出单前请核对实际工时、耗材、损耗及店铺费用。先试打一件并扫码。客户资料用离线版处理，注意二维码本身可被读取。
