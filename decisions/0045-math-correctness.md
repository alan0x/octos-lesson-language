# 0045：公式解析不了时写成纯文字；面积模型照题目写因数（A2）

状态：Proposed（草稿；负责人 2026-12-17 批准 A2 的提议，handoff `runs/a2-correctness-2026-12-17/PROPOSAL.md`：
1. 公式选 (a) + 限定的 (b1) + (b2)：OLL 把 KaTeX 解析不了的公式写成纯文字，不再出现红色的错误；Coach 只修只含空白的 `array` 列间距 `@{…}`，不补右括号，其余写成文字并记录，不丢掉；
2. 面积模型照题目写因数：OLL 先做，Coach 和 Learn 再固定到 OLL 的合并点；Coach 开 PR 前，36 个请求都要严格低于 14,000 B；
3. `function_plot` 的轴名这次不改；
4. 不跑付费确认，用记录下来的失败重放来检查。

负责人要求：三个仓库按 OLL → Coach、Learn 的顺序开不合并的草稿 PR，零付费，不部署）。

## 背景

M4 的成对运行（2026-12-17）里有两处课的数学错了：
- **U1-m4**：板书公式 `A = \frac{A_0}{\sin(\theta)` 少一个右括号，学生看到 KaTeX 的红色错误字。web-runtime 渲染每个公式时都用 `throwOnError: false`，解析不了的公式就画成红字。
  - 在 1,917 个记录下来的课里，1,971 个不同的板书公式有 15 个解析不了：2 个缺右括号，11 个是 KaTeX 不支持的 `array` 列间距 `@{…}`，1 个 `\begin{rarray}`，1 个 `6.\text{___}`。
- **U2-m4**：问题是 36 × 25，卡片画成 13 × 25 = 325。
  - 模型写了 `first: [9, 4]`，意思是 36 = 9 × 4，可是面积模型把每一行当成相加的部分，所以画了 (9 + 4) × 25。卡片按给它的数算没有错。
  - 卡片没有一个输入写题目的因数是 36，所以它看不出这些部分加起来不是题目的因数。

## 决定

### 1. 解析不了的公式写成它的源文字（web-runtime）

**画法：**
- 课显示的每个公式都经过 `typesetMath(source, element, displayMode)`：
  - 板书公式；
  - `mathDisplayLines` 切开的每一行；
  - 公式片段；
  - 文字里的 `$…$`（`renderInlineText`，Learn 的 `LessonText` 用的也是它）。
- 它用 `throwOnError: true` 让 KaTeX 排版。解析失败时，元素里写公式的源文字，用公式的字体、不是红色，并加上 `math-as-text`。
- 教学观察器的 `math_errors` 把 `.katex-error` 和 `.math-as-text` 都算进去，所以质量检查还看得到它们。
- 文字里的公式写成源文字时，和前后的文字一起换行（`.inline-math.math-as-text`）。

**检查：**
- `mathRenders(source, displayMode)` 用同样的解析和设置判断一个公式能不能排版。它和 `mathDisplayLines`、`mathSource` 放在一个不用 DOM 的模块里（`web-runtime/src/math-text.ts`，子路径 `octos-lesson-language/web-runtime/math-text`），板书和 Coach 都从这里读。
- Coach 用它们，先按渲染器的切法切开，再检查，所以 Coach 检查的正是课会显示的东西。

**不变：** 课的格式、Canonical 和 checkpoint 都不变。以前存下来的课，解析不了的公式也写成文字。

### 2. 面积模型的乘积照题目写因数（`math/area_model@1`，math 0.27.0）

**新的参数：**
- `first_whole`、`second_whole`：题目写的因数（36、2.65、1 1/2、x + 2）。
- 文字类型，最多 40 个字符（每个文字输入都有长度，负责人 2026-12-11），只属于 `question: product`（`optional_when`），写在别的问题里会被拒绝。
- `since: 0.27.0`：写了它们的课要 math 0.27.0。
- 对 OLL 是可选的，所以以前存下来的课照样能放。Coach 的请求要求模型两个都写（Coach 的 `ROUTE_B_MODEL_REQUIRED`，和 `join` 一样）。

**读法：**
- 一个数，按系数的读法：千位逗号、小数、分数、带分数、负号。
- 或者 x、y 的项相加：`x + 2`、`2x − 3`、`x² + 5x + 6`、`3xy`。
- 整个因数外面的一对括号读掉：`(x + 2)`、`（36）`。
- 别的写法都拒绝，并说明怎么写，例如 `9 × 4`、`36 apples`、`3a + 1`、`x^3`。
- 写成空的，按 core 对可选文字的规则（负责人 2026-12-12）当作没写，并有记录。

**程序怎么定：**
- `first`、`second` 的各部分合起来（同类项合并，精确比较）等于题目写的因数时，照写的画，Split 滑块也照旧。
- 不相等时，画题目写的因数：
  - 一个数按数位分开（36 → 30 + 6）；
  - 一个式子一项一格。
- 并记录：「the parts 9 + 4 make 13, not the factor the question states (36): drawn as 36, split by place value」。
- 所以卡片的乘积总是题目写的乘积，不会再问模型一遍。

**没有写因数的课**（0045 以前的）照它的各部分画，和以前一样。

**做不到的：**
- 模型如果把题目的因数本身写错，程序看不出来，因为它不读题目的文字。
- 面积模型画不出 9 × (4 × 25) 这种结合律的走法。这个需要另外的组件，按需要另定。

## 不做

- `side` 问题给出的边、`factor` 问题的和：它们已经是题目给的数，不是对题目的数的拆分。
- 不在 OLL 里修补公式（补括号、改 `array` 列间距）：这是 Coach 的事，只限负责人批准的那一种。

## 检查（都是免费的）

- `area-model-component.test.ts`：
  - U2-m4 的调用加上写出的因数，画成 36 × 25 = 900，有记录；
  - 加起来对的部分照旧，包括 98 = 100 − 2；
  - 小数、带分数、千位逗号、式子；
  - 0045 以前的课照旧；
  - 写错的因数被拒绝；
  - 写在别的问题里被拒绝。
- `rendering.test.ts`：语料里那几类解析不了的公式都写成源文字，并标上 `math-as-text`。
