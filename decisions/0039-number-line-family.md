# 0039：数轴一族作为组件——分步、等距跳、多个点、一个点的几个名字

状态：Proposed（产品负责人 2026-12-09 批准设计的六项建议，都选 a；本决定待审阅；第 15 条「竖的数轴」待产品负责人定）
日期：2026-12-09
依据：第 2B-5 阶段设计「Phase 2B-5 design: the number line family」；0013（数轴）；0016（解集）；0017（数轴分步）；0024（数轴卡片自己的缩放）；0032（组件调用）；0034（组件算出的数作为事实）；0035（计数和分组）；0036（带状图、条形模型和比例表）；0037（分数模型）；规范问题 6
范围：数学插件 0.22.0；core 的 `required_when` 多一个可选的写法（第 3 条）；`number_line` 卡片多几个只有组件卡片能写的字段（第 13 条）；Jev 的组件问题去掉两行、加三行、改一行的说明（第 12 条）

## 背景

- 主题覆盖计数里「更多的数轴」一族：136 张关键图，124 个主题；其中 14 张已由 `ratio_table` 的双数轴画出，122 张还缺。学生大多 6 到 12 岁。
- 今天的四张数轴卡（Coach 的配方 `number_line`、`number_line_compare`、`number_line_rounding`、`number_line_steps`，编译成 0013 的 `number_line` 卡片）画不出：三个及以上的点、顺序、相邻的差或到 0 的距离、一个点的两个名字、几条对齐的数轴、两个刻度之间放大、用跳的次数表示的除法。
- 规范问题 6：模型给的事实不同，就是不同的函数。所以分成四个函数，各自的事实不同（设计决定 1）。
- 产品负责人的规则（2026-12-02）：题目问的数由程序算，模型只写题目给的事实，并说出哪个数是未知的。改变程序算什么的开关都是模型写出的输入，程序从不从哪些空填了去猜。

## 决定

### 1. 四个函数；退休两行；分步一行两族共用；四舍五入不变（设计决定 1、2、3，选 a）

- v1 是 `math/number_line_steps@1`、`math/number_line_skips@1`、`math/number_line_points@1`、`math/number_line_names@1`。
- Coach 的 `number_line`、`number_line_compare` 两个配方不再提供，Jev 的组件问题也不再有它们的行（第 12 条）。它们的代码和 OLL 的画法保留：已经存下的课照常播放，记录的课照常重放。
- `number_line_steps` 一行两族共用，和解集一行一样（第 2A 阶段设计决定 2(b)）：
  - Jev 的最高分是路线 B 的一行时（课用路线 B），这一行给 `math/number_line_steps@1`；
  - 最高分是旧的一行时（例如凑十），这一行给 Coach 旧的 `number_line_steps` 配方，凑十卡片之后的第二种看法照旧。记录的 106 节画了凑十卡片的课里有 42 节也画了数轴（18 道凑十题里的 15 道）。
  - 这一行的说明加宽到一跳（第 12 条），所以 Coach 旧的分步配方也收一步（Coach 的改动，不在 OLL）。
- Coach 的 `number_line_rounding` 配方和它的一行不变（设计决定 3）。
- `math/number_line_solution@1` 一个字节都不变。

### 2. 数的写法：每个数都在一个写出的单位上（`unit`）

- 四个函数的数都是 JSON 的数，加一个模型写出的 `unit`（选项）：
  - `1`：整数；
  - `0.1`、`0.01`、`0.001`：小数，到十分位、百分位、千分位；
  - `1/2` 到 `1/24`：分数，以这个分母为单位。
- 这是题目的事实（「以四分之一为单位数」「到百分位」），不是程序猜的。
- 每个数必须是 `unit` 的整数倍：离最近的倍数不超过 `unit` 的 5%（所以写 0.333 或 0.33 表示 1/3 都可以），否则调用被拒绝（`valid`）。程序把每个数取成最近的倍数 k × unit，此后都用这个准确的分数（k/分母），从不用小数近似。
- 学生的滑杆步长是 `unit`，所以滑杆停在 1/3 的倍数上，不会停在 0.33。
- 卡片怎么写一个数，看它的 `unit`：`1` 写整数，小数单位写小数（0.25），分数单位写分数（3/4）；分数大于 1 时按卡片的 `mixed`（是/否）写成带分数或假分数。
- `points` 和 `names` 的每一行有自己的 `unit`（2/3 和 3/5 在一条线上），`steps` 和 `skips` 整张卡一个 `unit`。

