export type UiLocale = "zh-CN" | "en-US";

const EN: Readonly<Record<string, string>> = {
  "探索": "Explore", "恢复": "Restore", "大图": "Expand", "关闭大图": "Close expanded view",
  "演示": "Replay", "停止": "Stop",
  "函数图": "Function graph", "几何图": "Geometry", "等轴": "Isometric", "正视": "Front", "俯视": "Top", "复位": "Reset",
  "切换图内平移和缩放": "Toggle graph panning and zooming",
  "恢复课程视图和图层，保留参数": "Restore the lesson view and layers, keeping parameters",
  "放大查看函数图": "Expand the function graph",
  "部分曲线已隐藏；练习前请恢复课程视图。": "Some curves are hidden. Restore the lesson view before practising.",
  "探索中：拖动空白平移，滚轮/双指缩放。": "Exploring: drag empty space to pan; use the wheel or pinch to zoom.",
  "指向曲线查看坐标": "Point at a curve to read its coordinates",
  "函数图；滚轮缩放，探索模式可拖动平移": "Function graph; scroll to zoom, or drag to pan in Explore mode",
  "当前位置没有可读曲线": "No readable curve at this position",
  "{label}（{equation}）：{x} ≈ {xValue}，{y} ≈ {yValue}": "{label} ({equation}): {x} ≈ {xValue}, {y} ≈ {yValue}",
  "{label}：{x} ≈ {xValue}，{y} ≈ {yValue}": "{label}: {x} ≈ {xValue}, {y} ≈ {yValue}",
  "{first}、{second}": "{first} and {second}",
  "切换图内拖动和平移": "Toggle geometry dragging and panning",
  "恢复课程视图，保留教学参数": "Restore the lesson view, keeping teaching parameters",
  "放大查看几何图": "Expand the geometry diagram",
  "几何图；滚轮缩放，探索模式可拖动平移": "Geometry; scroll to zoom, or drag to pan in Explore mode",
  "可旋转三维场景": "Rotatable 3D scene",
  "静态说明：{description}": "Static description: {description}",
  "请结合旁白和标注理解这个三维场景。": "Use the narration and labels to understand this 3D scene.",
  "（空公式）": "(Empty formula)", "；": "; ", "说明": "Description", "两点": "the two points",
  "Δx = {dx} · Δy = {dy} · 割线斜率 ≈ {slope}": "Δx = {dx} · Δy = {dy} · Secant slope ≈ {slope}",
  "Δx = {dx} · Δy = {dy} · 斜率 = {slope}": "Δx = {dx} · Δy = {dy} · Slope = {slope}",
  "Δx = {dx} · Δy = {dy} · 斜率 ≈ {slope}": "Δx = {dx} · Δy = {dy} · Slope ≈ {slope}",
  "两点横坐标重合或过近，不能用 Δy/Δx 计算斜率。": "The points have equal or nearly equal x-coordinates; Δy/Δx cannot be used to calculate the slope.",
  "函数在{point}的横坐标处没有定义，不能计算斜率。": "The function is not defined at the x-coordinate of {point}, so the slope cannot be calculated.",
  "函数在其中一点的横坐标处没有定义，不能计算斜率。": "The function is not defined at the x-coordinate of one of the points, so the slope cannot be calculated.",
  "{points}的横坐标固定；曲线参数变化时同步观察两点与割线。": "The x-coordinates of {points} are fixed. Watch the points and secant as the curve parameters change.",
  "通过滑块调整{points}的横坐标。": "Use the sliders to adjust the x-coordinates of {points}.",
  "{label}，{sides} 边": "{label}, {sides} sides",
  "{label}：拖动改变角度": "{label}: drag to change the angle",
  "{label} · {sides} 边 · 周长 {perimeter} · 周长÷直径 {ratio}": "{label} · {sides} sides · Perimeter {perimeter} · Perimeter ÷ diameter {ratio}",
  "受控课程图片": "Lesson image", "课程图片": "Lesson image", "知识组": "Knowledge group",
  "这段手写暂时无法显示：{description}": "This handwriting can't be shown right now: {description}",
  "请结合旁白理解空间关系。": "Use the narration to understand the spatial relationships.",
  "三维场景暂时无法交互。静态说明：{description}": "The 3D scene is temporarily unavailable for interaction. Static description: {description}",
  // The number line's own zoom (decision 0024).
  "数轴缩放": "Number line zoom", "整条": "Whole line", "缩小数轴": "Zoom out", "放大数轴": "Zoom in", "显示整条数轴": "Show the whole line",
  // The data chart's own words (decision 0031): the mean and the median it computes, and a picture graph's key.
  "平均数 {value}": "Mean {value}", "中位数 {value}": "Median {value}", "每个 {icon} 代表 {count}": "Each {icon} stands for {count}",
  // Component cards (decision 0032): a bar chart's statistics of the first bars, an empty solution set, and the
  // learner's controls.
  "前 {count} 根": "of {count} shown", "无解": "No solution",
  "最佳拟合线": "line of best fit", "目测拟合线": "line fitted by eye", "{name}（{equation}）": "{name} ({equation})",
  "最佳拟合": "Best fit", "目测拟合": "Fit by eye", "斜率": "Slope", "线的高度": "Line height", "y 值": "y values",
  "没有最佳拟合线：所有点的 x 都相同": "No line of best fit: every point has the same x",
  "没有最佳拟合线：少于两个点": "No line of best fit: fewer than two points",
  "画出的条数": "Bars shown", "画出的点数": "Points shown", "画出的列数": "Columns shown", "画出的步数": "Steps shown", "显示什么": "What it shows", "画出的数": "Values shown", "每个数": "Values", "每列的数": "Column counts", "每个点的数": "Point values", "显示表格": "Show table", "名称": "Name", "数值": "Value", "显示数值": "Show values", "平均数": "Mean", "中位数": "Median", "每根条的数": "Bar values",
  "解集形式": "Form", "或": "or", "边界 a": "Bound a", "边界 b": "Bound b",
  // A component's rows with no label of their own are named by their place; a section with no name of its own.
  "第 {n} 个数": "{n|ordinal} value", "每一行的数": "Row values",
  // The open card task's target control, for screen readers (decision 0032 amendment 5).
  "练习要改的这一项": "The practice task changes this",
  // Counters and groups (decision 0035 §7): the pictures' own words and their controls.
  "总数 {n}": "Total {n}", "划掉 {n}": "Crossed out {n}", "剩下 {n}": "Left {n}", "余下": "Left over",
  "这一部分比整体大": "This part is larger than the whole", "{total} ÷ {divisor} = {quotient} 余 {remainder}": "{total} ÷ {divisor} = {quotient} remainder {remainder}",
  "空格": "Empty cell", "圆片": "Counter", "划掉的圆片": "Crossed-out counter",
  "十格框": "Ten frames", "五格框": "Five frames", "部分与整体": "Part-whole diagram", "相等的组": "Equal groups", "平均分": "Sharing",
  "红": "Red", "蓝": "Blue", "划掉": "Crossed out", "写出个数": "Show counts",
  // Decision 0044: the words beside a held-back answer's box, each naming exactly what the card holds back.
  "剩下几个": "Counters left", "再放几个凑满十": "More to make the next ten", "一共几个": "Counters in all",
  "涂色部分是几分之几": "Fraction shaded", "每份再切开后是几分之几": "Fraction after each part is cut",
  "每个部分": "Parts", "第 {n} 部分": "Part {n}", "整体": "Whole", "部分": "Part", "写出答案": "Show answer", "写出算式": "Show facts",
  "组数": "Groups", "每组几个": "Group size", "转过来": "Turn", "画出的组数": "Groups shown", "写出总数": "Show total",
  "总数": "Total", "已分出": "Dealt", "涂色组数": "Groups shaded",
  // Tape diagrams, bar models and ratio tables (decision 0036 §9): the pictures' own words and their controls.
  "一份 {n}": "One unit {n}", "比较线段图": "Comparison bars", "等份线段图": "Bars of equal units", "比例表": "Ratio table", "双数轴": "Double number line",
  "第一个数": "First amount", "第二个数": "Second amount", "相差": "Difference",
  "每条的份数": "Units per bar", "第 {n} 条": "Bar {n}", "已知的数": "Known value", "涂色份数": "Units shaded",
  "基本比和每一列": "Base ratio and columns", "第 {n} 个量": "Quantity {n}", "每一列": "Columns", "第 {n} 列": "Column {n}", "第 {n} 列（{quantity}）": "Column {n} ({quantity})", "第 {n} 列（第 {q} 个量）": "Column {n} (quantity {q})", "写出倍数": "Show factors",
  // Fraction models (decision 0037 §9): the pictures' names and their controls.
  "分数": "Fractions", "分数条": "Fraction strips", "百格图": "Hundred grid",
  "分子": "Numerator", "分母": "Denominator", "每份再分": "Split each part", "写成带分数": "Mixed number", "通分": "Common unit",
  "第 {n} 条的分子": "Strip {n} numerator", "第 {n} 条的分母": "Strip {n} denominator", "{label}：分子": "{label}: numerator", "{label}：分母": "{label}: denominator",
  "涂色格数": "Squares shaded", "涂色列数": "Columns shaded", "格子": "Grid", "写出分数": "Show fraction", "写出小数": "Show decimal", "写出百分数": "Show percent",
  // The hundred grid and the strips as teaching instruments (decision 0049): what an area card writes, the buttons on the
  // picture, and the section the other controls wait in.
  "分米": "dm", "米": "m", "平方厘米": "cm²", "平方分米": "dm²", "平方米": "m²", "1 {whole} = {n} {cell}": "1 {whole} = {n} {cell}", "{n} {cell}": "{n} {cell}",
  "整个正方形：1 {unit}": "Whole square: 1 {unit}", "每个小格：1 {unit}": "Each small square: 1 {unit}", "{a} {whole} = {b} {cell}": "{a} {whole} = {b} {cell}",
  "每列格数": "In a column", "已铺列数": "Columns", "另外几格": "More", "已铺格数": "Squares", "边长 {n} 倍": "Side × {n}", "面积 {n} 倍": "Area × {n}",
  "铺一列": "Add column", "铺满": "Fill all", "清空": "Clear", "{columns} 列，{squares} 格": "{columns} columns, {squares} squares",
  "整个正方形": "Whole square", "1 平方分米": "1 dm²", "1 平方米": "1 m²", "更多调整": "More controls",
  "{n} 份": "{n} parts", "第 {n} 条多分一份": "Strip {n}: one part more", "第 {n} 条少分一份": "Strip {n}: one part fewer",
  "贴在一起比": "Line up", "分开看": "Separate", "一样长": "Equal",
  // The number line family (decision 0039 §14): the controls, and the word before what is left in a division.
  "起点": "Start", "终点": "End", "每一步": "Steps", "第 {n} 步": "Step {n}", "每次跳多少": "Jump size", "跳几次": "Jumps",
  "这些数": "Numbers", "这几条线": "Lines", "第 {n} 条线：分几份": "Line {n}: parts", "余": "r",
  // Clocks, time lines and coins (decision 0040 §14): the controls, a coin row named by its coin, a time line's day marks
  // (after the time: Chinese brackets, an English space) and the names of its noon and midnight ticks.
  "时间": "Time", "指针": "Hands", "开始": "Start", "结束": "End", "经过时间": "Time taken", "钱": "Coins", "换开": "Trade",
  "{label}元": "{label} yuan", "{label}角": "{label} jiao", "{label}分": "{label} fen",
  "（第二天）": " (next day)", "（前一天）": " (day before)", "中午": "noon", "午夜": "midnight",
  // The clock's and the coins' pictures (decision 0040 §12): their names, the halves, a.m. and p.m., a time in words
  // (the English takes the words of the hours and minutes the picture gives), the lines under them, the buttons, and
  // Chinese money by the parts it has.
  "夹角 {degrees}": "angle {degrees}", "转了 {degrees}": "turned {degrees}", "找回 {paid} − {price} = {change}": "change {paid} − {price} = {change}", "钟面": "Clock", "钱币": "Coins and notes", "过": "past", "差": "to", "上午{time}": "{time} am", "下午{time}": "{time} pm", "中午{time}": "{time} pm", "午夜{time}": "{time} am", "凌晨0:{mm}": "12:{mm} am", "凌晨{time}": "{time} am",
  "{h}小时{m}分钟": "{h} h {m} min", "{h}小时": "{h} h", "{m}分钟": "{m} min",
  "{h}时": "{hw} o'clock", "{h}时15分": "quarter past {hw}", "{h}时30分": "half past {hw}", "{h}时45分": "quarter to {nw}",
  "{h}时{m}分": "{mw} past {hw}", "{h}时{mm}分": "{rw} to {nw}",
  "一共 {amount}": "Total {amount}", "凑出 {built}，要凑 {target}": "Made {built} of {target}",
  "加一个 {coin}": "Add one {coin}", "拿走一个 {coin}": "Take away one {coin}", "换开 {coin}": "Trade {coin}", "× {n}": "× {n}",
  "{y}元": "{y} yuan", "{j}角": "{j} jiao", "{f}分": "{f} fen", "{y}元{j}角": "{y} yuan {j} jiao", "{y}元{f}分": "{y} yuan {f} fen",
  "{j}角{f}分": "{j} jiao {f} fen", "{y}元{j}角{f}分": "{y} yuan {j} jiao {f} fen",
  // Measuring tools (decision 0041 §12, §14): each unit's name after a number (the English mark), and the ruler's
  // picture, answer row and controls.
  "厘米": "cm", "毫米": "mm", "英寸": "in", "毫升": "ml", "升": "L", "杯": "cup", "液量盎司": "fl oz", "克": "g", "千克": "kg", "磅": "lb", "盎司": "oz", "牛": "N",
  "{n}{unit}": "{n} {unit}",
  "尺子": "Ruler", "长度 {length}": "Length {length}", "长出 {difference}": "Longer by {difference}", "合起来 {joined}": "Together {joined}",
  "位置": "Position", "位置 2": "Position 2",
  // The protractor (decision 0041 §12, §14): its controls, its name, the line under it, the reflex line and the angle's kinds.
  "角度": "Angle", "画的角": "Your angle", "量角器": "Protractor",
  "{degrees}（{kind}）": "{degrees} ({kind})", "{name} = {degrees}（{kind}）": "{name} = {degrees} ({kind})", "{name} = ?": "{name} = ?",
  "画一个 {degrees} 的角": "Draw an angle of {degrees}", "画 {name} = {degrees}": "Draw {name} = {degrees}", "360° − {smaller} = {degrees}": "360° − {smaller} = {degrees}",
  "零角": "zero angle", "锐角": "acute", "直角": "right angle", "钝角": "obtuse", "平角": "straight angle", "优角": "reflex", "周角": "full turn",
  // The measuring scale (decision 0041 §12, §14): its controls, the instruments' names, the line under it, and each
  // unit after a number ({cups} is the English word's number).
  "读数": "Reading", "之前": "Before", "之后": "After",
  "量杯": "Measuring jug", "盘秤": "Dial scale", "温度计": "Thermometer", "刻度条": "Straight scale",
  "读数 {amount}": "reading {amount}", "{before} → {after}：{change}": "{before} → {after}: {change}",
  "多了 {amount}": "up {amount}", "少了 {amount}": "down {amount}",
  "{n}毫升": "{n} ml", "{n}升": "{n} L", "{n}杯": "{n} {cups}", "{n}液量盎司": "{n} fl oz", "{n}克": "{n} g", "{n}千克": "{n} kg",
  "{n}磅": "{n} lb", "{n}盎司": "{n} oz", "{n}°C": "{n} °C", "{n}°F": "{n} °F", "{n}牛": "{n} N",
  // Algebra and area (decision 0042 §13, §14, §15): the area model's and algebra tiles' controls, names, the line under
  // the rectangle (余 is the remainder's word above), the tile steps (the Steps slider writes them) and the take-away caption.
  "拆分": "Split", "填格子": "Cells", "步骤": "Steps", "x 的长度": "Length of x", "面积模型": "Area model", "代数块": "Algebra tiles",
  "{lhs} = {rhs}": "{lhs} = {rhs}", "{lhs} = {rhs} 余 {remainder}": "{lhs} = {rhs} r {remainder}",
  "{lhs}：在整数范围内不能分解": "{lhs}: does not factor over the integers", "{lhs}：没有大于 1 的公因数": "{lhs}: no common factor greater than 1",
  "{lhs}：只有一项，不用分解": "{lhs}: one term, nothing to factor", "{lhs} ÷ 0：不能除以 0": "{lhs} ÷ 0: cannot divide by 0",
  "散着": "Loose", "同类放在一起": "Like tiles together", "去掉零对": "Zero pairs removed", "两个式子": "Two expressions",
  "放在一起": "Put together", "先加零对": "Zero pairs added", "拿走第二个式子": "Second taken away", "拿走 {expression}": "Take away {expression}",
  // The fraction product (decision 0042 §13, §15): its controls (涂色列数 and 写出答案 are above), its name and the words
  // under its line.
  "涂色行数": "Rows shaded", "加深份数": "Parts darkened", "分数乘分数": "Fraction × fraction",
  "重叠部分 {count} × {cell}": "Overlap: {count} × {cell}", "一份是整体的 {piece}": "One part is {piece} of the whole",
  // The balance (decision 0042 §13, §15): its controls (named by the letter), its name, the answer's row and the buttons.
  "x 的值": "Value of x", "y 的值": "Value of y", "n 的值": "Value of n", "a 的值": "Value of a", "□ 的值": "Value of □", "? 的值": "Value of ?",
  "两边减去 x": "x off both pans", "两边减去 y": "y off both pans", "两边减去 n": "n off both pans", "两边减去 a": "a off both pans", "两边减去 □": "□ off both pans", "两边减去 ?": "? off both pans", "两边减去": "Off both pans", "两边同除": "Divide both",
  "天平": "Balance", "一样重": "Level", "左边重": "Left is heavier", "右边重": "Right is heavier",
  "没有解": "No solution", "任何数都对": "Every value works", "{solution}（小于 0，天平不会平）": "{solution} (below 0: never level)",
  "{letter}：{label}": "{letter}: {label}", "两边减1": "−1 both", "两边减{letter}": "−{letter} both", "两边÷{n}": "÷{n} both",
  "步骤 0/{count}：{equation}": "Step 0 of {count}: {equation}", "步骤 {index}/{count}：两边加 {text}，{equation}": "Step {index} of {count}: add {text} to both pans, {equation}",
  "步骤 {index}/{count}：两边减去 {text}，{equation}": "Step {index} of {count}: take {text} off both pans, {equation}", "步骤 {index}/{count}：两边÷{n}，{equation}": "Step {index} of {count}: divide both pans by {n}, {equation}",
  // Probability and sets (decision 0043 §13, §15). 步骤, 整体 and 写出答案 are above. Each card's own words in its block.
  // chance (0043 §1) start
  "次数": "Trials", "摸出": "Draw", "不摸": "None", "机会": "Chance",
  "结果": "Outcome", "数量": "Count", "概率": "Chance", "记录": "Tally", "✓ 事件": "✓ Event", "袋里还剩 {n}": "{n} left in the bag",
  "第一个：{kind}": "First: {kind}", "第二个：{kind}": "Second: {kind}", "转盘": "spinner", "袋子": "bag", "骰子": "die", "硬币": "coin",
  "概率 {line}，{word}": "Probability {line}: {word}", "概率 ?": "Probability ?", "概率 {line}": "Probability {line}",
  "不可能": "impossible", "不太可能": "unlikely", "可能性一半": "even chance", "很可能": "likely", "一定": "certain",
  "第一个更容易": "The first gives it more often", "第二个更容易": "The second gives it more often", "一样容易": "Both equally often",
  "摸出后概率 {line}，{word}": "After the draws: {line}, {word}", "摸出后概率 ?": "After the draws: ?", "袋子空了": "The bag is empty",
  "摸出的：{n}": "Taken out: {n}", "前 {n} 次": "First {n} results",
  "事件占 {share}，概率 {line}": "Event share {share}; probability {line}", "还没有结果，概率 {line}": "No results yet; probability {line}",
  "事件占 ?，概率 ?": "Event share ?; probability ?",
  // chance end
  // sample_space (0043 §2) start
  "所有结果": "Outcomes", "第{stage}次": "Stage {stage}", "各 × {n}": "× {n} each", "各 × {n}（已列出 {listed}）": "× {n} each ({listed} listed)",
  "共 {count} 种结果": "{count} outcomes", "事件 {event} 种 / 共 {total} 种，P = {p}": "Event: {event} of {total} outcomes, P = {p}",
  "已知 {given} 种中，事件 {both} 种，P = {p}": "Given: {both} of {given} outcomes in the event, P = {p}", "已知的结果都不会发生": "The given outcomes cannot happen",
  "事件的概率 P = {p}": "Event: P = {p}", "已知时事件的概率 P = {p}": "Given: P(event) = {p}",
  "事件：{event}": "Event: {event}", "{a} 或 {b}": "{a} or {b}", "{a} 且 {b}": "{a} and {b}", "不是（{event}）": "not ({event})",
  "第{stage}次是{labels}": "stage {stage} is {labels}", "第{stage}次是标出的 {n} 种之一": "stage {stage} is one of {n} marked",
  "标出的 {n} 行之一": "one of {n} marked rows", "标出的 {n} 列之一": "one of {n} marked columns",
  "没有标出的结果": "no outcome marked", "整张表": "the whole table",
  "前两次的和{condition}": "the sum of the first two{condition}", "前两次的积{condition}": "the product of the first two{condition}",
  "前两次的差{condition}": "the difference of the first two{condition}", " = {n}": " = {n}", " ≥ {n}": " ≥ {n}", " ≤ {n}": " ≤ {n}", " > {n}": " > {n}", " < {n}": " < {n}",
  "是 {n} 的倍数": " is a multiple of {n}", "是偶数": " is even", "是奇数": " is odd", "是质数": " is prime",
  // The Whole choice's options (decision 0043 §14).
  "全部结果": "All outcomes", "已知的结果": "Given outcomes",
  // sample_space end
  // venn (0043 §3) start
  "放入": "Items", "标签": "Labels", "韦恩图": "Venn diagram",
  "不是{label}": "Not {label}", "还没放入": "Not placed yet", "{item}：{region}": "{item}: {region}",
  "在{a}里": "In {a}", "不在{a}里": "Not in {a}", "只在{a}里": "Only in {a}", "在{a}和{b}里": "In {a} and {b}",
  "只在{a}和{b}里": "Only in {a} and {b}", "在{a}、{b}和{c}里": "In {a}, {b} and {c}", "不在任何一组里": "In no set", "卡罗尔图": "Carroll diagram",
  "{n} 个": "{n} items", "1 个": "1 item", "{region}：": "{region}:",
  // venn end
  // two_way (0043 §4) start
  // 总数 and 总数 {n} (Total) are above.
  "双向表": "Two-way table", "题目给的": "Given", "算出的": "Worked out",
  "没给的数：?": "Missing counts: ?", "没给的数都已算出": "Missing counts worked out", "数不够：有的数算不出": "Not enough counts: some are ?",
  "整体是 0，不写比例": "The whole is 0: no share", "数不够，算不出概率": "Not enough counts for the probability",
  // The Whole choice's options (decision 0043 §14).
  "整个表": "Whole table", "已知的一行或一列": "Given row or column",
  // two_way end
};

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st. */
function englishOrdinal(value: string | number): string {
  const n = Number(value);
  if (!Number.isInteger(n)) return String(value);
  const tens = Math.abs(n) % 100, ones = Math.abs(n) % 10;
  return `${n}${tens >= 11 && tens <= 13 ? "th" : ones === 1 ? "st" : ones === 2 ? "nd" : ones === 3 ? "rd" : "th"}`;
}

