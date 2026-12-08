# 0035：计数和分组作为组件——十格框、部分与整体、相等的组、平均分

状态：Accepted（产品负责人 2026-12-08 批准设计的六项建议和四个默认范围）
日期：2026-12-08
依据：第 2B-2 阶段设计「Phase 2B-2 design: Counters and groups」；0032（组件调用）；0034（数据图一族、组件算出的数作为事实）；规范问题 6
取代：0022（计数圆片与十格框，提议，PR #79 已关闭）
范围：数学插件 0.19.0（傅里叶的画图占 0.18.0）；core 的签名加一个可选字段；播放器版本只在建造需要时升

## 背景

- 主题覆盖计数（2026-12-03）里最大的缺口：「计数和分组」177 张关键图，95 个主题，几乎都在 4 到 9 岁。
- 0022 提议一张 `counters` 卡片，五个视图共用两个整数。它停在提议；它的视图（加、拿走、平均分、每几个一组、配对）都由本决定的四个组件画。
- 规范问题 6：输入的事实不一样就是不同的函数；事实和教学对象都一样、只有画法不同的，是一个选项。
- 产品负责人的规则（2026-12-02）：组件从不靠模型的输出做逻辑。题目问的数（缺的部分、每份几个、几组、余几个）由程序算，模型只写题目给的事实，并说明哪个数是未知的（设计决定 1，选 b）。

## 决定

### 1. 四个组件

每个签名照数据图的样子：模型写事实；标签隐藏；课会改的可调；Learn 按签名建控件（整数是滑杆，是/否是勾选框，选项隐藏），不为某个组件写代码。在 `allowed` 之内什么都不拒绝：数多了图变小。

**`math/ten_frame@1`**

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| first | 整数 | 是 | 7 | 0 到 20 | 可调 |
| second | 整数 | 否 | 0 | 0 到 20 | 可调 |
| crossed | 整数 | 否 | 0 | 0 到 40 | 可调 |
| frame_size | 选项 5、10 | 否 | 10 | | 隐藏 |
| show_count | 是/否 | 否 | 否 | | 可调 |
| label | 文字 | 否 | 无 | 短文字 | 隐藏 |

- 放法固定：从左到右先放满上排，再放下排。`second` 的颜色接着 `first` 放，所以凑十自己画出来。`crossed` 划掉最后放进去的那几个。
- 框的个数跟着总数：1 到 4 个十格框，或 1 到 8 个五格框。版面按课的数留出框，学生改数时卡片大小不变（框按课出现过的最大总数留）。
- `show_count` 在框下写出：两种颜色各几个、总数、划掉后剩几个。

**`math/part_whole@1`**

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| given | 选项 parts、whole_and_part | 是 | parts | | 隐藏 |
| parts | 行：value | given 是 parts 时必填 | 6、4 | 2 到 3 行；整数 0 到 10,000 | 每个 value 可调 |
| whole | 整数 | given 是 whole_and_part 时必填 | | 0 到 10,000 | 可调 |
| part | 整数 | given 是 whole_and_part 时必填 | | 0 到 10,000 | 可调 |
| reveal | 是/否 | 否 | 否 | | 可调 |
| show_facts | 是/否 | 否 | 否 | | 可调 |
| label | 文字 | 否 | 无 | 短文字 | 隐藏 |

- 画法：整体在上面的圆里，部分在下面，用线连着（「樱桃」）。`given` 是 parts 时程序加出整体；是 whole_and_part 时程序算出另一部分。算出的那个数在 `reveal` 打开前写成「?」。
- `show_facts`：两部分时程序写出四个相关的算式（6 + 4 = 10，4 + 6 = 10，10 − 6 = 4，10 − 4 = 6）；三部分时只写一个加法算式。未知的数在 `reveal` 前写成「?」。
- 三部分里缺一部分的题不在范围内（whole_and_part 只有两部分）。

**`math/equal_groups@1`**

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| groups | 整数 | 是 | 3 | 0 到 10 | 可调 |
| size | 整数 | 是 | 4 | 0 到 12 | 可调 |
| layout | 选项 rings、array | 否 | rings | | 隐藏 |
| turned | 是/否 | 否 | 否 | | 可调 |
| shown | 整数 | 否 | 全部 | 0 到 groups | 可调 |
| show_total | 是/否 | 否 | 否 | | 可调 |
| label | 文字 | 否 | 无 | 短文字 | 隐藏 |

- `turned`：同样的圆片排成 size 组、每组 groups 个：阵列转 90°，圈重新分组。总数不变。
- `shown`：画出前几组（跳着数）。`show_total` 在每组下写累计的数（4、8、12），最后写乘法算式（3 × 4 = 12）。
- 0 组或每组 0 个画出空的图并写出个数（× 0、× 1 的图要用）。

**`math/share@1`**

