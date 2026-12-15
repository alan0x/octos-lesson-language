# 0044：卡片藏起的答案（`component_answer`）和练习的开局（`opens_with`）

状态：Proposed（草稿；负责人 2026-12-14 批准 Track C 设计的六项：
1. 先在 `ten_frame` 和 `fraction_parts` 两个试点上做 `opens_with` 和 `ask`（`component_answer`），两个试点验证以后才推到 `unit_bars`、`fraction_product`、`number_line_skips`；
2. 「攻下」的规则选 (a)+(c)：用已有的控件，并且那一行要的每个打字的值都有；
3. 第 B 组（八个问题在调用时就定了的组件）先不做，试点成了以后写一页 (b) 的设计；
4. 卡片没写出的数的状态（比如「框满了」）不查，打字的答案就是检查；
5. 答案框旁边用每个组件自己固定的双语标签，框总是正好说出卡片藏的是什么；
6. 地图上 K2N-08、K2N-20 的旧说法改掉（状态不变）。

负责人要求：OLL、Coach、Learn 三个仓库都开不合并的草稿 PR，只做免费的建造和检查；CI 都绿以后报告截图和付费确认的提议，之前不跑付费、不合并、不部署）。

## 背景

现在的练习（0032 修订 3，`component_target`）只让学生把卡片上的一个控件调到一个值。题目的数是课最后的数，学生要算的值（剩下几个、涂色部分是几分之几）卡片一直写着，所以「答案是多少」的题没法出（handoff `track-c-practice/PROPOSAL.md`，覆盖表 `tiers.json`）。

两个缺口：
1. 题目要新的数（9 个划掉 4 个），卡片却从课最后的数开始；
2. 要学生写出的值，卡片会写出来（`show_count`、`reveal`），控件旁边的读数也会泄露（`fraction_parts` 的分子就是涂色的份数）。

## 决定

### 1. 组件声明它能藏起的答案（`ComponentDefinition.answers`）

每一项：
- `fact`：`facts()` 里的名字，答案就是那个事实写出来的文字；
- `meaning`：给模型的一句话；
- `label`：答案框旁边学生看到的字，源文字是中文，由宿主像控件名一样本地化（负责人第 5 条）；
- `form`：`number`（任何相等的值都对）或 `as_drawn`（照卡片画的样子写，见第 4 条）；
- `hides`：框打开时关掉的开关，答对以后打开；
- `masks`：框打开时读数写「?」的控件（读数会泄露答案的）。

没有声明 `answers` 的组件不能出这种题。这一版只有两个试点声明：
- `math/ten_frame@1`：`left`（剩下几个）、`to_ten`（再放几个凑满十）、`total`（一共几个），都是 `number`，关掉 `show_count`，不遮读数（红、蓝、划掉的读数是题目给的数）；
- `math/fraction_parts@1`：`fraction`（涂色部分是几分之几）、`recut`（每份再切开后是几分之几），都是 `as_drawn`，关掉 `reveal`；`fraction` 遮分子（分子的读数就是答案的分子）；`recut` 只遮每份再分（涂一份时它就是答案的分子：1/2 切成 4 份是 4/8），开头的分数是题目给的，照常写出（负责人批准的表，FR-06）。

### 2. 练习的开局（`opens_with`）

任何卡片练习（`component_target` 和 `component_answer`）可以写 `opens_with`：题目的数，像课里的 `set` 一样写地址和值。规则：
1. 所有值一起写，作为一个状态（12/3 不经过 12/4 或 3/3）；
2. 每个值要是课可以 `set` 的参数（可调，不是 `program`，`model` 不是 `target` 或 `none`），类型对，组合有效（`valid()`）；
3. `dependents` 要改任何值就拒绝：卡片只从写出的数开始；
4. `settle` 可以把框加宽（13 个计数器要第二个十格框，12/3 要四个整体），和课的 `set` 一样；
5. 开局以后每个可调的值都要在它的控件能显示的范围里，否则拒绝（前一题留下划掉 4 个，开局只有 3 个计数器）。这样卡片不会把写的值画成别的值；
6. 同一张卡上后面的题从这里开始：每题开在课最后的数，加上前面每题的开局和目标，按题的顺序（0032 修订 3 的规则加上开局）。学生自己调的值不留下。

