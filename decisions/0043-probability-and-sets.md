# 0043：机会、所有结果、韦恩图和双向表作为组件

状态：Proposed（草稿；负责人 2026-12-11 批准第 2B-7 阶段设计的七项建议，都选 a；2026-12-13 让开始第二波 2B-7b，只做免费的建造和检查，PR 都不合并，不部署；付费的探针和 Jev 检查之前先报告截图和待定的设计问题；负责人 2026-12-13 看了截图和报告，定下第 17 条的九项，让改完、三个 PR 的 CI 都绿以后跑 schema 探针和 Jev 检查，两个结果一起报告，之后才合并或跑确认和速度检查）。负责人 2026-12-13 的要求：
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

照建造的（venn 的建造者，2026-12-13）：
- 两个规则装的物品一样（偶数和 2 的倍数）时，后一个画在前一个里面，有记录和事实。「对所有的数」在物品能写的所有数（−100,000 到 100,000）上查。
- 因数从 1 起；倍数包括 0 和负数；偶数、奇数包括负数；平方数包括 0。图形表：正五边形、正六边形是正的；梯形是一般的（两腰不等，没有对称轴，没有直角）；圆有 0 条边。图形性质之间的套：regular 在 equal_sides 里，regular 在 symmetry 里，equal_sides 在 symmetry 里。
- 三个集合套着时画的区域少于 8 个（没有数能在的区域不画）；卡罗尔表里不可能的格子画出来，涂灰。
- 一个区域里的物品放不下时（负责人 2026-12-13 定，第 17 条第 8 项 (a)）：先用 15，再用 14（有空格的词可以分两行）；14 还放不下，这个区域只画一个写着个数的牌子（「20 个」/「20 items」），这些物品写在图下面，前面写是哪个区域（「在偶数、3 的倍数和 5 的倍数里：」）。写这些字的地方只由课写的集合和物品定，`placed`、`labels`、`reveal` 不改卡片大小；只写已经放进去的物品。记录和 `crowded` 事实写「20 个，写在图下面」。
- 三个圈时等待的一行放在图的右边（每个位置都放得下 15 的字时），三个圈的图高 371；两个圈的圆心距 120（原来 140）。
- sort 不写答案时 `placed` 变灰（放进去就露出答案）；rule 写着答案时 `labels` 变灰（标签已经画出来了）。
- 程序记录、表里原来没列的：不用 `number` 的规则上写了 `number`；不是 place 的问题上写了 `asked`；课设的 `placed` 超过物品数（画成全部）。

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

卡片的框只由课写的值定（装置、结果的行数、步数和每步的行数、集合和物品数、行列数）。学生的控件（`trials`、`take`、`steps`、`whole`、`placed`、`labels`、`reveal`）不改宽高。现在用不了的控件画成灰的（`limits.disabled`，0042 第 17 条第 34 点），不隐藏，不新加。

### 8. 控件：课可以设的和学生自己的（负责人的 `teacher: false`）

负责人说的 `teacher: false` 用已有的两个字段表示，不加新字段：`program: true`（模型的调用不写它）加 `model: "none"`（课的 `sets` 不能设它，也不是练习的目标）。Coach 读到 `model: "none"` 的参数时，不放进任何请求的 schema、参数说明和「课的 sets 能改什么」那一行。

负责人 2026-12-13 定（第 17 条第 2 项）：`trials`、`steps`、`placed` 课可以设，用来演示（「孩子先看演示，再自己动」），但不是练习的目标。`model` 加一个值 `sets`：课的 sets 可以设，练习的目标不能用。Coach 把它们放进 sets 的地址（schema 里每个多一个地址名）和「课的 sets 能改什么」那一行，练习的目标指向它们时拿掉并记下。摸出（`take`）仍然只是学生的。

