# QRKiln · Desktop sorting tray / 桌面分拣盘

[OpenSCAD source](tray.scad) · [3 × 3 STL](tray.stl) · [20 sample tags](../items.csv) · [Grid coordinates](../jig.json)

![Rendered tray with BIN 019 and BIN 020 in the first two numbered pockets. 九格盘第三轮，前两格放入最后两件。](tray.png)

### Check and pack 20 tags

Place the clipped corner at the upper left. Start at the arrow and read across each row. Match each tag to its entry on the layout sheet, then pack and clear the tray. For the sample, load **001–009**, then **010–018**, then **019–020** in slots 1 and 2 as shown. Lift a tag at the two side scoops or push gently through the opening underneath. The STL contains the tray alone.

The default tray measures **180 × 180 × 4.05 mm**. Centers are 60 mm apart in both directions, starting 30 mm from the top and left. Each pocket holds one 40 × 48.2 × 3 mm tag with 4.08 mm corner radii. A 40.8 × 49 mm pocket gives 0.4 mm on each side. Pocket depth is 2.25 mm above a 1.8 mm ledge.

In OpenSCAD Customizer, enter measured tag dimensions and adjust `clearance` per side. Increase `pitch_x` or `pitch_y` if the walls need more room. Overall size is pitch times column or row count. For a fit check, set `columns` and `rows` to 1. Render and export a new STL after changes. All 20 sample meshes passed digital fit checks. Physical fit remains untested.

### 分三轮核对、包装

把削角放在左上方，按箭头从左到右、从上到下摆放。对照整盘示意逐件核对，包装完一轮再清盘。示例先放 **001–009**，再放 **010–018**，最后把 **019、020** 放入第 1、2 格，如图所示。可从两侧指槽捏取，也可从底窗轻推取出。STL 只含分拣盘。

默认外形 **180 × 180 × 4.05 毫米**，首格中心距左、上边各 30 毫米，横纵中心距均为 60 毫米。每格放一件 40 × 48.2 × 3 毫米、圆角半径 4.08 毫米的标签。直壁内尺寸 40.8 × 49 毫米，单边留 0.4 毫米。槽深 2.25 毫米，承托层厚 1.8 毫米。

在 OpenSCAD 自定义面板填写标签实测尺寸，按单边调整 `clearance`。留边不足时增大 `pitch_x` 或 `pitch_y`，外形宽高分别等于中心距乘列数、行数。可先把 `columns` 和 `rows` 都设为 1 做单格试配。改动后重新渲染并导出 STL。20 件示例牌均通过数字模型干涉检查，尚未实物试装。