### 3. 藏起的答案（`component_answer`）

```json
{ "as": "left", "prompt": "…", "availability": { "kind": "after_lesson" },
  "opens_with": [ … ],
  "anchor": "card", "allowed_operations": [{ "kind": "answer_entry" }],
  "completion": { "kind": "component_answer", "node": "card", "fact": "left" } }
```

- 答案由 OLL 在题开始的地方从卡片的 `facts()` 读出，作者不写。规范化把 `answer`、`form`、`label` 写进规范的题里；作者写了的必须和 OLL 读出的一样。
- 拒绝：组件没声明这个答案；卡片会开在课自己的数上：卡片写的每个事实都和课最后的数时一样（写出一个默认值，比如 `second` 0，或只翻一个开关，比如 `show_count`，都不算新的数）；卡片在那里没有这个事实的值（没切开就没有 `recut`）；事实的文字学生打不出来。
- `hints` 可以不写，和卡片目标一样（0032 修订 5）；框旁边的标签说清楚要写什么。

### 4. 判断

先像数字答案一样读和比值。`as_drawn` 还要求分数照卡片画的写：12/3 对；4、4/1、24/6 值对但形式错（`reason: "form"`，宿主已有的「形式」提示）；13/3 值错。`number` 时任何相等的值都对（5 和 10/2）。

### 5. 框打开时卡片固定

框打开时卡片状态上有 `answering`（事实、关掉的开关、遮住的读数）。
- 核心里 `learnerCanSet` 返回 false，`applyLearnerSet` 拒绝：控件和点按都改不了卡片，所以存下的答案总是对着画面的；
- web runtime：所有控件灰掉（不隐藏，0043 第 7 条），遮住的读数写「?」，遮住的滑块没有滑块头、停在起点（`aria-valuetext` 也是「?」：滑块头的位置会给出数），十格框的点按不起作用；
- 答对以后开关打开、`answering` 去掉，卡片又能动了；答错时卡片保持固定。
- 卡片的大小在框打开和答对以后都不变（框的宽度在开局时就定了）。量出来的（web runtime 的 `measureSemanticNode`）：K2N-08 课结束 598 × 182，开局以后一样；K2N-20 开局要第二个十格框，卡片还是 598 × 182（计数器卡片留着最多的位置，0035）；FR-05 课结束 598 × 184，开局 12/3 要四个整体，598 × 382，之后不变。

### 5a. 目标后面跟着藏起的答案时

同一张卡上，目标练习后面有藏起的答案时，目标一开就把那些答案要关的开关关上，学生也打不开（卡片状态上的 `holding`；那个开关的控件灰掉），只有目标自己要动的参数不算在内（不然目标做不成）。原因：浏览器检查里，K2N-08 点到第三下时卡片写着「划掉 3 剩下 6」，第四下就是答案 5；FR-06 拖每份再分时卡片写着 1/2 = 2/4、3/6，答案 4/8 一眼看出。答案框打开时卡片才关开关，太晚了。目标做完、框打开以后照第 5 条；重新加载、重做目标都保持关着。关开关不改卡片写的任何事实（免费表 `hold-table.json`：468 种卡片状态，0 个事实变了）。

### 6. 版本

播放器 0.30.0，两个新能力：`student-tasks:component_answer`、`student-tasks:opens_with`。没有用到的课需要的版本不变，录好的课照旧播放。

### 7. 对其他组件的影响

- 声明 `answers` 是可选的：其他 32 个组件的签名、事实、画法、控件都不变；
- `componentTaskStart` 的行为不变（现在是 `componentPracticeStart` 的包装）；
- 已有的 `component_target` 练习：没有 `opens_with` 时开局和以前一样（测试 `component-targets.test.ts` 全过）；
- authoring schema 多了 `opens_with` 和 `component_answer` 分支，已有的课仍然合法。

## 已定（1、2、3、5 是负责人 2026-12-14 的裁定，4 是负责人 2026-12-15 的裁定，原话引在后面）

