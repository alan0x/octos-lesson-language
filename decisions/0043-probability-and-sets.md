# 0043：机会、所有结果、韦恩图和双向表作为组件

状态：Proposed（草稿；负责人 2026-12-11 批准第 2B-7 阶段设计的七项建议，都选 a；2026-12-13 让开始第二波 2B-7b，只做免费的建造和检查，PR 都不合并，不部署；付费的探针和 Jev 检查之前先报告截图和待定的设计问题）。负责人 2026-12-13 的要求：
1. 照批准的 2B-7 设计建造这四个组件（`chance`、`sample_space`、`venn`、`two_way`）；
2. 延续 BYOK 的原则：老师（模型）写的创建参数和 `sets` 要少、要一看就懂；所有的计算、`trials` 的固定序列、格子图和树状图、韦恩图的区域、双向表的合计都由程序做；只给学生探索用的控件标成 `teacher: false`，不进模型的请求；
3. 任何三张卡一起的请求都不超过 14,000 B（2B-7a 已经到 13,744 B）。

## 背景

第 2B-7 阶段设计（handoff `phase2b7/DESIGN.md`）把概率和集合的 44 张图分成四个函数，第二波建造。2B-7a 的三个教训在这一波先从设计上去掉：
- 合 schema 但内容是空的调用（S10、B10、BA05）；
- 意思里可以照抄的例子（「1 3/4」）；
- 控件出现、消失时卡片变大小（改成灰掉）。

## 决定

### 0. 对设计稿的更正（审阅前请先看）

设计稿的输入表照写时，schema 最大的三张卡是 14,784 B，6 组超过 14,000 B（handoff `2b7b-checks/schema-bytes-v1.txt`）。超出的原因是 `required_when`：Coach 对每个 `question` 的值给一个分支，每个分支重复一遍结果的行（`chance` 一张卡约 2,000 B）。Coach 合并相同分支会改动 unit_bars、clock、ruler、algebra_tiles 四个已有组件的 schema，所以不做。改法（第 5 条）：
1. 引用都不用文字对：事件取哪些结果、给定的整体、物品在哪个集合、问的是哪个物品，都写成那一行上的 true/false；
2. 数都是整数字段 `number`，程序不从名字里读数；
3. `chance` 的 `compare` 把第二个装置的结果写在同一个列表里，那几行 `device` 写 2。

冻结的签名（v6）三张卡一起最大 13,086 B（balance、unit_bars、chance）；Coach 也读一行里字段上的 `model`（第 8 条）以后，`outcomes.rN.taken` 不进 sets 的地址，chance 一张卡从 6,464 B 降到 5,459 B，带新卡的三张卡最大 13,031 B（balance、unit_bars、sample_space）。没有新卡时最大还是 13,744 B，没有一组超过（`2b7b-checks/schema-bytes-v6.txt`、`schema-bytes-trimmed.txt`，每组取 36 种请求里最大的）。每一版的字节数见 `2b7b-checks/FREE-TABLE.md`。

### 1. `math/chance@1`：机会

模型写：`question`（probability、compare、draw、trials）、`device`（spinner、bag、die、coin）、`outcomes`（每种结果一行：`label`、`colour`、`number`、`count`、`event`、`device`、`drawn`）、`second_device`、`condition`（marked，或按数的规则 even、odd、prime、at_least、at_most、more_than、less_than、equal、multiple_of）、`number`、`reveal`、`title`。

程序算出：事件的概率（最简分数、小数、百分数）和可能性的说法（不可能、不太可能、一半一半、很可能、一定）；`compare` 时两个装置各自的概率和哪个更容易；`draw` 时拿出以后的袋子和概率；`trials` 时固定的 200 次结果（只由装置的行决定，种子取自卡片的事实），前 n 次里事件的比例和它的概率对比。

### 2. `math/sample_space@1`：所有结果

模型写：`question`（count、probability、given）、`first`、`second`、`third`（每步的每种结果一行：`label`、`number`、`count`、`event`、`given`）、`replace`、`join`（and、or）、`not`、`combine`（none、sum、product、difference）、`condition`、`number`、`view`（grid、tree）、`reveal`、`title`。

