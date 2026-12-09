# 0036：带状图、条形模型和比例表作为组件——部分与整体的线段图、比较线段图、等份线段图、比例表

状态：Accepted（产品负责人 2026-12-08 批准设计的六项建议和默认范围；修订 1 同日批准）
日期：2026-12-08
依据：第 2B-3 阶段设计「Phase 2B-3 design: Tape diagrams, bar models and ratio tables」；0032（组件调用）；0034（组件算出的数作为事实）；0035（计数和分组）；规范问题 6
范围：数学插件 0.20.0；core 不变；播放器版本只在建造需要时升

## 背景

- 主题覆盖计数（2026-12-03）里「带状图、条形模型、比例表」一族：139 张关键图，112 个主题；121 张今天完全画不出，18 张只能用数轴画一部分。学生 4 到 12 岁，大多 6 到 10 岁。
- 规范问题 6：模型给的事实或教学对象不同，就是不同的函数；只有画法不同的，是一个选项。
- 产品负责人的规则（2026-12-02）：题目问的数由程序算，模型只写题目给的事实，并说明哪个数是未知的。
- 0017 把双数轴留给了「比例组件」：本决定的 `ratio_table`。

## 决定

### 1. `part_whole` 的线段图（设计决定 1，选 a）

`math/part_whole@1` 加一个参数，其他参数、事实和范围都和 0035 一样：

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| layout | 选项 bond、bar | 否 | bond | | 隐藏 |

- 画法：整体是上面的一条，部分是下面一条里按比例分开的几段，两条一样长。算出的数在 `reveal` 前写成「?」。
- 部分比整体大：两条按同一个比例画，部分那条比整体长，缺的那段不画，卡片写明（0035 第 6 条）。
- 一段不比它自己的数窄：按比例太窄的段（0、9,990 和 10 里的 10）加宽到写得下它的数，其他段按比例让出；这是版面的 settle，课的数第一次这样时记一条记录（`widened`）。
- `layout` 是 0.20.0 加的参数（`since`），写了它的课需要 `plugin:math/part-whole-layout@1`。没写的课和以前一个字节都不差。

### 2. `math/compare_bars@1`（设计决定 2，选 a）

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| given | 选项 amounts、difference | 是 | amounts | | 隐藏 |
| first | 数 | 是 | 12 | 0 到 10,000，两位小数 | 可调 |
| second | 数 | given 是 amounts 时必填 | | 0 到 10,000，两位小数 | 可调 |
| difference | 数 | given 是 difference 时必填 | | 0 到 10,000，两位小数 | 可调 |
| direction | 选项 more、fewer | given 是 difference 时必填 | | | 隐藏 |
| reveal | 是/否 | 否 | 否 | | 可调 |
| show_sentence | 是/否 | 否 | 否 | | 可调 |
| first_label、second_label、unit | 文字 | 否 | 无 | 短文字 | 隐藏 |

- 画法：两条从左边对齐，短的一条用虚线补到长的一条的末端，补出的那段标着相差的数。
- `given` 是 amounts 时程序算相差；是 difference 时程序按 `direction` 算第二个数（多：加；少：减）。算出的数在 `reveal` 前写成「?」。
- `show_sentence`：一个算式（12 − 7 = 5；7 + 5 = 12；12 − 5 = 7）和一个比较（12 > 7），有 `unit` 时每个数后面写单位。
- 课写「少」而相差比第一个数大：第二个数会小于 0，调用被拒绝（`valid`，课自己不可能写出的组合，再问一次）。学生也到不了：`valid` 拒绝的值，学生的控件放下不用（0032 第 3 条）；「少」的时候 `difference` 的滑杆停在第一个数，`first` 的滑杆停在相差，所以第二条最短是 0（画成起点的一道线）。设计文档原来写「学生拖到这里时卡片写明」，因为这条规则到不了，不画这句话。

### 3. `math/unit_bars@1`（设计决定 3，选 a）

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| bars | 行：units、label | 是 | 一条 5 份 | 1 到 3 行；units 整数 1 到 20；label 短文字 | 每个 units 可调；label 隐藏 |
| given | 选项 total、bar、difference、unit | 是 | total | | 隐藏 |
| known_bar | 整数 | given 是 bar 时必填 | | 1 到 3 | 隐藏 |
| value | 数 | 是 | 40 | 0 到 10,000，两位小数 | 可调 |
| shaded | 整数 | 否 | 0 | 0 到 20 | 可调 |
| reveal | 是/否 | 否 | 否 | | 可调 |
| unit_labels | 选项 values、percents | 否 | values | | 隐藏 |
| unit | 文字 | 否 | 无 | 短文字 | 隐藏 |

