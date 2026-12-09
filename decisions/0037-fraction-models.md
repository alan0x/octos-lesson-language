# 0037：分数模型作为组件——分数的部分、分数条、百格图

状态：Proposed（产品负责人 2026-12-09 批准设计的五项建议，并加了卡片大小不变的规则；本决定待审阅）；修订 1（2026-12-08，产品负责人看过确认课之后，见文末）
日期：2026-12-09
依据：第 2B-4 阶段设计「Phase 2B-4 design: Fraction models」；0021（分数和面积模型，试用）；0032（组件调用）；0034（组件算出的数作为事实）；0035（计数和分组）；0036（带状图、条形模型和比例表）；规范问题 6
范围：数学插件 0.21.0；core 的组件接口多一个可选参数（第 9 条）；Jev 的组件问题去掉 0021 的一行、加三行（第 10 条）

## 背景

- 主题覆盖计数里「分数模型」一族：102 张关键图，67 个主题；今天没有一张能完全画出，8 张只能用数轴画一部分。学生 5 到 11 岁，大多 7 到 10 岁。
- 0021 的分数卡是一个函数、五种画法（比较、等值、再分、多个整体、平分），必填的参数很少。它的试用课里，第一次回答创建的卡片常常没有数：0021 修订 2 查到原因是第一次回答的 schema 什么都不要求。
- 规范问题 6：模型给的事实不同，就是不同的函数。0021 的五种画法按这条分成三个函数：多个整体和再分是 `fraction_parts` 的参数；比较和等值是 `fraction_strips`；平分是一个集合的几分之几，归 `share`（0035）。
- 产品负责人的规则（2026-12-02）：题目问的数由程序算，模型只写题目给的事实。

## 决定

### 1. 三个函数，退休 0021 的卡片（设计决定 1、2，选 a）

- v1 是 `math/fraction_parts@1`、`math/fraction_strips@1`、`math/hundred_grid@1`。乘法的面积模型、几个整体平分给几个人、带整体拆分的加减留到以后。
- 0021 的 `fraction_model` 退休：
  - Jev 的组件问题不再有它的一行（第 10 条）。
  - 在 Coach 里它仍是关着的试用，和今天一样从不提供；它的代码、测试和试用开关在第 2B-4 阶段发布之后的清理中一起去掉（设计决定 2 的原话）。
  - 它在 OLL 的代码和播放器的画法保留，已经存下的课照常播放。删除代码另作一个决定。

### 2. `math/fraction_parts@1`：一个分数，画在相等的整体上

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| numerator | 整数 | 是 | 3 | 0 到 72 | 可调 |
| denominator | 整数 | 是 | 4 | 1 到 12 | 可调 |
| shape | 选项 bar、circle、rectangle | 否 | bar | | 隐藏 |
| split | 整数 | 否 | 1 | 1 到 4 | 可调 |
| as_mixed | 是/否 | 否 | 否 | | 可调 |
| reveal | 是/否 | 否 | 是 | | 可调 |
| label | 文字 | 否 | 无 | 最多 24 个字 | 隐藏 |

- **整体的个数**：程序算，numerator ÷ denominator 向上取整，至少 1。numerator 最多是 6 × denominator（6 个整体，设计决定 4）。
- **画法**：
  - 每个整体分成 denominator 份一样大的部分，从第一个整体起涂 numerator 份。
  - 条：每个整体一条，从上到下，部分从左到右涂。
  - 圆：最多三个一行，部分从 12 点起顺时针涂。
  - 长方形：分成几行几列，程序取最接近正方形的分法（12 → 3 × 4，6 → 2 × 3，7 → 1 × 7），最多三个一行，从左上起一行一行涂。
  - `label` 写在图的上面（「比萨」）。分数竖着写在图的下面。
- **再分（`split`，设计决定 3）**：
  - 每一份再分成 `split` 份。原来的分界线粗，新的分界线细。
  - 涂的面积不变：3/4 再分成 2 份，画成 6/8。
  - 一个整体最多 24 份：denominator × split 大于 24 的调用被拒绝。
- **带分数（`as_mixed`）**：7/4 写成 1 3/4，8/4 写成 2。真分数不变。
- **卡片写的分数**：
  - 写 3/4。再分时写 3/4 = 6/8。带分数时写 1 3/4 = 1 6/8。
  - `reveal` 关着时写「?」，图照画：「涂了几分之几」的题，答案在打开 `reveal` 之后。