| 卡片 | 控件 | 课可以设吗 | 签名 |
| --- | --- | --- | --- |
| chance | `trials`（次数，0–200） | 能（只是 sets，不是练习目标） | program，model sets |
| chance | `take`（摸出：不摸，或一种颜色；点一下袋里的筹码也一样） | 不能 | program，model none |
| sample_space | `steps`（步骤） | 能（只是 sets） | program，model sets |
| sample_space | `whole`（整体） | 不能 | program，model none |
| venn | `placed`（放入） | 能（只是 sets） | program，model sets |
| venn | `labels`（标签） | 不能 | program，model none |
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

### 17. 负责人定下的设计问题（2026-12-13）

免费检查后报告的九项，负责人 2026-12-13 都定了（下面是怎么定的、怎么做的；原来的说明和量到的数见 handoff `2b7b-checks/`）：
1. `compare` 没有第二个装置的行：照现在拒绝，不让 schema 变大，也不拿掉 `compare`。
2. 学生的控件：`trials`、`steps`、`placed` 课可以设（只是 sets，第 8 条，`model: "sets"`）；摸出仍然只是学生的。schema 不是 0 B：带新卡的三张卡最大 13,031 → 13,039 B，单独一张多约 520 B（sets 多一个 `number` 分支），说明多 71–82 B；没有一组超过 14,000 B。课设的值超过卡片有的（trials 超过 200、steps 超过结果数、placed 超过物品数）画成全部并记下，不拒绝（第 6 条）；签名的上限是 1,000,000，学生的滑杆仍是卡片自己的范围；小于 0 照样拒绝。
3. 设计稿里拿掉的输入（venn 的数的种类和质因数集合、sample_space 用 and/or/not 连的第二个事件和用装置写的步、chance 的 `seed`、按图形种类的集合）：不加，输入保持少。
4. 「摸出」的行一栏：选 (c)。摸出是主控件里的一个选择（`take`：不摸，或袋里还有的一种颜色，在题目的 `drawn` 之外再摸出一个），点一下袋里的筹码就是选它的颜色，选「不摸」放回去。没有行一栏，控件都看得见，打开什么卡片都不变大小。选项上写课写的颜色名字（选择控件的 `texts`，运行时照写，不翻译；别的组件不用）。原来每种颜色的 `outcomes.rN.taken` 拿掉了：学生在题目的 `drawn` 之外只多摸一个。这是建造时对「选颜色，一次摸一个」的理解（负责人没有说要摸几个）；要让学生接着摸几个，可以改成按固定顺序摸的滑杆（不选颜色）或每种颜色一个主滑杆（控件多），待负责人看。
5. 高的卡：选 (a)，不加滚动。trials 的 200 次结果排成四块，每块 10 × 5，图高 588 → 367（骰子 620 → 367）；compare 510 → 388；三个圈的韦恩图 540 → 371。这几张卡写的字都不小于 14（原来最小 11 到 13）。课写的字很长时有的字仍会小于 14（compare 里的英文概率一行 13.7，小扇形里的长名字）。
6. 结果不一样可能时：不写「几个里几个」，只写 P（「事件的概率 P = 3/10」/「Event: P = 3/10」；已知整体时「已知时事件的概率 P = …」/「Given: P(event) = …」）。
7. 建造者提的：two_way 写出的比例跟着学生选的整体变（没设时是题目的整体，所以卡片一开始写的就是题目的答案；事实仍是题目的答案）；sample_space 只写选的那个概率，不加不带条件的 P；venn 的小问题和核心的练习目标（可以指向变灰的控件）先不改。
8. 韦恩图一个区域放不下：选 (a)，见第 3 条。VN-CROWDED 的图高 441（列出 20 个数要两行，加区域的名字一行），没到 400，字都是 14 以上。
9. Learn 的 `learning-stack-bom.json`：选 (a)，Learn 的 PR 里把 BOM 的 OLL 版本改成钉的版本，Coach 那一项不动。

### 18. 付费检查之后负责人定下的（2026-12-14）