程序算出：每一种结果，格子图（两步）或树状图，个数，每条路的概率（沿路相乘，跨路相加），事件的结果标出来，概率和条件概率。

### 3. `math/venn@1`：韦恩图

模型写：`question`（sort、place、rule）、`sets`（一到三个：`label`、`rule`、`number`）、`items`（最多 20 个：`label`、`number`、`shape`、`in_first`、`in_second`、`in_third`、`asked`）、`view`（loops、carroll）、`reveal`、`title`。

规则：stated（物品自己说在哪个集合）；factor_of、multiple_of、prime、even、odd、square（按物品的 `number`）；four_sides、right_angle、parallel_sides、equal_sides、symmetry、regular（按物品的 `shape`，13 种图形的性质表在程序里）。一个集合的规则对所有的数或表里所有的图形都在另一个里面时画成套在里面（4 的倍数在偶数里面），不看给出的物品。

### 4. `math/two_way@1`：双向表

模型写：`question`（missing、probability、given）、`rows`（2 到 3 行：`label`、`first`、`second`、`third`、`total`、`event`、`given`）、`columns`（2 到 3 个：`label`、`total`、`event`、`given`）、`total`、`join`、`not`、`view`（table、venn）、`reveal`、`title`。

程序算出：用给出的个数和合计补全表格（行和、列和、总数，反复推到不再变）；补不出的格子写「?」，事实是「个数不够」；概率和条件概率；`view` 是 venn 且是 2 × 2 时画成两个圈的个数。

### 5. 引用和数怎么写

- 事件取的结果：那一行的 `event` 是 true；`chance` 也可以用 `condition` 和 `number` 按数来定，这时不看 `event`（看了也记下）。
- 给定的整体：那一行的 `given` 是 true（`sample_space` 每步、`two_way` 的行和列）。
- 物品在哪个集合（stated）：`in_first`、`in_second`、`in_third`，按集合的位置。
- 问的物品：`asked` 是 true。
- 数：整数字段 `number`（结果的点数、物品的数、规则里的数）。没有 `number` 的行不算进按数的规则，事实里列出这些行。

### 6. 程序画不了的值不拒绝

一个卡片用不上的值照 `FREE-TABLE.md` 的表画出来，并记下（settle 的记录，学生要知道的也写成事实）。只有必写的内容是空的才拒绝（必写的列表少于 `min_rows` 行），和已有的卡一样（BA05 这一类，负责人 2026-12-12 的规则 (a)，2026-12-13 定为 (B)）。这一类在本波只有一处：`compare` 没有第二个装置的行（见第 17 条）。

### 7. 卡片的大小不随学生的操作变（0037 第 5 条的规则）

卡片的框只由课写的值定（装置、结果的行数、步数和每步的行数、集合和物品数、行列数）。学生的控件（`trials`、`taken`、`steps`、`whole`、`placed`、`labels`、`reveal`）不改宽高。现在用不了的控件画成灰的（`limits.disabled`，0042 第 17 条第 34 点），不隐藏，不新加。

### 8. 控件：课可以设的和学生自己的（负责人的 `teacher: false`）

负责人说的 `teacher: false` 用已有的两个字段表示，不加新字段：`program: true`（模型的调用不写它）加 `model: "none"`（课的 `sets` 不能设它，也不是练习的目标）。Coach 读到 `model: "none"` 的参数时，不放进任何请求的 schema、参数说明和「课的 sets 能改什么」那一行。本波第一次在一行里的字段上用 `model`（`chance` 的 `outcomes.rN.taken`），Coach 改成也读字段上的 `model`；已有的组件都没有字段上的 `model`，请求不变。

| 卡片 | 控件 | 课可以设吗 | 签名 |
| --- | --- | --- | --- |
| chance | `trials`（次数，0–200） | 不能 | program，model none |
| chance | `outcomes.rN.taken`（摸出，点一下或拉滑杆） | 不能 | program，model none |
| sample_space | `steps`（步骤）、`whole`（整体） | 不能 | program，model none |
| venn | `placed`（放入）、`labels`（标签） | 不能 | program，model none |
| two_way | `whole`（整体） | 不能 | program，model none |
| 四张都有 | `reveal`（写出答案） | 能 | adjustable，和已有的卡一样 |