| 参数 | 类型 | 必填 | 默认 | 允许的值 | 学生 |
| --- | --- | --- | --- | --- | --- |
| total | 整数 | 是 | 12 | 0 到 144 | 可调 |
| by | 选项 groups、group_size | 是 | groups | | 隐藏 |
| count | 整数 | 是 | 3 | 1 到 12 | 可调 |
| dealt | 整数 | 否 | 全部 | 0 到 total | 可调 |
| marked | 整数 | 否 | 0 | 0 到组数 | 可调 |
| reveal | 是/否 | 否 | 否 | | 可调 |
| label | 文字 | 否 | 无 | 短文字 | 隐藏 |

- `by` 是 groups 时 `count` 是组数，程序算每组几个；是 group_size 时 `count` 是每组几个，程序算几组。两种都从一个总数和一个数开始，所以是一个函数里的一个选项（问题 6）；分组和平均分的事实不同于乘法（组数和每组几个），所以 `share` 和 `equal_groups` 是两个函数。
- `dealt`：已经放出去的圆片。groups：一个一个轮流放进每组；group_size：一次拿满一组。还没放的留在上面的一堆里。
- 不够一组的圆片放在旁边，标为「余下」（奇数和偶数、有余数的除法）。
- `marked`：涂上颜色的组数，用来画一组物体的几分之几（设计决定 3，选 a）。分数的形状留给 2B-4。
- `reveal` 写出结果（12 ÷ 3 = 4；13 ÷ 4 = 3 余 1）。
- 组多的时候（小的组、大的总数）圈变小；超过 20 组时排成几行，从不拒绝。

### 2. 签名里的「按选项决定必填」

```ts
interface ComponentParameter {
  // …
  /** Required only when the named choice parameter has this value (the model must write it then). */
  required_when?: { parameter: string; equals: string };
}
```

- 只给 `part_whole` 用：`parts` 在 `given = parts` 时必填，`whole` 和 `part` 在 `given = whole_and_part` 时必填。`required` 对这三个是 false。
- core 的检查：按 `given` 检查该写的有没有写；另一组写了的，调用被拒绝（不是悄悄忽略），和缺了一样。
- Coach 从这个字段推出提供方的 schema（每个 `given` 一支 `anyOf`）和给模型的说明；Coach 和 Learn 都不为 `part_whole` 写自己的代码。现有六个组件不用这个字段，它们的签名、说明和 schema 一个字节都不变（有测试）。
- **已验证（2026-12-08，产品负责人同意的两次调用）：** 提供方（Gemini API 的 `responseJsonSchema`，gemini-3.6-flash）接受嵌套在段落回复里的 `anyOf`（每个 `given` 一支），两次都选对了分支、没有写另一支的字段（「10 个苹果，6 个红的」→ whole_and_part，10 和 6；「47 分成几个十和几个一」→ parts，40 和 7）。所以 `part_whole` 是一个函数（设计决定 1 的 b1）。

### 3. 组件算出的数作为事实（0034 第 4 条的同一条路）

| 组件 | `facts` |
| --- | --- |
| ten_frame | `total`、`left`（总数减划掉的）、`to_ten`（补到下一个十还差几个） |
| part_whole | `whole` 或 `missing_part`（算出的那个）、`facts`（相关算式的文字） |
| equal_groups | `total`、`drawn_groups` |
| share | `per_group` 或 `groups`（算出的那个）、`left_over`、`marked_fraction`（marked/组数，`marked` 大于 0 时） |

- 事实给的是课留下的卡片（`lesson_args`），和 `reveal` 开没开无关：`reveal` 只管板上写不写，后面的一段讲解要知道答案。
- `text` 用卡片自己写数的格式。

### 4. 学生的范围（`limits`）

- ten_frame：`first`、`second` 0 到 20；`crossed` 0 到当前总数。
- part_whole：滑杆从 0 到课的数里最大的那个的两倍（取整到整齐的数，至少 10，最多 10000，也就是这些数允许的最大值；课里的 10000 仍然能到）；步长是能整除课的所有数的最大的 10 的幂（至少 1：40 和 7 是 1，200 和 50 是 10）。课的数都在步长上，所以都能到。
- equal_groups：`groups` 0 到 10，`size` 0 到 12，`shown` 0 到当前 `groups`。
- share：`total` 0 到 144，`count` 1 到 12，`dealt` 0 到当前 `total`（`by: group_size` 时一次放一整组：滑杆按 `count` 走，到所有整组为止），`marked` 0 到当前组数。
- 学生的值超出控件的范围就忽略（0032 修订 2）。

### 5. 十格框上的点按（设计决定 5，选 b）

- 点按改的是和滑杆一样的参数，走同一条路（`handleStudentParameterInput`），同样的范围、同样的播放时锁住（规范 P5）。Learn 不改。
- 圆片总是按固定的放法排，所以点按按数改，不按位置：
  - 点一个空格：`second` 是 0 时 `first` 加 1；否则 `second` 加 1。点按只填已经画出来的空格（框的个数照第 1 条）；画出来的格子都满了，或者要加的那种颜色已经是 20，点空格什么都不变。滑杆能到整个范围（每种颜色 0 到 20）。
  - 点一个没划掉的圆片：`crossed` 加 1（划掉的总是最后放进去的）。
  - 点一个划掉的圆片：`crossed` 减 1。