### 3. core：一个字段可以属于一个选项的几个值

- 0035 的 `required_when` 今天是 `{ parameter, equals }`：一个字段只属于选项的一个值。`skips` 的 size、count、end 各属于三个值中的两个，所以多一个可选的写法 `{ parameter, in: [值, 值] }`：选项是这几个值之一时必填，否则不能写（和 `equals` 一样，写了就拒绝）。
- `equals` 的写法和行为不变；现有 16 个组件不用 `in`，它们的签名、说明和 schema 一个字节都不变（有测试）。
- Coach 按值推出提供方 schema 的分支（每个值一支 `anyOf`）时，把 `in` 里的每个值都算上（Coach 的改动）。

### 4. `math/number_line_steps@1`：一个起点和一到四步，每步自己的数

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| unknown | 选项 end、start、move | 否 | end | | 隐藏 |
| start | 数 | unknown 是 end 或 move 时 | | −100,000 到 100,000 | 可调 |
| end | 数 | unknown 是 start 或 move 时 | | −100,000 到 100,000 | 可调 |
| moves | 行：by、label | unknown 是 end 或 start 时 | | 1 到 4 行；by 不为 0；label 最多 24 个字 | 每行的 by 可调；label 隐藏 |
| via | 选项 direct、next_ten、next_whole | 否 | direct | | 隐藏 |
| unit | 选项（第 2 条） | 否 | 1 | | 隐藏 |
| mixed | 是/否 | 否 | 否 | | 隐藏 |
| reveal | 是/否 | 否 | 是 | | 可调 |
| title | 文字 | 否 | | 最多 120 个字 | 隐藏 |

- **未知的数**（`unknown`）：
  - `end`：题目给起点和各步（38 + 5），程序算各个落点和终点。
  - `start`：题目给终点和各步（? + 3 = 8），程序倒着算起点。
  - `move`：题目给起点和终点（5 + ? = 12，从 5 数到 12），程序算这一步。
- **怎么跳**（`via`，设计里的「先凑整十」）：
  - `direct`：每步一跳。
  - `next_ten`：一步越过一个整十时画成两跳：先到这个整十，再跳剩下的（38 + 5 画成 38 → 40 → 43）。
  - `next_whole`：越过一个整数时一样（2.7 + 0.75 画成 2.7 → 3 → 3.45）。
  - 拆开的两跳由程序算，模型不写 +2、+3。
- **画法**：一条横的数轴，起点一个点，各跳是弧（0017 的跳的车道），每跳写它的数（+5、−3），终点一个点。
- **答案**：`reveal` 关着时，未知的数（终点、起点或那一步的数）写成「?」，它的刻度下的数也写「?」；弧和点照画（数轴上的位置本来就是数出来的，「?」藏的是写出的答案）。卡片的高度和 `reveal` 开着时一样。

### 5. `math/number_line_skips@1`：从一个起点等距地跳

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| unknown | 选项 end、count、size | 否 | end | | 隐藏 |
| start | 数 | 否 | 0 | −100,000 到 100,000 | 可调 |
| size | 数 | unknown 是 end 或 count 时 | | 大于 0，最多 100,000 | 可调 |
| count | 整数 | unknown 是 end 或 size 时 | | 1 到 24 | 可调 |
| end | 数 | unknown 是 count 或 size 时 | | −100,000 到 100,000 | 可调 |
| direction | 选项 forward、back | unknown 是 end 时 | | | 隐藏 |
| unit | 选项（第 2 条） | 否 | 1 | | 隐藏 |
| mixed | 是/否 | 否 | 否 | | 隐藏 |
| reveal | 是/否 | 否 | 是 | | 可调 |
| title | 文字 | 否 | | 最多 120 个字 | 隐藏 |