- 程序先算一份：total 是 value ÷ 所有的份数；bar 是 value ÷ 那一条的份数；difference 是 value ÷ 第一、二条份数的差；unit 就是 value。每条是它的份数 × 一份，总数是各条的和。已知的数从不改。
- 画法：每条是一排一样宽的格子，从左边对齐；已知的数总是写着（总数写在下面一行，一条的数写在那条右边，相差标在第一、二条多出的那几格上，一份的数写在第一格里）；`reveal` 写出每一份和每一条。
- `shaded`：第一条从左涂几份，下面写 3/5 × 40 = 24（`unit_labels` 是 percents 时写 60% × 40 = 24），结果在 `reveal` 前是「?」。
- `unit_labels` 是 percents：第一条是 100%，每份写它的百分数。
- 课写的组合不可能的，调用被拒绝（`valid`）：difference 但少于两条，或第一、二条份数一样；`known_bar` 大于条数。学生拖到第一、二条一样长时，这个值同样被放下（0032 第 3 条），滑杆跳过它；设计文档原来的「卡片写明」用不上，不画。

### 4. `math/ratio_table@1`（设计决定 4，选 a）

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| quantities | 行：base、label | 是 | 3、5 | 2 到 3 行；base 0.01 到 10,000，两位小数；label 短文字 | 每个 base 可调；label 隐藏 |
| rows | 行：value、of | 是 | 6、9（of 1） | 1 到 8 行；value 0 到 10,000，两位小数；of 必填，1 到量的个数 | 每个 value 可调；of 隐藏 |
| layout | 选项 table、double_number_line | 否 | table | | 隐藏 |
| shown | 整数 | 否 | 全部 | 0 到行数 | 可调 |
| reveal | 是/否 | 否 | 是 | | 可调 |
| show_factors | 是/否 | 否 | 否 | | 可调 |

- `quantities` 是基本比（3 : 5；1 km : 1,000 m），画成第一列。`rows` 的每一行写一个数 `value` 和它是第几个量 `of`（修订 1），程序按基本比算出这一列的其他量：第 i 个量 = value ÷ 第 of 个 base × 第 i 个 base。算出的格子在 `reveal` 前是「?」。
- 表：每个量一行，每个比一列，课的顺序不变。双数轴：两条平行的数轴，从 0 开始，每个比按它的值放在两条轴上同一个位置。
- **双数轴只画两个量**（产品负责人的提醒）：三个量的双数轴调用被拒绝（`valid`，课自己不可能写出的组合）；学生不能改 `layout`，也不能加减量，所以学生到不了。表画两个或三个量。
- `show_factors`：相邻两列之间写倍数：至少 1 的写 ×3、×1.5；小于 1 的，整数分之一写 ÷2，两位小数写得准的写 ×0.45，其他写成除（≈ ÷571.43）；到 0 是 ×0；前一列是 0 时不写。倍数写在弧上；表上在表的上面，双数轴上在第一条轴的上面。
- 一行写 0：整列是 0。行不按大小排：表照课的顺序；双数轴按值放。双数轴上太近的刻度，数字按顺序向旁边分开，各用一条细线连到自己的刻度（一行放不下时字变小，最小 10）；课的数第一次这样时记一条记录（`spread`）。和另一列同一个位置、同样的数，只写一次。

### 5. 小数（设计决定 5，选 a）

- `compare_bars`、`unit_bars`、`ratio_table` 的数可以有两位小数。多于两位的调用被拒绝（`valid`），参数的说明写着「两位小数」。`part_whole` 仍是整数。
- 卡片写数：最多两位小数，末尾的 0 不写（4.5，不是 4.50）。程序算出的数不能用两位小数写准的，写成「≈ 3.33」，从不悄悄四舍五入。事实的 `text` 用同一个格式，`value` 是没舍入的数。

### 6. 学生的范围（`limits`）