- 点按的目标够大（触摸、电视）；不靠悬停。

### 6. 课写的值

- 提供方的 schema 只有类型（Coach 不变），所以模型可能写出 `allowed` 之外的值：0 组、负数、`first` 25、`total` 200、一个或四个部分。这样的调用和每个路线 B 组件一样在编译时被拒绝（这一段再问一次，还不行就撤下卡片、保留课）。
- 在 `allowed` 之内，下面这些由函数体处理，从不拒绝：

| 情况 | 处理 |
| --- | --- |
| ten_frame：`crossed` 大于总数（课写的） | 全部划掉，记一条记录（界限） |
| part_whole：`part` 大于 `whole` | 卡片写明这一部分比整体大，缺的那个格子不写数；题目的事实不改 |
| share：`total` 小于组数（groups） | 每组 0 个，全部余下 |
| share：`total` 小于每组的个数（group_size） | 0 组，全部余下 |
| share：`marked` 大于组数 | 按组数涂，记一条记录（界限） |
| equal_groups：`shown` 大于 `groups` | 全画，记一条记录（界限） |
| share：`dealt` 大于 `total` | 全放出去，记一条记录（界限） |

### 7. 固定的文字

- 组件自己的文字（「总数」「剩下」「余下」「每组」「? 」「这一部分比整体大」、算式里的「余」等）中英文各一套，由 `componentControlWords` 那一类的译者按 locale 给出；zh* 用中文，其他用英文。

### 8. 给 Jev 的说明

加在现有所有行的后面，前面每一行的位置都不变：

- `ten_frame`：Ten frames (or five frames) of counters for numbers up to 20, in two colours, some crossed out: counting, a number as ten and some more, the pairs that make ten, joining and taking away within 20.
- `part_whole`：A part-whole diagram (number bond): a whole joined to two or three parts, with one number to find: splitting a number into parts, a missing part, and the related addition and subtraction facts.
- `equal_groups`：Equal groups of counters, in rings or as an array of rows and columns: multiplication as groups of one size, counting the counters group by group, and an array turned to show the factors can swap.
- `share`：Counters shared equally into groups, one at a time or a group at a time, with any left over set apart: division as sharing or as grouping, remainders, odd and even, and a fraction of a set.

`equal_groups` 这一行 2026-12-08 改过（产品负责人在 Jev 检查后同意）：原来写的 "skip counting by the group size" 在 Jev 检查里让一道按五分之一数数的题选中了 `equal_groups`（0.38/0.27，高于 0.12 的下限），而那道题合适的是数轴；现在写 "counting the counters group by group"。

`make_ten` 的那一行（两个一位数相加超过十、一个加数的一部分把另一个补成十）不变；Jev 检查确认凑十的题仍然先选 `make_ten`。

### 9. 相邻的组件

- `make_ten`、`rectangle_unit_square_array` 不变（设计决定 4，选 a）。「凑十」那张需求卡继续搁置。
- 求面积、按行列铺单位正方形：用单位正方形阵列；圆片排成的阵列做乘法：用 `equal_groups`。
- 位值（几个十几个一的方块、圆片）：用现有的位值卡片；把一个数写成部分的和（47 = 40 + 7）：用 `part_whole`。

### 10. 版本

- 数学插件 0.19.0：`plugin:math/ten-frame@1`、`plugin:math/part-whole@1`、`plugin:math/equal-groups@1`、`plugin:math/share@1`。
- core：`required_when`（可选字段，现有签名不用它）。
- 播放器版本只在点按需要播放器的改变时才升，浏览器检查会说明。

## 不做

- 散的圆片（一堆、两行一一对应、点子图）：设计决定 2，选 a。
- 带状图、条形模型、比例表（2B-3）；形状的分数（2B-4）。
- 串珠、手指、重复的图案。
- 三部分里缺一部分。
- 课里加减组（超出签名自己的数）。

## 检查（都是免费的）

- 每个组件一张真值表测试（规范 D2），覆盖设计文档「D2 truth tables」的每一行和本决定第 6 条的每一行：边界和学生能到的组合都画出真实的东西；写出的数永远和画出的圆片一致；可调参数都有控件。
- `required_when`：两个 `given` 各缺一个必填的、各多写一组的，都被拒绝；现有六个组件的签名、说明、schema 和以前一样（逐字节）。
- 十格框的点按：空格、圆片、划掉的圆片各点一次，参数按第 5 条变；播放时锁住；画出来的格子都满了，或者要加的颜色是 20 时，点空格不变；五格框也一样。
- 事实：每个 `text` 和卡片上写的一样；只读 `lesson_args`；`reveal` 关着时也有。
- 浏览器检查：四个组件在 1366 和 1920 宽，控件面板的滑杆和勾选框，点按。