- **未知的数**：
  - `end`：几跳、每跳多少（4 跳，每跳 3），程序算终点 12 和每个落点。方向由 `direction` 写出。
  - `count`：起点、终点和每跳多少（从 0 到 12，每跳 3），程序算跳几次。终点不是整跳时，画整跳，再画剩下的一小段，写「余 2」（14 ÷ 3 = 4 跳，余 2）。方向看终点在起点的哪边，所以没有 `direction`。
  - `size`：起点、终点和跳几次（12 分 4 跳），程序算每跳多少；不是 `unit` 的倍数时照样准确地算（12 分 5 跳每跳 2.4，7 分 3 跳每跳 7/3），刻度跟着这个数。
- **画法**：每跳一个小弧（0013 的 `hops`），落点下的数都写出，最后一个落点是终点。跳超过 24 次的调用被拒绝。
- **答案**：`reveal` 关着时，未知的数写成「?」：终点；跳的次数（弧照画，可以数）；每跳的数（每个弧上写「?」）。高度不变。

### 6. `math/number_line_points@1`：一条线上的几个数

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| values | 行：value、unit、label | 是 | | 2 到 8 行；value −10,000,000 到 10,000,000；unit（第 2 条）；label 最多 24 个字 | 每行的 value 可调；unit、label 隐藏 |
| show | 选项 none、order、gaps、from_zero | 否 | none | | 隐藏 |
| zoom | 是/否 | 否 | 否 | | 隐藏 |
| mixed | 是/否 | 否 | 否 | | 隐藏 |
| reveal | 是/否 | 否 | 是 | | 可调 |
| title | 文字 | 否 | | 最多 120 个字 | 隐藏 |

- **画法**：每个数一个点，`label` 写在点上（「小明」「不可能」）；没有 label 时写这个数。刻度由程序定：能放下每个数的最小细分（每个整数 1 到 24 份），放不下时用 1、2、5 × 10ⁿ 的长线（0016 的 `planFrame`）。
- **`show`**（只改画法，所以是一个函数里的选项，问题 6）：
  - `order`：线下写出从小到大的顺序（−3 < 1/2 < 2.5）。
  - `gaps`：按大小排好以后，每两个相邻的数之间一个弧，写它们的差。不用选哪两个数。
  - `from_zero`：每个数到 0 一个弧，写它到 0 的距离（绝对值）。
- **放大**（`zoom`）：线下多画一条，是主线上第一个数所在的那一格（两个相邻的最小刻度之间）放大成十份，两条虚线连着；第一个数在放大的线上再画一次。学生拖第一个数时，放大的那一格跟着它走。
- **答案**：`reveal` 关着时，顺序、差、距离写成「?」；点照画。

### 7. `math/number_line_names@1`：一个点的几个名字

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| values | 行：value、unit、label | 是 | | 1 到 3 行；value 0 到 5；unit（第 2 条）；label 最多 24 个字 | 每行的 value 可调；unit、label 隐藏 |
| lines | 行：parts | 否 | | 1 到 3 行；parts 整数 1 到 24 | 每行的 parts 可调 |
| as_lowest | 是/否 | 否 | 否 | | 隐藏 |
| as_decimal | 是/否 | 否 | 否 | | 隐藏 |
| as_percent | 是/否 | 否 | 否 | | 隐藏 |
| mixed | 是/否 | 否 | 否 | | 隐藏 |
| reveal | 是/否 | 否 | 是 | | 可调 |
| title | 文字 | 否 | | 最多 120 个字 | 隐藏 |

- **画法**：
  - 没有 `lines` 时一条线，从 0 到能放下最大的数的整数（至少 1），刻度是第一个数的单位。
  - 有 `lines` 时画几条一样长、上下对齐的线，第 i 条每个整数分成 `parts` 份（二分之一、四分之一、八分之一）。每个数在每条线上都画一个点；落在这条线的刻度上时，写这条线的分母的分数（1/2 在八分之一的线上写 4/8）。不在刻度上时（1/3 在八分之一的线上），点画在两个刻度之间，不写分数，事实写「不在第 2 条线的刻度上」。
  - 一条竖的虚线穿过各条线上的同一个数。
  - 第一条线上，点的名字按开关多写几行：最简分数（6/8 → 3/4）、小数（0.75）、百分数（75%）、带分数（`mixed`）。除不尽的小数写成「≈ 0.333」，事实里准确地写（1/3 = 0.333…）。
- **答案**：`reveal` 关着时，除了课写出的那个名字，其他名字都写成「?」。
- 开关是隐藏的：写出几行名字在调用时就定了，所以卡片的高度不会变。