### 9. 画法

四张卡都画成 `counters` 卡片，宽 560，和其他的卡一样。图里不带语言，文字是程序给的中文原文，界面翻译成英文。

### 10. 给 Jev 的说明

四行都加在已有的每一行后面，前面的都不动（Jev 的问题 11,852 个字符，sha256 e042558a…48c9c8）。每行不超过 200 个字符，没有数字：
- `chance`：A spinner, bag of counters, die or coin: an event's probability as a fraction, two devices compared, a draw without replacement, or repeated trials.
- `sample_space`：Outcomes of two or three stages as a grid or a tree: every outcome listed and counted, an event's outcomes marked, its probability, conditional.
- `venn`：A Venn or Carroll diagram sorting items into one to three sets, overlapping or nested: numbers by factors, multiples or primes, shapes by properties.
- `two_way`：A two-way table, or a two-circle Venn, of counts: missing counts filled in; the probability of and, or, not, or of one row or column as the whole.

要在 Jev 检查里看的两对：`venn` / `two_way`（两个圈）、`chance` / `sample_space`（两个骰子）。

### 11. 组件算出的数作为事实

每张卡的 `facts` 写出答案和算出的数（名字、值、文字、意思），和天平一样：以后用来对照课在黑板上写的。

### 12. 角上的标签

CHANCE、OUTCOMES、VENN（Carroll 画法时是 CARROLL）、TWO-WAY TABLE。

### 13. 固定的文字

文字长度和 Coach #258 一样，放进 schema 的 `maxLength`：结果、物品、类别的名字 24，集合的名字 40，标题 120。空的可选文字当作没写（0042 第 18 条）。

### 14. 控件的名字

次数 / Trials，摸出 / Draw，步骤 / Steps，整体 / Whole，放入 / Items，标签 / Labels，写出答案 / Show answer。

### 15. 相邻的组件

- `number_line_points`：0 到 1 线上的概率点还在那里；概率来自的装置是 `chance`。
- `bar_chart` 和数据图：记下的频数是数据图；卡片上做出来的一串试验是 `chance`；两个分类的个数表是 `two_way`。
- `process_diagram`：不带概率的流程图；带概率的结果树是 `sample_space`。
- `fraction_parts`：转盘的扇形读成分数是 `chance`。

### 16. 版本

数学插件 0.26.0：四个组件 `math/chance@1`、`math/sample_space@1`、`math/venn@1`、`math/two_way@1`；它们的课要 player 0.26.0。

### 17. 待负责人定的设计问题（先照建造的做）

1. `compare` 没有第二个装置的行：现在拒绝（必写内容为空这一类）。另外的办法：(b) `required_when` 让 schema 必写，约多 2,000 B，三张卡一起超过 14,000 B；(c) 不做 `compare`，两个装置用两张 `chance` 卡。
2. 学生的控件课都不能设（第 8 条）。另外的办法：(b) 让课能拉 `trials`、`steps`、`placed` 来演示（「孩子先看演示，再自己动」），schema 不变，只多「课的 sets 能改什么」一行里的字。
3. 设计稿里拿掉的输入（每一项单独量过，都放得下 14,000 B，最多多 168 B；拿掉是为了输入少，不是为了字节数；见 `FREE-TABLE.md`）：`venn` 的数的种类（整数、有理数、无理数）和 HCF、LCM 的质因数集合（现在用 stated 画）；`sample_space` 用 and、or、not 连起来的第二个事件，和用装置写的步（现在每步写行，骰子写六行）；`chance` 的 `seed`（现在只从卡片的事实取）；按图形种类的集合（正方形在长方形里面）。

## 不做

- 拖动物品分类、手放筹码（统一的拖动以后做）。
- 抽样模拟器（以后自己一张卡）。
- 函数表和函数机。

## 检查（都是免费的）

见 handoff `phase2b7/2b7b-checks/`：单元测试、回放、schema 的字节数、请求里没有学生的控件、同样的画法和控件、卡片大小在 1366 和 1920 下不变、`trials` 固定、Jev 的行、两种语言的浏览器截图。