/** The UI language a host's locale stands for: Chinese for `zh`, `zh-CN`, `zh-TW` …; English for any other. */
export function uiLocale(locale: string): UiLocale {
  return /^zh(?:-|$)/i.test(locale) ? "zh-CN" : "en-US";
}

/**
 * One of OLL's own UI words or templates in a language, with its `{name}` and `{name|ordinal}` filled from `values`.
 * Chinese is the source text itself; English is the catalog's, or the source text when the catalog has none. A value
 * that is not there (undefined or null) leaves its token. Never used on a lesson's own text.
 */
export function uiText(locale: string, source: string, values: Readonly<Record<string, string | number>> = {}): string {
  const message = uiLocale(locale) === "en-US" ? EN[source] ?? source : source;
  // `{n|ordinal}` writes a number as an English ordinal (1st, 2nd); only English templates use it.
  return message.replace(/\{(\w+)(\|ordinal)?\}/g, (token, name: string, ordinal?: string) =>
    values[name] == null ? token : ordinal ? englishOrdinal(values[name]!) : String(values[name]));
}

/** Explicit UI bindings only: authored lesson text is never translated here. */
class UiLocalization {
  locale: UiLocale = "zh-CN";
  bindings = new Map<Element, Map<string, () => void>>();
  pruning = false;
  pruneAfterRender(): void {
    if (this.pruning) return;
    this.pruning = true;
    queueMicrotask(() => {
      this.pruning = false;
      for (const element of this.bindings.keys()) if (!element.isConnected) this.bindings.delete(element);
    });
  }
  setLocale(locale: string): void {
    const next = uiLocale(locale);
    if (next === this.locale) return;
    this.locale = next;
    for (const [element, updates] of this.bindings) {
      if (!element.isConnected) this.bindings.delete(element);
      else for (const update of updates.values()) update();
    }
  }
}
const scopes = new WeakMap<Element, UiLocalization>();
const defaults = new WeakMap<Document, UiLocalization>();
function scope(parent: Element): UiLocalization {
  for (let node: Element | null = parent; node; node = node.parentElement) {
    const existing = scopes.get(node);
    if (existing) return existing;
  }
  let fallback = defaults.get(parent.ownerDocument);
  if (!fallback) { fallback = new UiLocalization(); defaults.set(parent.ownerDocument, fallback); }
  return fallback;
}
export function inheritUiLocale(element: Element, parent: Element): void { scopes.set(element, scope(parent)); }
export function setBoardUiLocale(root: Element, locale: string): void {
  let value = scopes.get(root);
  if (!value) { value = new UiLocalization(); scopes.set(root, value); }
  value.setLocale(locale);
}
export function boardUiLocale(root: Element): string { return scope(root).locale; }
export function disposeBoardUiLocale(root: Element): void { scopes.get(root)?.bindings.clear(); scopes.delete(root); }
export function ui(parent: Element, source: string, values: Readonly<Record<string, string | number>> = {}): string {
  return uiText(scope(parent).locale, source, values);
}
export function bindUi(parent: Element, element: Element, property: string, update: () => void): () => void {
  const localization = scope(parent);
  let updates = localization.bindings.get(element);
  if (!updates) { updates = new Map(); localization.bindings.set(element, updates); }
  updates.set(property, update);
  update();
  localization.pruneAfterRender();
  return () => {
    const current = localization.bindings.get(element);
    if (current?.get(property) !== update) return;
    current.delete(property);
    if (!current.size) localization.bindings.delete(element);
  };
}