### 8. 卡片的大小不随学生的操作变（0037 第 5 条的规则）

| 函数 | 学生改什么 | 怎么不变 |
| --- | --- | --- |
| steps | 一步的数；起点或终点 | frame 按课的 `sets` 里每个落点定；滑杆停在落点不出 frame 的范围；步数、`via` 拆开的跳数按课定的留出车道 |
| skips | 每跳多少、跳几次、起点或终点 | frame 按课的 `sets` 里最大的「每跳 × 次数」定；次数的滑杆最多到 frame 放得下的；跳的那一排高度固定，跳多了字变稀，从不加行 |
| points | 一个数 | 数停在 frame 里；点的个数不变；名字的行按点的个数留；放大的那一行一直在 |
| names | 一个数；一条线的份数 | 线的条数不变；名字的宽度按滑杆范围里最长的名字留 |
| 都是 | 0024 的缩放 | 卡片里的比例变，卡片的大小不变（和今天一样） |

- 课自己的 `sets` 可以加大 frame，只加大、不缩小，第一次加大时记一条记录（和 0016 的解集一样）。

### 9. 学生的范围（`limits`）

| 卡片 | 参数 | 范围 |
| --- | --- | --- |
| steps | start、end、每行 by | frame 里，步长 `unit`；by 不停在 0 |
| skips | start、end | frame 里，步长 `unit` |
| skips | size | `unit` 到 frame 放得下 count 跳的最大值，步长 `unit` |
| skips | count | 1 到 frame 放得下的最大次数（至多 24） |
| points | 每行 value | frame 里，步长是这一行的 `unit` |
| names | 每行 value | 0 到 frame 的右端，步长是这一行的 `unit` |
| names | 每行 parts | 1 到 24 |

### 10. 课写的值

| 情况 | 处理 |
| --- | --- |
| 一个数不在它的 `unit` 上（离倍数超过 5%） | 拒绝 |
| steps：`by` 是 0 | 拒绝 |
| skips：count 超过 24；size 不大于 0 | 拒绝 |
| skips：终点不是整跳（unknown 是 count） | 画整跳和剩下的一段，写余数 |
| skips：每跳不是 `unit` 的倍数（unknown 是 size） | 准确地算，刻度跟着 |
| skips：终点在起点的反方向（unknown 是 count） | 往回跳，跳的次数一样算 |
| points：两个数一样大 | 两个点画在同一处，名字上下排开；顺序写「=」 |
| names：一个数不在某条线的刻度上 | 画在两刻度之间，不写分数，事实说明 |
| 课的 `sets` 要更大的 frame | frame 加大，记一条记录 |

- 拒绝的调用这一段再问一次（`valid`）。

### 11. 组件算出的数作为事实

| 组件 | `facts` |
| --- | --- |
| steps | `start`、`end`、每个落点 `landing_1`…（拆开的跳也算）、`sentence`（38 + 5 = 43；38 + 2 + 3 = 43） |
| skips | `start`、`size`、`count`、`end`、`remainder`（有时）、`sentence`（4 × 3 = 12；12 ÷ 3 = 4；14 ÷ 3 = 4 余 2） |
| points | 每个数 `value_1`…；`order`（−3 < 1/2 < 2.5）；`greatest`、`least`；`gaps`（相邻的差）；`from_zero`（到 0 的距离） |
| names | 每个数在每条线上的名字（`line_2`：4/8，或不在刻度上）；`lowest`；`decimal`（准确的，循环时写 0.333…）；`percent`；`mixed` |

- 和 0034 到 0037 一样只读 `lesson_args`，和 `reveal`、`show`、开关无关：模型总能说出这些数，卡片写不写由开关定。
- 每个 `text` 和卡片上写的一样，由同一个写数的函数写。

### 12. 给 Jev 的说明