1. **开局让框变宽，卡片比课里大**（`fraction_parts` 开局 12/3：课结束 598 × 190，开局 598 × 388，之后不变；十格框不变）：接受，和课的 `set` 一样。负责人：“Item 1 (FR-05 opening height 190 → 388 px, then fixed): accept.”
2. **重做一题时框可能比编译时宽**：接受，值一样，大小不跳。负责人：“Item 2 (retried task keeps wider frame): accept.”
3. **`to_ten` 是 0 时不出这道题**（总数是整十，或者一个都没有）：`ComponentAnswer` 上的 `nonzero`，`componentAnswerStart` 拒绝这样的开局，Coach 把这题去掉并记下原因（`component_answer_fact`）；这题有开局的话，同一张卡上后面的题按第 4 条也去掉；`to_ten` 的一句话里写着「整十没有要再放的」，模型知道这个事实。负责人：“Item 3 (refuse a "how many more to make ten" question whose answer is 0): build this small guard cleanly in OLL #183 now.”
4. **同一张卡上前面的题在编写时被去掉**（负责人 2026-12-15 裁定）：只在会藏答案的卡片上（组件声明了 `answers`，现在是 `ten_frame`、`fraction_parts`），去掉的题如果会让卡片挪到别的状态（它的开局加目标合起来改了卡片上的数；说不清不会挪的也算），同一张卡上后面的练习题——`ask` 和目标都算——也去掉并记录（`component_answer_after_dropped`、`component_target_after_dropped`）。不挪卡片的不算：没开局的 `ask`、开局就是卡片当时那样的题、卡片已经是那个值的目标（它自己的开局没挪卡片）、开局加目标落在同一个状态的重复目标。只有目标的卡片（`hundred_grid`、`bar_chart` 等）不变：它接不了的目标照旧自己去掉，不连带后面的题。比较只看卡片上的数，不看答案框关掉的开关（`reveal`、`show_count`）。负责人：“OLL decision 0044 item 4: APPROVED (record that when a dropped task on a card would have moved the card — a target or a card-moving ask — subsequent practice tasks on that card, both asks and targets, are dropped and recorded).” 以及：“on answer-capable cards, when a dropped task would have moved the card's state — or an unresolved target/opening cannot be proven not to — subsequent practice tasks on that card, both asks and targets, are dropped and recorded; ordinary target-only cards are unchanged.”
5. **目标做的路上卡片写出了后面的答案**（见 5a）：照做好的样子，目标一开就关上并锁住。负责人：“The hold during the preceding target: APPROVED — keep as built.”

## 不做

- 第 B 组（问题在调用时就定的八个组件）：负责人第 3 条，试点成了以后写一页设计；
- 推到 `unit_bars`、`fraction_product`、`number_line_skips`：负责人第 1 条，两个试点验证以后；
- 卡片没写出的状态（「框满了」）：负责人第 4 条，不查。

## 检查（都是免费的）

- 单元测试：`packages/core/test/component-answers.test.ts`（四个试点行 K2N-08、K2N-20、FR-05、FR-06，开局的规则，校验和规范化，schema，版本）；`packages/web-runtime/test/component-answers.test.ts`（十格框先点按再答、重新加载、`fraction_parts` 的形式判断、遮住的读数、答对以后写出、卡片大小不变、英文标签）；
- 浏览器检查（Learn，1366 和 1920，中英文，K2N-08、K2N-20、FR-05、FR-06，和两课合在一张白板上）：handoff `track-c-practice/build-checks/learn-browser/`；
- 回放（免费）：OLL main 和这个分支播放 288 节存下的课，153 节有练习，结果一样；34 个组件的 84 个样例调用，卡片、画面、中英文控件都一样；
- 免费表（handoff `track-c-practice/build-checks/free-table.json`）：两个试点 20,895 种「课的卡片 × 前一题留下的 × 开局子集」（格子里有开关和课自己的数），0 次崩溃；接受的开局里每个给出的答案都能打字并且自己判断为对，开答案不改框；只写默认值或只翻开关的开局都被拒绝（十格框 146 种，分数卡 339 种）；`to_ten` 是 0 的开局被拒绝 1,241 种。