- 每张卡的滑杆照 0035 `part_whole` 的规则：0 到课的数里最大的那个的两倍（取整到整齐的数，至少 10，最多 10,000）；步长是能整除课的所有数的最大的 10 的幂，从 0.01 起（4.5 和 12 是 0.1；40 和 70 是 10），而且最多是范围的十分之一，所以滑杆至少有十步（只有 1000 时步长是 100、到 2000，不是 1000）。课的数都在步长上。
- `ratio_table` 的范围按量分开：每个量一个范围，由它的 base 和写在这个量上的每一列的数（`of` 是它的列）定（1 km : 1000 m、各列都写 km 时，km 的滑杆是 0 到 10、步长 0.1，m 的 base 是 100 到 2000、步长 100）。一列的滑杆用它的 `of` 那个量的范围。课的设置超出某个量的范围时，记一条 `quantity_n_reach`。
- 课的设置播放动画时，经过的数按卡片的步长读（12 到 20 时卡片数 12、13……20），不会把课给的数写成「≈ 13.47」。课和学生的数本来就在步长上，所以只有动画经过的数会被这样读。
- `ratio_table` 的 base 从一个步长起（不能是 0）。`unit_bars` 的 units 1 到 20，`shaded` 0 到第一条的份数。`ratio_table` 的 `shown` 0 到行数。
- 条的长度按课的数留的比例画；学生的数超过了，图变小（「数多了图变小」），卡片大小不变。
- 学生把第一条的份数拖到比 `shaded` 少：`shaded` 跟着变成份数（0035 的 `dependents`）。
- `valid` 拒绝的组合学生到不了：控件放下那个值，回到卡片的值（0032 第 3 条）。

### 7. 课写的值

在 `allowed` 之内，下面这些由函数体处理，从不拒绝：

| 情况 | 处理 |
| --- | --- |
| part_whole 线段图：一段按比例太窄 | 加宽到写得下它的数，记一条记录（`widened`） |
| unit_bars：`shaded` 大于第一条的份数 | 全涂，记一条记录（界限） |
| ratio_table：`shown` 大于行数 | 全画，记一条记录（界限） |
| ratio_table 双数轴：刻度太近 | 数字向旁边分开、连线到刻度，记一条记录（`spread`） |
| ratio_table：一行是 0；行不按大小 | 整列是 0；表照课的顺序，双数轴按值放 |
| compare_bars：两个数一样 | 两条一样长，相差 0 |

拒绝的（`valid`，这一段再问一次）：多于两位小数；compare_bars「少」而相差大于第一个数；unit_bars 的 difference 少于两条或第一、二条一样，`known_bar` 大于条数；ratio_table 三个量的双数轴。

### 8. 组件算出的数作为事实

| 组件 | `facts` |
| --- | --- |
| part_whole | 和 0035 一样 |
| compare_bars | `difference` 或 `second`（算出的那个）、`sentence`（算式和比较的文字） |
| unit_bars | `unit_value`、`bar_1` 到 `bar_3`、`total`、`shaded_value`（`shaded` 大于 0 时） |
| ratio_table | `pairs`（每列的比的文字，3 : 5 = 6 : 10）、`unit_rate`（第二个量 ÷ 第一个量） |

- 和 0035 一样只读 `lesson_args`，和 `reveal` 开没开无关。

### 9. 固定的文字

- 组件自己的文字（「总数 {n}」「一份 {n}」、四种图的名字）和控件的名字中英文各一套，由 runtime 的译者按 locale 给出。算式只用数和符号，不用翻译。

### 10. 给 Jev 的说明

三行新的加在现有所有行的后面；`part_whole` 那一行改写成也说线段图，位置不变（Jev 检查会看它）：

- `part_whole`：A part-whole diagram, as a number bond or a bar: a whole and two or three parts, with one number to find: splitting a number into parts, a missing part, and the related addition and subtraction facts.
- `compare_bars`：Two bars lined up at the left, with the difference between them marked: comparing two amounts, how many more or fewer, how much longer or shorter, and finding one amount from the other.
- `unit_bars`：Bars made of equal units, with one value known: a fraction or percent of an amount, sharing a quantity equally, dividing in a ratio, and one amount as a number of times another.
- `ratio_table`：A ratio table or a double number line of equivalent pairs: equivalent ratios, unit rates and unit prices, converting units, scale drawings and maps, and scaling a proportional relationship.

0.12 的下限在 Jev 检查后重读（设计「Boundaries and Jev」的四条）；检查是付费的，等产品负责人同意。

### 11. 相邻的组件

- 数物体、分圆片、余数：`share`、`equal_groups`；数量和较大的数：`unit_bars`。
- 一条数轴上的跳：`number_line`；两条对齐的刻度：`ratio_table`。
- 按类别的数据：`bar_chart`；应用题里的两个数：`compare_bars`。
- 正比例的图像：`function_plot`；它的表：`ratio_table`。
- Coach 原有的 `table` 是模型自己写的静态格子；`ratio_table` 的格子由程序算，学生能改行。

### 12. 版本

- 数学插件 0.20.0：`plugin:math/compare-bars@1`、`plugin:math/unit-bars@1`、`plugin:math/ratio-table@1`、`plugin:math/part-whole-layout@1`。
- 三个组件和 0035 的四个一样画成内部的 `counters` 卡片；core 不变。

### 13. 名字和数放在卡片里