- `number_line`、`number_line_compare` 两行去掉（`COMPONENT_IDS`），像 0037 去掉 `fraction_model` 一样。后面的各行往前移两位。
- `number_line_steps` 一行留在原处，说明加宽到一跳：A number line with a path of one to four jumps, each its own amount: adding or subtracting on a line, tens then ones, getting to the next ten or whole first, or counting up to find a difference.
- 三行新的加在所有行的后面：
  - `number_line_skips`：A number line with equal jumps from a start: skip counting, repeated addition and multiplication, division as how many jumps fit, and counting on in equal fraction or decimal steps.
  - `number_line_points`：Several numbers as points on a line: placing, comparing and ordering whole numbers, fractions, decimals or negatives, the gaps between them or distance from zero, and a closer look between two ticks.
  - （200 个字的上限：「on one line」写成「on a line」，199 个字。）
  - `number_line_names`：One point on a number line with several names: equivalent fractions on lines cut into different parts, a fraction as a decimal or percent, and improper fractions as mixed numbers.
- `number_line_solution`、`number_line_rounding` 两行不变。0.12 的下限在 Jev 检查后重读（三行加入）。
- Jev 检查的边界题：凑十题（JC-068、JC-079、MT-02 到 MT-04，看分步一行会不会高过凑十），分数条（FS-01 等），`ratio_table`（0 到 1 对 0% 到 100%），`hundred_grid`，`dot_plot`，`equal_groups`。

### 13. 画法：`number_line` 卡片，几个只有组件卡片能写的字段

- 四个组件都画成 0013 的 `number_line` 卡片，和解集一样，所以有 0024 的缩放、强调、车道。
- 新的画法**不放在 `number_line` 的内容里**，放在组件卡片呈现出的节点上（`number_line_view`，像条形图的 `statistics_of`）：播放器只在节点有 `component` 时把它交给数轴的画法（`NumberLineComponentView`）。课的数轴卡片没有这个字段，校验也从不见到它，所以课的卡片走的还是原来的路。字段：
  - `reserve`：第 8 条留的地方：车道数 `lanes`、刻度字的行数 `tick_rows`、点的名字的行数 `name_rows`，以及 `fraction_rows`（刻度字行按分数的高度留，线分成 1 份、刻度写整数时也一样）。
  - `hidden`：写成「?」的刻度字（`reveal` 关着时的答案）。点的名字和弧上的「?」由组件直接写在内容里。
  - `rows`：主线下面再画的线（`names` 的对齐的线，`points` 的放大的线），每条用现有的画法排版，没有总览条；`rows_follow`：和主线共用缩放的窗口（`names`），否则用自己的范围（放大的线）。`row_reserve`、`row_hidden`：这些线留的地方和「?」。
  - `magnify`：放大的那一段，两条虚线连到放大的线的两端。
  - `guides`：一条竖的虚线穿过各条线上的同一个数（`names`）。
  - `no_zoom`：这条线不缩放（没有按钮，也没有总览条）。`names` 有 `lines` 时用：份数由学生改，能不能缩放跟着份数变，卡片就会变大（第 8 条）。
- 线下的一行字（`points` 的顺序、`steps` 和 `skips` 的算式）用现有的 `caption`，不另加 `notes`。`skips` 的「余」由 runtime 按语言写（中文「余」，英文「r」）。
- 课的数轴卡片、旧的配方和解集画出来一个像素都不变：把每张记录的数轴卡和解集卡在改动前后画一次，比较 SVG（2026-12-09：记录里的 395 张，其中 7 张解集，全部一样）。

### 14. 控件的名字

- 产品负责人（2026-12-09）：滑杆分两行，第一行是简短的名字和值，第二行是整宽的滑杆（Learn #300、OLL #169 的做法）；名字大约不超过 6 个汉字或 14 个英文字符，不写「组数或每组几个」这样长的名字。
- 名字是这个东西的名称，不带量词（Coach #254）。点的名字是名称；单位是计量单位（米、℃、元），不是量词（个、颗）。
- 名字中英文各一套，由 runtime 的译者按 locale 给出；沿用现有的「写出答案」/ Show answer。

| 函数 | 控件 | 中文 | English |
| --- | --- | --- | --- |
| steps | start | 起点 | Start |
| steps | end | 终点 | End |
| steps | moves.* | 第 {n} 步 | Step {n} |
| skips | start | 起点 | Start |
| skips | size | 每次跳多少 | Jump size |
| skips | count | 跳几次 | Jumps |
| skips | end | 终点 | End |
| points | values.* | 第 {n} 个数（有名字时写名字） | Number {n} (or its label) |
| names | values.* | 第 {n} 个数（有名字时写名字） | Number {n} (or its label) |
| names | lines.* | 第 {n} 条线：分几份 | Line {n}: parts |
| 四个都有 | reveal | 写出答案 | Show answer |