### 3. `math/fraction_strips@1`：两到四个分数，画在一样长的条上

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| strips | 行：numerator、denominator、label | 是 | 1/2、1/3 | 2 到 4 行；numerator 整数 0 到 12；denominator 整数 1 到 12；label 最多 24 个字 | 每行的 numerator、denominator 可调；label 隐藏（只是一个分数的 label 不画，修订 1） |
| common_unit | 是/否 | 否 | 否 | | 可调 |
| reveal | 是/否 | 否 | 是 | | 可调 |

- **画法**：
  - 每条是一个整体，一样长，从上到下，课的顺序不变，从左边涂 numerator 份。
  - 名字写在条的左边（0036 第 13 条的变小和分两行规则，名字列最宽 100），分数竖着写在条的右边。
  - v1 每条最多一个整体：numerator 大于 denominator 的调用被拒绝。
- **通分（`common_unit`，设计决定 3）**：
  - 每条按各分母的最小公倍数再分，新的分界线细。条右边写 2/3 = 4/6。
  - 最小公倍数大于 24 时，打开 `common_unit` 的调用被拒绝（`valid`）。学生拖到这样的组合时，这个值同样被放下（0032 第 3 条）。
- **比较**：
  - 条下面一行，按从小到大写，相等的用 =：1/5 < 1/3 < 1/2，2/3 = 4/6。用交叉相乘比，不用小数。
  - `reveal` 关着时按课的顺序写，中间是「?」（2/3 ? 3/4）。
  - 这一行总是留着，卡片高度不变。

### 4. `math/hundred_grid@1`：百分之几，作为分数、小数和百分数

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| shaded | 整数 | 是 | 35 | 0 到 200 | 可调 |
| unit | 选项 hundredths、tenths | 否 | hundredths | | 隐藏（课可以换，修订 1） |
| show_fraction | 是/否 | 否 | 是 | | 可调 |
| show_decimal | 是/否 | 否 | 是 | | 可调 |
| show_percent | 是/否 | 否 | 否 | | 可调 |

- **两种格**：
  - `hundredths`：每个方块是 10 × 10 的格子，`shaded` 是涂的小格数。
  - `tenths`：同样大的方块分成 10 列，`shaded` 是涂的列数（0 到 20），多于 20 的调用被拒绝。
  - 两种方块一样大，十分之几和百分之几画在同一个大小上。
- **涂法**：一列一列涂，从左上起（和 0021 在数学插件 0.4.1 起的一样）。35 是三整列和第四列的 5 格，看得出 3 个十分之一和 5 个百分之一。
- **第二个方块**：超过一个整体（100 个百分之一或 10 个十分之一）时画第二个方块。
- **写出的形式**：方块下面一行，各形式按打开的开关写：
  - 分数，能约分时也写最简分数：35/100 = 7/20；
  - 小数：0.35；
  - 百分数：35%。
  - 这一行总是留着。设计文档原来把参数叫 `hundredths`；因为 `tenths` 时它是十分之几，改名 `shaded`。

### 5. 卡片的大小不随学生的操作变（产品负责人 2026-12-09）

- **规则**：学生拖动滑杆，从不改变 `fraction_parts` 的整体个数，也从不加上或去掉 `hundred_grid` 的第二个方块：卡片不会在学生手下变大变小。
- **怎么做到**：
  - 卡片的 frame 记下课画的个数：`wholes`（课的数里最大的那个分数要几个整体）和 `grids`（课的 `shaded` 超过一个整体时是 2）。
  - 画多少个整体或方块只看 frame。学生的分数小了，多出的整体或方块照画、不涂。
  - 学生的滑杆停在 frame 能画的范围：`numerator` 最多 `wholes` × 现在的 denominator；`shaded` 最多 `grids` × 100（tenths 时 × 10）。
  - 学生的 denominator 最小是 numerator ÷ `wholes` 向上取整：要画的整体不会多于 frame 的，所以学生的操作从不改动另一个值。要把 7/4 拖成 7/3 以下，学生先把 numerator 拖小。
  - 课自己的 `sets` 可以加大 frame，像 0036 的 `room` 和滑杆范围：只加大，不缩小，第一次加大时记一条记录（`wholes`、`grids`）。
- **其他不变的**：
  - `fraction_strips` 的条数学生改不了，`split` 和 `common_unit` 只加细线、不改大小，`as_mixed` 和 `show_*` 只改写出的字，写字的行总是留着。
  - 三张卡片的宽都是 560（0035 的 `COUNTERS_WIDTH`）。