schema 探测 14/18，Jev 检查规则 1–4 通过、5 和 6 没过（handoff `schema-probe-2b7b/RESULTS.md`、`cross/jev-components/probability-sets-2026-12-13/RESULTS.md`）。负责人定下：

1. 卡片高度（CH-DRAW、VN-CROWDED）和「摸出」一个主控件照现在的样子。
2. Jev：VT 和 CS 里第一个是对的卡片时，另一张卡片也在里面可以接受；JC-092 里 `chance` 排在 `share`、`fraction_parts` 后面可以接受。JC-090（质数）不算合适：100 以内的 25 个质数放不进 20 个物品的韦恩图。只改 `venn` 给 Jev 的说明：去掉 primes，写「up to twenty given items」（用词，不用数字或括号，第 10 条）。`prime` 规则本身不变。
3. C3：每个结果都写 `event`（真或假），schema 要求（第 19 条）。
4. C4：`trials` 的意思写出「the run has 200 results」；超过 200 照样画成全部并记下。Coach 里「计划了却没写的板书要重写」这条不改（Coach 全体的行为，不在这一阶段）。
5. K1：`sample_space` 的 `question` 写出「创建时定下，所以写题目最后问的那个」。
6. T4：`two_way` 的 schema 先不改；先免费比较按标签写格子的做法，报告了再写代码。

### 19. 每个结果都写 `event`

C3 里模型把红色写成摸出 2 个，却没有标红色是事件，卡片画出概率 0。原因：`event` 是每个结果上的标记，默认是假，模型不用写。现在每个结果都要写 `event`（`required: true`），schema 要求：

- 不可能事件是全部写假，照样画出概率 0（记下「the event takes no outcome」）。
- `compare`：两个装置的结果都写，各自算各自的。
- 数的规则（`condition` 是 even、at_least 等）：规则决定事件；和规则不一样的标记记下并点名（事实 `marks_unused`），不拒绝。和规则一样的不记。
- 少写 `event` 的结果按名字拒绝（`Each row of 'outcomes' has 'event'`），和别的必写的字段一样；schema 不让模型这样写。
- 这不只是 probability 和 draw：四种问题都有事件，而 OLL 的行里字段不能按顶层的 `question` 决定要不要写（`required_when` 只在顶层）。所以四种问题都要写，这是建造时的理解；字节数在 handoff 的表里。
- 负责人说的「检查行的引用」是按 `event: ["r1"]` 这种写法说的；这里用的是每行一个真假，不引用别的行，所以没有引用会落空。

### 20. `join` 只在它决定事件时必写；事件用文字写在卡片上（负责人 2026-12-14）

速度检查里 SS03（两次里至少一次）和 TW04（钢琴或小提琴）答错：模型没写 `join`，卡片按默认的 and 算。负责人定下（跟进 (c)）：

- `join` 不再有默认值。只在它决定事件的时候必写：
  - `sample_space`：问题是 probability 或 given，`combine` 是 none，而且有两次或更多次的结果标了 `event`（不放回时按行的位置读后面几次的标记）；
  - `two_way`：问题是 probability 或 given，而且行和列都有标了 `event` 的类别。
  - `given` 的标记不算（已知的几次总是同时成立，已知的行和列是合起来的）；count 和 missing 不问事件，从来不要求 `join`。