- 条和量的名字（`first_label`、`second_label`、`bars` 和 `quantities` 的 `label`）最多 24 个字。名字的那一列最宽 150（比例表 160）；放不下的名字字变小，最小 10，再放不下就分两行（在最靠中间的空格分开，没有空格就从中间分开）。一张卡的名字用同一个字号。24 个汉字在 10 号字两行时每行 120，放得下。
- 条后面写的数（`unit_bars` 每条的数，`compare_bars` 写在条外的数）同样变小或分两行（「≈ 266.67」和「cm」），一张卡的这些数用同一个字号，都在卡片里。

## 不做

- 部分与整体线段图上的分数或小数部分（设计决定 5）；多于三部分；两条共用一个总数。
- 带余数的线段图（余数用 `share` 的圆片）；多步题合成一张图；带符号的代数条；古氏积木。
- 在条上点按或拖动（v1 只有滑杆和勾选框）。
- 钱的数写两位（4.50）：卡片写 4.5。

## 检查（都是免费的）

- 每个组件一张真值表测试（规范 D2），覆盖设计文档「D2 truth tables」的每一行和本决定第 7 条的每一行：每条是它的份数 × 一份；相差总是画出的那段；每列是基本比 × 它的倍数；两种画法写出一样的比；已知的数从不改。
- 拒绝：第 7 条的每个拒绝；三个量的双数轴；多于两位小数。
- 版本：没写 `layout` 的 `part_whole` 课的要求和画出的图和以前一样（逐字节）；签名多一个隐藏的 `layout`。现有其他组件的签名、说明和 schema 不变（逐字节）。
- 事实：每个 `text` 和卡片上写的一样；只读 `lesson_args`；`reveal` 关着时也有。
- 浏览器检查：四种图在 1366 和 1920 宽，中英文，控件面板，滑杆到两端时卡片大小不变、画的都在卡片里。

## 修订 1（2026-12-08）：每一列写明它的数是第几个量（`of`，必填）

- **原因**：第 2B-3 阶段确认课 TB-05。题目是「每 100 千米用 6 升油，250 千米、400 千米各用多少油」。模型照题目的顺序写基本比：油 6 : 千米 100。但它把每一列写成题目给的千米数 250、400，而原来的签名规定每一列写的是第一个量（油）。卡片于是写出 250 升 ↔ ≈ 4166.67 千米，讲解说的却是 250 千米用 15 升。Coach 的说明写了这条规定，但一个数是哪个量，只靠量的顺序决定，模型容易写反。这样的卡片是合法的，只是答了另一道题，程序查不出来。
- **决定**（产品负责人 2026-12-08 选 a，并要求 `of` 必填）：
  - `rows` 的每一行加 `of`：整数，1 到量的个数，必填，学生隐藏。`value` 是第 `of` 个量的数，程序算出其他的量。
  - 模型照题目给的数写，再写明它是哪个量。不写 `of` 的调用被拒绝，所以模型不能漏写 `of: 2`、让程序悄悄当成第 1 个量。
  - `of` 大于量的个数时被拒绝：「'rows 2 of' is 3, but there are 2 quantities」。学生改不了 `of`，所以学生到不了。
- **画法**：
  - 每列里课给的那个数是已知的，其他的是算出的（`reveal` 前写「?」）。双数轴上两条轴都可能有算出的数，同样着色。
  - 相邻两列的倍数按两列各自对基本比的倍数算，和 `of` 无关。
  - 双数轴的位置仍按第一个量（给出的或算出的）放。
  - 每个量的滑杆范围见第 6 条。
- **同一次修订的两处画法**（产品负责人看确认课时指出）：
  - 倍数弧的箭头沿曲线末端的切线画：弧是二次曲线，切线从控制点指向终点，两笔各偏 28°。原来是固定的两笔，宽的弧上看起来是歪的钩。
  - 双数轴卡片角上的标签写 DOUBLE NUMBER LINE，不再写 RATIO TABLE。
- **版本**：数学插件仍是 0.20.0。`ratio_table` 还没有在任何地方生成过课：Coach 0.40.0 没有合并，发布顺序是 OLL → Learn → Coach。所以不存在没写 `of` 的课，也不会有旧的播放器遇到写了 `of` 的课。
- **检查**（免费）：
  - 真值表：TB-05 的题（列写在第二个量上）、km 和 m 混写、三个量中写在第三个量上。
  - 拒绝：不写 `of`、`of` 超出量的个数、`of` 为 0。
  - 每列的滑杆用它的量的范围。
  - 箭头和切线的角度（窄的、宽的、向左的弧）。
  - 浏览器检查：列写在第二个量上的表和双数轴、卡片角上的标签。

