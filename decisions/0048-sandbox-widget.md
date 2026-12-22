# 0048：沙盒小页面（sandbox_widget）

状态：Proposed（草稿）。这一条只含 OLL 的部分（核心、检查器、web-runtime 的卡片）。宿主接入和生成端是后面的事。

## 背景

很多值得看、值得动手试的画面没有现成的卡片：串联电路、割线怎样变成切线、细胞里有什么。每一种都做成组件（0032）要等很久。让模型为这一节课写一个小页面可以马上有画面，但这个页面是不可信的代码：它可能联网、读宿主的数据、把页面卡死，也可能自己计时，于是暂停和拖动进度都管不住它。

## 决定

### 1. 只用来看和试

- 新的节点种类 `sandbox_widget`。它**从不用于练习和评分**：程序没有办法知道它画得对不对。任何任务的锚点、操作或完成条件指向它，校验都拒绝。没有评分的思考题（`reflections`）可以放在它旁边。
- 页面发给白板的消息只有“准备好了”和“出错了”两种，没有答案，也没有数值。学生在里面做的事不记入操作日志。
- 任何失败都退回文字：标题，加上每个状态的一句话。卡片大小不变，课继续讲。

### 2. 内容

```json
{"do": "write", "as": "w", "kind": "sandbox_widget", "role": "main_visual", "place": {"relation": "new_region"},
 "content": {"title": "Two lamps in series", "html": "…",
   "states": [{"name": "open", "shows": "The switch is open: no current flows."}, {"name": "closed", "shows": "…"}],
   "state": "open"}}
{"do": "set", "target": "w.state", "value": "closed", "duration_intent": "extended"}
```

- `title` 最多 80 字；`html` 按 UTF-8 最多 32,768 字节，不许写 CSP（由播放器写）；`states` 2–5 个，`name` 是小写字母、数字和下划线（最多 32），`shows` 是一行话（最多 80 字）；`state` 是现在的状态；`progress` 0–1，可以不写（规范化补 1）。
- 课只能用 `set` 改 `<别名>.state`。卡片不能 `revise`。事件层（canonical）用同样的规则再查一遍。
- 执行特性 `node:sandbox_widget`，player 0.33.0。更早的播放器会拒绝整节课，而不是漏掉这张卡片。

### 3. 时间归白板

- 页面没有自己的时钟，只按收到的 `{type: "oll:state", v: 1, seq, state, progress}` 画图。`set` 播放时 `progress` 从 0 到 1，走的是舞台时钟（和组件的 `set` 是同一条路）：暂停就停住，向前或向后拖动、重新打开，同一时刻得到同样的 `state` 和 `progress`。减少动态效果时直接到 1。
- 页面回 `{type: "oll:ready", v: 1}` 或 `{type: "oll:error", v: 1, message}`。每一帧最多发一条，只发最新的；状态和进度没变就不发，所以暂停时什么也不发。“准备好了”只回应一次，不然页面可以靠一问一答给自己造一个时钟。

### 4. 静态检查

`octos-lesson-language/core/sandbox-widget-check` 的 `checkSandboxWidget(content)` 返回 `{rule, message, line}` 列表，空列表才可以运行。脚本用 acorn（ECMAScript 2022）解析，标记用 parse5 按浏览器的读法解析，都不是在源码上套正则。样式表是例外：先去掉注释和字符串，再按名字查，样式里不许有转义。

- **循环**：只许计数的 `for`（`let` 计数器、往终点走的固定步长、循环体里不改计数器、最多 10,000 次）和 `for...of`（循环中列表不能变长）。终点是数、常量、列表长度或 `Math.min(值, 上限)`。拒绝 `while`、`do`、`for(;;)`、`for...in`。
- **递归**：按调用图查，包括经过别的函数、对象方法和别名的。看不清调用的是谁（参数里的函数、按下标取的函数、`call`/`bind`、类、getter）就拒绝。
- **工作量**：沿循环和调用估算，白板或学生每触发一次最多约 200,000 步。
- **名字**：只许用名单里的全局名。计时器、`requestAnimationFrame`、`Date`、`Promise`、`Math.random`、Worker、WebRTC、网络、`eval`、`innerHTML` 都有各自的说明；其他不认识的名字一律拒绝。
- **标记和样式**：元素用允许名单；没有嵌套的框架、外部地址、`on…` 属性、CSS 动画和过渡；没有比 Chromium 101 新的语法、方法和样式。
- 至少两个状态在页面里都没有出现时拒绝（它们会画成一样）。

这不是停机证明，估算里列表按 64 个算；它防的是写错，也抬高故意写坏的成本。真正的墙是下一节。

### 5. 墙

- `<iframe sandbox="allow-scripts" srcdoc>`：没有 `allow-same-origin`，所以来源是 `null`，读不到宿主的页面、存储和 cookie。
- 播放器写的 CSP：`default-src 'none'`，只放行页面自己的内联脚本和样式。
- 播放器的前导脚本先于页面运行：报告没有捕获的错误，拿掉时钟、Worker、网络和 WebRTC，把脚本能建的元素和属性限制在同一份名单里，关掉所有动画和过渡。
- 白板只认自己这个框架的 `event.source`、来源 `null` 和形状完全相符的消息。
- 卡片**在运行之前自己再跑一遍检查**，不管页面是谁写的、存在哪里。检查器和两个解析器在第一次遇到这种卡片时才加载。
- 1.5 秒没有准备好、报错、检查不过、框架第二次加载，都退回文字。

### 6. 宿主要做的

- **默认关闭。** 宿主调用 `view.setSandboxWidgetsEnabled(true)` 才运行页面，否则卡片只有文字。升级 OLL 不会让任何宿主开始运行页面。
- 宿主页面自己的 CSP 要有 `frame-src 'none'`：页面里的策略挡不住页面把自己导航到别处，`srcdoc` 不受这一条影响。
- 宿主不能把特权的原生接口给框架。安卓 WebView 的 `addJavascriptInterface` 会给每一个框架，所以在原生动作改成按来源和 `isMainFrame` 检查的 `WebMessageListener`（或者换成没有接口的 WebView）以前，安卓保持关闭。
- 宿主要用明确的能力信号告诉生成端它能运行这种卡片，不要借用组件的评分表。

### 7. 学生怎么试

- 平时框架上盖一层透明的罩子，拖动、缩放和书写都归白板。按“试一试”罩子拿开，这时才给卡片加上 `data-oll-board-input="ignore"` 和 `data-oll-ink-input="ignore"`；按“完成”盖回去，并把课的状态重新发一次。课换到下一个状态时也自动盖回去。
- 白板重画时只更新状态，从不重建或移动框架（移动会让页面从头开始）。

## 已知的限制

- 框架里真有死循环时，宿主页面也会卡住（同一个进程时）。静态检查是唯一的防线。
- OLL 不能判断画面在科学上对不对。这由生成端的提示和人工检查负责，并且正因为如此它不能用于练习。
- 只在桌面 Chromium 上测过，包括 101 版。没有在真的安卓 WebView 上测过。
