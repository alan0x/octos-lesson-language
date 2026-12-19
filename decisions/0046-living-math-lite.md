# 0046：公式里的圈注、连线和续写行的新部分（Living Math lite）

状态：Proposed（草稿；负责人 2026-12-18 批准 C2/C3 设计：mark、link 和轻量的 `continues` 标亮，不做跨行的代数搬运动画；裁定 D6-b、H1-a、T1-a、T2-b、T3-b、D7）。

## 背景

讲解一道题时，老师会在板书上圈出要约掉的一项、把两行里同一个量连起来、提醒学生这一行比上一行改了哪里。OLL 以前只能强调整张卡片或预先切好的片段（`fragments`），模型写的一行公式里的一段没法单独指出来。

## 决定

### 1. 课的格式（core）

- `mark`：`{target: {node, text, nth?}, style: "loop" | "underline" | "box", label?}`。
- `link`：`{from: {node, text, nth?}, to: {node, text, nth?}, label?}`。
- 数学卡片的 `write` 可以写 `continues: <alias>`，指前面一张数学卡片。它和 `place.relation: "continues"`（摆放位置）是两回事。
- 两个动作都没有别名，在 v0.1 里不能被聚焦或强调。`label` 最多 12 个字，`nth` 是 1–9，`text` 最多 240 个字。
- 验证只看结构和引用：目标是这一课在这个动作播放之前已经写出、还显示着的数学卡片。顺序按播放算（Beat，然后 `before_speech`、`during_speech`、`after_speech`，然后动作的先后），不按动作在列表里的位置：同一个 Beat 里 `after_speech` 才写出的卡片，`during_speech` 的 mark 还标不到它，在播放时会找不到卡片，所以验证就拒绝。`text` 能不能在公式里找到由播放器判断。
- Canonical：`board.create` 的 node 带 `continues: <node id>`；新动作 `math.mark`、`math.link`。白板状态把 mark 记在被标的 node 的 `marks` 里，把 link 记在它结束的 node 的 `links` 里；没有这些动作的课，白板状态和以前一样。
- 执行特性：`action:math.mark`、`action:math.link`、`math:continues`，都是 player 0.31.0。

### 2. 切公式（core，`latex-chunks`）

- 允许的命令表从 KaTeX 自己的 `symbols.ts`、`functions/*.ts`、`macros.ts` 生成（`scripts/derive-latex-allowlist.mjs`），不按学科写规则。宏只有在展开后用到的都是允许的命令时才允许；KaTeX 内部用的 `\char`、`\hskip` 等只允许出现在 KaTeX 自带宏的展开里（T1-a，两层）。
- 不认识或被排除的命令、`&`、`\\`、环境、不配对的括号或 `\left`/`\right`、`\htmlId` 一类命令，都让这一行“切不开”：这一行照常写出来，只是没有圈注和标亮。
- 参数按 TeX 的单个记号读（`x^12` 是 x 的上标 1 再接 2）；带上下标的底不单独包。一串数字是一个单元，带上标时用 `Range` 量它的盒子（T3-b）。
- 圈注和连线按扁平单元匹配（上下标带记号，`\log_2 3` 只匹配下标为 2 的 `\log`）。`continues` 的标亮按顶层单元做 LCS（H1-a），同样长的几种取法里取保留关系符（`=`、`<`、`\leq` 等，按 KaTeX 符号表的 rel 类）最多的一种，所以两边移项时不变的 `=` 不会被标亮；一个单元都没留下、或没有新单元时不标亮（D6-b）。

### 3. 画法（web-runtime）

- 盒子来自隐藏的测量副本：同一行公式，顶层单元包上 `\htmlId`，在同一个容器里离屏排版，量完就删。只有副本用 trust，而且 trust 是一个函数：只认这一次生成的 id（`lm` + 80 位随机数 + 序号）。看得见的公式仍然 `trust: false`。副本和看得见的公式字形位置相差不超过 4/64 px（T2-b）。
- 所有圈注、连线和标亮画在白板世界坐标的一层 SVG 上，在卡片上面，不会被卡片边缘截掉。位置按卡片实际画出的位置量（不是布局给它的矩形）。线条的手绘抖动由 id 决定，每次画都一样。
- 每个圈注、连线和标亮都写明它在哪些卡片上（`data-nodes`）。舞台的聚光灯让卡片变暗时，它们和卡片一起变暗；连线取两端里最亮的状态。隐藏的卡片上的圈注和连到它的连线不画。
- 测量结果按行缓存；行的宽度、缩放或字形（字体加载后）变了就重新量。
- 公式找不到这一段、或这一行切不开、或量不出来时，不画，不报错。

### 4. 舞台时钟（D7）

- 每个 mark、link 和标亮都在它所在操作的时间段里画：mark 600 ms，link 800 ms；续写行在 0.34 s 的写入动画之后用 900 ms 淡入再降成淡淡的底色。之后停留 250 ms，下一步才开始。续写行的时间段至少有这么长。
- 画到哪里只看时钟走进这个时间段多久（会话的 `mathAnnotationProgress()`，放进 projection），不另设时钟：暂停时停住；seek 和重新载入时，正在画的停在时钟所在的位置，画完的直接是画完的样子；减少动效时直接画完。

## 不变

没有这些字段的课和 CoursePack，Canonical、白板状态、执行要求和画面都和以前一样。