- `names` 的数是一个滑杆（第 2 条的写法），不是分子分母两个，所以设计文档的「第 n 个数的分子 / 分母」两行不用了。

### 15. 待定：竖的数轴（给产品负责人）

- 设计里 `points` 有一个横的或竖的选项（温度计、楼层、海平面）。在 136 张图里是 3 张（读法里标了 `vertical`）。
- 难处：今天的数轴的排版按宽度让刻度的字变稀，0024 的缩放和拖动按横的位置算。竖的线要另写这几样。
- 选项：
  - (a) v1 不画竖的：这 3 张用横的线画，算「部分」（`points` 一族 25 张完全 → 22 张）。以后加一个 `orientation` 参数（用 `since`），已经存下的课不变。
  - (b) v1 画竖的：竖的线没有 0024 的缩放（这 3 张的线都短），刻度的字放在线的右边；要多写画法和浏览器检查。
- 建议 (a)：3 张图的收益小，而竖的画法要碰数轴的排版、缩放和拖动；本决定的其他部分不受影响。

### 16. 相邻的组件

- `number_line_solution@1`：不等式的解集。不变。
- `ratio_table@1`：两个成比例的量，包括双数轴和一个量的 0% 到 100%。`names` 画一个刻度；一条 0 到 1 的线上面写分数、下面写百分数，是一个刻度两行名字，归 `names`。
- `dot_plot@1`：数据，有重复的值和个数，一组数据的极差和中位数。`points` 画题目给的几个数，每个一次。
- `fraction_strips@1`、`fraction_parts@1`：分数是一个整体的一部分，画成面积或条（设计决定 5）。`names` 把分数画成数轴上的一个位置：大于 1、和小数或百分数在一起、在对齐的几条线上。
- `hundred_grid@1`：百分之几是面积。`names` 把 0.25 = 1/4 画成一个位置。
- `equal_groups@1`：一组一组的圆片。`skips` 把同一个乘法画成跳。
- 凑十卡片：凑十。`steps` 是一条跳的路（第 1 条）。

### 17. 版本

- 数学插件 0.22.0：`plugin:math/number-line-steps@1`、`plugin:math/number-line-skips@1`、`plugin:math/number-line-points@1`、`plugin:math/number-line-names@1`。
- core：第 3 条的 `in`。`number_line` 卡片：第 13 条的组件字段。现有组件、课的数轴卡片、旧的配方的签名、画法和行为不变。

## 不做

- 时间轴（小时和分钟、上午和下午、一天 24 小时，设计决定 4）；不是数轴的 7 张图（设计决定 4）。
- 四舍五入的组件（设计决定 3，旧的卡片不变）。
- 竖的数轴（第 15 条，待定）。
- 在线上点按或拖点（v1 只有滑杆和勾选框）。
- 旧的 `number_line`、`number_line_compare` 配方的代码的删除（发布之后另作决定）。

## 检查（都是免费的）

- **真值表**：每个组件一张（规范 D2），覆盖第 4 到 7 条的每个画法、每个 `unknown` 和第 10 条的每一行：落点、终点、跳的次数和余数、顺序、差、到 0 的距离、等值的分数、最简分数、小数、百分数，都用准确的分数算。
- **拒绝**：第 10 条的每个拒绝；`in` 的每个分支多写或少写一个字段都被拒绝。
- **core**：现有 16 个组件的签名、说明和 schema 逐字节不变。
- **卡片大小**（第 8 条）：每张卡把每个可调的参数拖到两端，卡片的宽高不变；课的 `sets` 加大时记一条记录，不缩小。
- **事实**：每个 `text` 和卡片上写的一样；只读 `lesson_args`；`reveal` 关着时也有。
- **控件的名字**：真值表（每个名字 × 两种语言）；第 14 条的每个名字。
- **不变的画法**：每张记录的数轴卡、旧的配方的卡和解集卡在改动前后画出的 SVG 一样。
- **浏览器检查**：1366 和 1920 宽，中英文，控件面板：最多的跳和点、放大的线、三条对齐的线、每个新画法上的 0024 缩放、滑杆到两端时卡片大小不变。