### 6. 学生的范围（`limits`）

| 卡片 | 参数 | 范围 |
| --- | --- | --- |
| fraction_parts | numerator | 0 到 `wholes` × denominator，步长 1 |
| fraction_parts | denominator | numerator ÷ `wholes` 向上取整（至少 1）到 12，且 denominator × split ≤ 24 |
| fraction_parts | split | 1 到 4，且 denominator × split ≤ 24 |
| fraction_strips | 每行 numerator | 0 到这一行的 denominator |
| fraction_strips | 每行 denominator | 1 到 12 |
| hundred_grid | shaded | 0 到 `grids` × 100（tenths 时 × 10） |

- `fraction_parts` 的三个滑杆互相限制范围，不互相改值：`dependents` 看不到 frame 的 `wholes`，而范围看得到。
- 把 `fraction_strips` 一行的 denominator 拖到比 numerator 小时，numerator 跟着变小。
- 所有滑杆都是整数，至多 72 步，都走得到每个值。

### 7. 课写的值

| 情况 | 处理 |
| --- | --- |
| numerator 是 0 | 不涂，写 0/4 |
| numerator 是 denominator 的倍数 | 整个涂满，带分数写成整数（8/4 = 2） |
| denominator 是 1 | 每个整体是一份 |
| 课的 `sets` 要更多整体或第二个方块 | frame 加大，记一条记录（第 5 条） |

拒绝（`valid`，这一段再问一次）：
- `fraction_parts`：numerator 大于 6 × denominator；denominator × split 大于 24。
- `fraction_strips`：一行的 numerator 大于它的 denominator；`common_unit` 打开而最小公倍数大于 24。
- `hundred_grid`：`tenths` 而 `shaded` 大于 20。

### 8. 组件算出的数作为事实

| 组件 | `facts` |
| --- | --- |
| fraction_parts | `fraction`（3/4，值 0.75）；`mixed`（numerator 不小于 denominator 时：1 3/4、2）；`recut`（split 大于 1 时：6/8） |
| fraction_strips | `strip_1` 到 `strip_4`（2/3）；`order`（1/5 < 1/3 < 1/2）；`common_denominator`（最小公倍数）；`common_forms`（2/3 = 4/6，1/2 = 3/6） |
| hundred_grid | `fraction`（35/100）；`lowest_terms`（7/20）；`decimal`（0.35）；`percent`（35%） |

- 和 0035、0036 一样只读 `lesson_args`，和 `reveal`、`common_unit`、`show_*` 开没开无关：开关只决定卡片写什么，模型总能说出这些数。设计文档原来写「只给打开的形式」，按 0036 第 8 条改成都给。

### 9. 固定的文字和控件的名字

- 组件自己的文字和控件的名字中英文各一套，由 runtime 的译者按 locale 给出：三种图的名字，分子、分母、每份再分、写成带分数、通分、写出分数、小数、百分数。分数和算式只用数和符号。
- **一行有两个可调的字段**（分数条的分子和分母）：今天一行的控件都用这一行的名字（「第 1 条」），分子和分母的两个滑杆会叫同一个名字。
  - core 的可选接口 `rowLabel` 多一个可选参数 `field`（行里的字段名），runtime 先问它，再用行自己的名字。
  - 分数条的控件写「第 1 条的分子」，有名字时写「小明：分子」。
  - `ratio_table` 是今天唯一用 `rowLabel` 的组件，它的行没有名字字段，所以写出的字不变（测试会比）。

### 10. 给 Jev 的说明

- `fraction_model` 一行从 Jev 的组件问题中去掉（`COMPONENT_IDS`）。
  - **原因**：它退休了，Coach 不再提供；但 Jev 若仍看到它，会把分数题的一部分分给一个不提供的组件，从 `fraction_parts` 拿走分数。
  - **影响**：这一行之后的各行往前移一位。这是第一次去掉一行。Jev 检查（付费，等产品负责人同意）会看它前后各行的题是否仍然选对。