- 少写时按名字拒绝：组件新加的 `required(args)`（`core` 的 `ComponentDefinition` 里可选，只有这两个组件有）列出这些参数现在必写，`checkComponentArgs` 像必写的参数一样拒绝（`'join' is required here: …`），所以 Coach 能只问这一个参数。别的组件没有这个函数，什么都不变。写在 choices 以外的值照旧按 choices 拒绝。规则只读创建时定下的值，学习者的控件改不了它。
- schema 不分支：OLL 的签名里 `join` 还是可选的一个 choice。第二次付费检查之前（负责人 2026-12-14 第二轮）：意思回到 0.46.0 的短写法（只说 and 和 or），Coach 给模型的 schema 在这两张卡上把 `join` 列为必写（只是 Coach 的 schema 和说明，OLL 照旧只在它决定事件时拒绝）。`join` 不决定事件时写了什么都一样：画法、事实、事件文字和记录都不变（`combine` 不是 none 时不再记 `join_unused`），只有一个例外：count 卡上两次或更多次标了 `event` 时，格子里高亮的结果按 `join` 算（0.46.0 按默认的 and 算），数和事实不变。
- 卡片上写出事件：probability 和 given 的卡片在答案上面多一行（两行高，42），写「事件：第1次是H 或 第2次是H」「事件：不是（(第1次是1 或 2) 且 第2次是6）」「事件：前两次的和 ≥ 10」「事件：Boys 或 Cats」。连接词（或、且、不是）是运行时翻译的源文字，标签是课自己的。不放回时用袋里的标签。写成两行时只在连接词前换行（先在括号外，事件自己的连接词先），所以标签不会被断开（没有连接词的文字，比如按和的规则，在空格处换行）。放不下时：先把标签最多的组写成「标出的 n 种之一」，再把最长的标签截短加 …（格子和表里写全）。这一行的高度不随文字变，卡片的大小只由课定下的值决定（问题是 count 或 missing 时没有这一行）。
- 事实里加 `event_in_words`（英文）：`sample_space` 自己写（不靠超过 36 个结果就不写的 `event_outcomes`），`two_way` 用原来的 `eventText`。
- 已经存下来的课（负责人 2026-12-14 决定）：新的调用照旧必写 `join`（课的检查、Coach 编译、把课变成事件，都按名字拒绝）；只有重放已经记下的事件时，没写 `join` 的旧调用读作 `and`（画出来时用的就是它），写了的照原样（`or` 还是 `or`）。做法：`required(args)` 的每一项可以带 `recorded`（记下的调用读成的值），`callComponent` 只在 `applyCanonicalAction` 里用 `{ recorded: true }`。

- 新卡必须标出事件（负责人 2026-12-14 第二轮）：问题是 probability 或 given 的新卡，没有标事件就拒绝——`two_way` 至少一行或一列标 `event: true`；`sample_space` 至少一次的一个结果标 `event: true`（按卡片读标记的方法，不放回时按行的位置），或者 `combine` 不是 none。`event` 是隐藏参数，后面的 set 加不上，所以拒绝里写明：建卡时就标好，想晚些给答案就写 `reveal: false`（答案写成 ?）。做法：`ComponentDefinition` 多一个可选的 `validNew(args)`，只在新的调用里查（`callComponent` 没有 `recorded` 时）；重放记下的事件不查，没有标事件的旧卡照旧画出来（事件为空或整张表，有记录）。别的组件没有这个函数，什么都不变。
- 新的 probability 或 given 表要给出算得出答案的数（负责人 2026-12-14 合并前的裁定，第二轮付费检查里 TW04 r1：只有两个事件标记和总数 45）：`two_way` 的新调用，答案算不出来（`twoWayAnswer` 是 `unknown`）就拒绝，拒绝里列出算不出的格子，并写明数要在建表时写进行和列，后面的 set 加不上（数是隐藏参数）。同在 `validNew` 里，重放记下的事件不查（照旧画出来，答案是 ?）；`missing` 题不查（它问的就是没给的数）。`sample_space` 的答案总算得出来，不变。
- 第二轮不做的（负责人 2026-12-14）：不加 `at_least_one` 题型（SS03 用上面两条修）；Learn 重新载入 authoring 课时照旧严格，不把重放时的读法扩到那里。

## 不做

- 拖动物品分类、手放筹码（统一的拖动以后做）。
- 抽样模拟器（以后自己一张卡）。
- 函数表和函数机。

## 检查（都是免费的）

见 handoff `phase2b7/2b7b-checks/`：单元测试、回放、schema 的字节数、请求里没有学生的控件、同样的画法和控件、卡片大小在 1366 和 1920 下不变、`trials` 固定、Jev 的行、两种语言的浏览器截图。