- 三行新的加在所有行的后面（每行最多 200 个字符；`fraction_parts` 的一行比设计文档的短；`fraction_strips` 的一行不写「a fraction wall」：Coach 的检查不让说明里出现 wall 这类题目故事里的词，而「同一个整体的条，一条在另一条上面」已经是分数墙）：
  - `fraction_parts`：One fraction as equal parts of a bar, circle or rectangle, some shaded: naming fractions, unit fractions, fractions of one or more wholes, mixed numbers, and each part cut again for equal fractions.
  - `fraction_strips`：Two to four fractions on strips of the same whole, one above another: comparing and ordering fractions, equivalent fractions, and fractions recut to a common unit.
  - `hundred_grid`：A ten-by-ten grid of hundredths with some squares shaded: hundredths and tenths as fractions and decimals, decimals and percents of one whole, and amounts over one whole on a second grid.
- `share` 和 `unit_bars` 的行不变：它们已经写着「a fraction of a set」和「a fraction or percent of an amount」。
- 0.12 的下限在 Jev 检查后重读。

### 11. 相邻的组件

- 一个集合的几分之几（12 个苹果的 2/3）：`share`。分数是一个连续整体（一条、一个圆、一个长方形、一个方块）的几分之几：本决定。
- 一个有数的量的几分之几或百分之几（64 元的 3/8，80 元打 65 折）：`unit_bars`。分数本身，没有每个整体的数：本决定。「涂出 35%」是 `hundred_grid`；「80 的 35%」是 `unit_bars`。
- 数轴上的一个点或一段（在数轴上标出 3/4、两个整数之间的分数）：数轴。面积和长度模型、在一样大的整体上比：本决定。
- 等值的比：`ratio_table`。等值的分数：`fraction_strips`。

### 12. 版本

- 数学插件 0.21.0：`plugin:math/fraction-parts@1`、`plugin:math/fraction-strips@1`、`plugin:math/hundred-grid@1`。
- 三个组件和 0035、0036 一样画成内部的 `counters` 卡片，角上的标签写 FRACTIONS、FRACTION STRIPS、HUNDRED GRID。
- core 只多第 9 条的可选参数。0021 的 `fraction_model` 的签名、画法和行为一个字节都不变，只是 Jev 不再问它。

## 不做

- 乘法的面积模型（a/b × c/d）；几个整体平分给几个人；加减时一个整体拆开或几份合成一个整体（设计决定 1）。
- 折纸、拼块的动画；在图上点按涂色（v1 只有滑杆和勾选框）。
- 分数条上超过一个整体的条；分母大于 12；一个整体多于 24 份。
- 0021 的代码的删除（发布之后另作决定）。

## 检查（都是免费的）

- **真值表**：每个组件一张（规范 D2），覆盖第 2 到 4 条的每个画法和第 7 条的每一行。
  - 涂的面积是 numerator ÷ denominator 个整体，再分前后一样；
  - 比较和交叉相乘一致；
  - 最简分数、小数、百分数一致；
  - 一列一列地涂。
- **拒绝**：第 7 条的每个拒绝。
- **卡片大小**（第 5 条）：
  - 每张卡把每个可调的参数拖到两端，再把 denominator 和 `split` 来回拖，卡片的宽高和整体、方块的个数都不变；
  - 课的 `sets` 加大时记一条记录，不缩小。
- **事实**：每个 `text` 和卡片上写的一样；只读 `lesson_args`；开关关着时也有。
- **控件的名字**：分数条的分子和分母分开叫；`ratio_table` 的控件名字和以前一样。
- **版本**：现有组件的签名、说明和 schema 不变（逐字节）；Jev 的组件问题只少 `fraction_model` 一行、多三行。
- **浏览器检查**：三种图在 1366 和 1920 宽，中英文，控件面板。
  - 6 个整体的条、圆和长方形，一个整体 24 份（12 × 2、8 × 3、6 × 4）时每条分界线都分得清；
  - 通分到 24 的四条分数条，两个方块的百格图；
  - 滑杆到两端时卡片大小不变、画的都在卡片里。

## 修订 1（2026-12-08，产品负责人在确认课之后批准）

确认课（8 节课）查出两处卡片做不到课要的事，产品负责人批准按下面改；另记 Jev 检查之后的裁定。

### 1. 课可以换百格图的 `unit`

- **原因**：确认课 FM-07 先用十分之一画 0.6（10 列涂 6 列），再说「换成百分之一，6 列变成 60 个小格」；`unit` 是隐藏的，十分之一时 `shaded` 最多 20，两个 set 都被放下，卡片一直是 6 列，讲的和画的不一样。在全部 53 节记录的路线 B 课里只有这一节有被放下的 set。
- **规则**：
  - 课的 `set` 可以换 `unit`；学生不能换：它没有控件（`limits` 不给范围），练习也不能以它为目标（`checkComponentTarget` 按名字拒绝：学生在这张卡上不能改 'unit'）。
  - 换的时候程序把 `shaded` 换成新单位里的同一个量：6 个十分之一变成 60 个百分之一，60 个百分之一变成 6 个十分之一，记一条记录（`shaded`，从哪个单位到哪个单位）。
  - 只在 `unit` 真的变了时换：把它设成已有的值什么也不换。所以同一时刻写在换之后的 `shaded`（FM-07 的 60）是新单位的数，不会再换一次。
  - 换到十分之一而 `shaded` 不是整十（35 个百分之一是 3.5 列）：这个 set 被拒绝（`valid`：只能涂整列）。
  - OLL 按课写的顺序执行同一时刻的动作：写在换之前的 `shaded` 是旧单位的数（先 `shaded` 3 再换成百分之一，得 30）。Coach 在交给 OLL 之前，把同一张卡、同一时刻里的 `unit` 放在别的 `set` 前面，并记录；所以模型同时写的 `shaded` 按新单位算。
  - frame 和卡片大小不变（第 5 条）：两种方块一样大，换前换后整体的个数相同，`grids` 不变。`unit` 是选项，换的时候不做动画：卡片从 6 列直接变成 60 格，中间没有别的样子。
- **core**：`dependents` 多一个可选参数 `previous`（这次改动之前的参数），core 在课的 set 和学生的操作里都给它；在调用组件时是 undefined。另外五个有 `dependents` 的组件（ten_frame、equal_groups、share、unit_bars、fraction_strips）不读它，行为不变（测试照旧通过）。

### 2. 分数条上只是一个分数的名字不画

- **原因**：确认课和 schema 探测的 7 条分数条，名字都是它自己的分数（「3/4」）。名字是固定的（第 3 条：label 隐藏），控件又用它（第 9 条），所以控件写「3/4：分子」；学生拖动之后，条上写的分数变了，名字还是「3/4」。
- **规则**：
  - label 去掉两边空白后只是一个分数（`3/4`、` 3 / 4 `、`3／4`、`12⁄5`）时，不画、不进事实、不作控件的名字；控件回到按位置的名字：「第 1 条的分子」「Strip 1 numerator」。
  - 有字的名字（「Ana's ribbon」「3/4 cup」「四分之三」「1/2 + 1/4」）和小数（「0.75」）照画。
  - 任何只是分数的文字都不画，而不只是和这一条的分数相同的：名字固定而条上的分数会被学生改，一个分数作名字迟早和条上的不一致（「1/2」放在 2/4 的条上也不画）。
  - 课写的参数不变（`label` 还是模型写的），只是画出的名字和控件的名字。画面、事实和控件读同一个函数（`stripNameOf`）。
  - 参数说明写明：label 写这条代表什么，分数由程序写在右边，只是一个分数的 label 不画。

### 3. 第 11 条的注：Jev 检查之后的裁定（产品负责人 2026-12-08）

- **A2**：一个集合的几分之几的题，也接受 `fraction_parts`（`share` 仍是期望的第一选择）。第 11 条的分界（集合归 `share`）作为期望不变；Jev 把 `fraction_parts` 排在这类题的第一或第二不算错。
- **B3**：一个有数的量的百分之几，`hundred_grid` 作为第二选择可以接受（`unit_bars` 在前）；共用的 0.12 下限不变。
- **C1**：比较两个小数（0.45 和 0.5）时 `hundred_grid` 可以接受。
- **集合与有数的量的分界**（产品负责人 2026-12-08，按程序算出什么）：「一个集合里的几个是这个集合的几分之几？」用 `share`（它算出涂色的组占全部组的几分之几）；「一个有数的量的几分之几或百分之几是多少？」用 `unit_bars`（它算出这个数），一个集合也一样：「12 个苹果的 2/3 是几个」用 `unit_bars`。
- 这些裁定记在 Jev 检查的 `owner-rulings.json` 里，Jev 的各行没有改。

### 4. 版本

- 数学插件仍是 0.21.0：还没有发布的 Coach 写过这三个组件（Coach #252 没有合并），所以没有已存的课会被这次修订改变。
- Learn main（389f3de5）里的 0.21.0 会拒绝 `unit` 的 set，所以发布顺序是 OLL、Learn、Coach：能换 `unit` 的 Coach 不能早于钉到本修订的 Learn。
- Jev 的组件问题不变（各行没有改）。

