# OLL Authoring Profile v0.1

状态：Exploration Draft
日期：2026-07-27

## 1. 目的

Authoring Profile 是提供给大模型的 OLL 创作形式。它只要求模型描述课程语义，不要求模型完成宿主可以确定性生成的记账工作。

Normalizer 将合法 Authoring Lesson 转换为 Canonical Lesson Events；前端 Runtime 不直接执行 Authoring Profile。

## 2. 模型负责与不负责

模型负责：

- Lesson 标题、目标和教学策略；
- Step、Beat 和讲述；
- 写、修订、强调、连接、分组、聚焦和教师动作；
- 白板内容、语义角色和相对位置；
- 对当前 Board Context 中允许引用内容的正确使用。

模型不负责：

- `lesson_id`、`board_id` 和 revision；
- 全局 node、action、step 和 beat ID；
- sequence 和幂等键；
- 绝对坐标、像素尺寸和动画毫秒；
- 持久化和资源权限；
- 修改 Learner Profile。

## 3. 顶层结构

```json
{
  "dsl": "octos.lesson",
  "version": "0.1",
  "profile": "authoring",
  "lesson": {
    "mode": "explain",
    "language": "zh-CN",
    "title": "课程标题",
    "goals": ["课程目标"]
  },
  "steps": [],
  "close": {
    "summary": "本轮完成了什么",
    "focus": ["summary-group"]
  }
}
```

v0.1 `mode` 固定为 `explain`，不能输出等待学生回答的控制动作。

`close.summary` 是结束语义摘要；`close.focus` 不是摘要文字列表，而是结束时保留在视觉焦点中的、已经创建的 node/group/connection 局部别名列表。通常先创建一个总结 group，再在 `close.focus` 中引用它。

## 4. 局部别名

`key`、`as` 和引用使用 Lesson 内局部别名：

```text
^[a-z][a-z0-9-]{0,63}$
```

引用节点使用别名，引用可寻址片段使用 `node#fragment`：

```text
original
original#linear
parabola#vertex
```

别名必须先定义后引用。Normalizer 将它们转换成稳定 Canonical ID。

以下内容项都可以通过 `as` 成为 fragment：

```text
fragments, curves, points, guides, regions, elements, edges
```

因此可以引用 `source-image#midpoint-marks`、`clean-diagram#point-a`、`clean-diagram#side-ab` 或 `parabola#vertex`。diagram edge 的 `from`/`to` 和 region 的 `members` 必须引用同一 diagram 中已经声明的 element。

### 4.1 引用具有类型

局部别名不是可以互换的字符串。动作会创建三种对象：

| 创建动作 | 得到的类型 |
| --- | --- |
| `write as` | node；其可寻址内容为 node fragment |
| `connect as` | connection |
| `group as` | group |

使用引用时必须遵守：

| 字段 | 允许的引用类型 |
| --- | --- |
| `place.anchor` | node 或 group |
| `emphasize.target`、`point.target` | node、node fragment、connection 或 group |
| `group.members[]` | node 或 group |
| `focus.targets[]` | node、group 或 connection |
| `close.focus[]` | 已经创建的 node、group 或 connection |

因此 connection 和 group 都可以被强调、指向或聚焦。connection 不能作为布局 anchor 或 group member；需要在 connection 下方继续板书时，应锚定连接两端之一。

### 4.2 Session 资源先映射为局部 fragment

Session Context 中的 `asset_id` 和 `region_id` 是受控资源标识，不是白板局部别名，不能直接写进 `target`、`from`、`to`、`anchor`、`members` 或 `targets`。

先用 `write kind: image` 创建 node，并把需要使用的受控区域映射成局部 fragment：

```json
{
  "do": "write",
  "as": "source-image",
  "kind": "image",
  "role": "problem",
  "content": {
    "asset_id": "asset-geometry-001",
    "alt": "等腰三角形 ABC",
    "regions": [
      {
        "as": "point-a",
        "source_region": "asset-geometry-001#region-a",
        "label": "A",
        "confidence": "high"
      }
    ]
  },
  "place": {"relation": "new_region", "region_role": "lesson_origin"}
}
```

后续只引用 `source-image#point-a`。`source_region` 必须逐字来自 Session Context；模型不能自己发明区域，也不能输出像素坐标。

## 5. 课程结构

```json
{
  "key": "complete-square",
  "purpose": "解释为什么要加上并减去9",
  "beats": [
    {
      "key": "add-nine",
      "say": "为了构造完全平方，我们加上9，同时也减去9。",
      "delivery": "careful",
      "actions": []
    }
  ]
}
```

- `purpose` 是可审计的教学目标，不是思维链；
- `say` 应能直接用于 TTS；
- Beat 必须包含至少一个动作；例外：`learner_taught` 课中有 `say` 的 Beat 可以只有话（学生讲课时一句话一个 Beat）；
- `pace: "continuous"` 表示这个 Beat 紧接上一个 Beat，像同一段话的下一句：播放时不加教学 Beat 之间的停顿（能力 `beat-pace:continuous`，播放器 0.8.0）；
- 一轮必须完成用户请求范围，不以等待回答结束中间步骤。

### 5.1 数值变量和视图联动

需要让多个视图表示同一个变化量时，在 `lesson.variables` 声明一次变量：

```json
{
  "as": "theta",
  "initial": 0,
  "min": 0,
  "max": 6.283185307179586,
  "label": "旋转角 θ",
  "unit": "rad"
}
```

变量别名使用 `^[a-z][a-z0-9_]{0,63}$`，且不能使用 `sin`、`pi` 等保留数学名称。`unit` 只供显示，不会让 Runtime 自动换算。

需要让学生直接调整变量时，变量可以声明滑杆：

```json
"control": {"kind":"slider","step":0.01}
```

Geometry 和 Plot 节点可以用 `content.bindings` 把自己的数值字段绑定到变量：

```json
"bindings": [
  {"target": "point-p.x", "expression": "cos(theta)"},
  {"target": "point-p.y", "expression": "sin(theta)"}
]
```

`target` 是“同一节点中的 fragment 别名 + 数值属性”。当前 Geometry 支持 point 的 `x/y`、circle 的 `radius`、arc 的 `radius/start_angle/end_angle`；Plot 支持 point 的 `x/y` 和 guide 的 `value`。

表达式只允许数字、已声明变量、`pi/e`、算术运算和白名单数学函数。它不能引用另一个 binding 的结果，也不能执行脚本。每个被绑定字段仍要提供一个合法数值，作为 Authoring 结构和不支持动态能力的静态基线；Reference Reducer 会用变量初始值确定性覆盖它。

## 6. 动作

### `write`

创建新课堂对象：

```json
{
  "do": "write",
  "as": "vertex-form",
  "kind": "math",
  "role": "conclusion",
  "content": {
    "fragments": [
      {"as": "square", "latex": "(x+3)^2"},
      {"as": "shift", "latex": "-4"}
    ]
  },
  "place": {
    "relation": "below",
    "anchor": "original",
    "align": "start",
    "gap": "normal"
  }
}
```

### `revise`

显式修改已有节点，不能通过重复 `as` 覆盖。

### `emphasize`

```json
{"do": "emphasize", "target": "original#linear", "emphasis": "focus"}
```

目标可以是 node、node fragment 或 connection。例如几何辅助线由 `connect` 创建后，可以再次用其别名强调。

### `connect`

```json
{
  "do": "connect",
  "as": "formula-to-vertex",
  "from": "vertex-form#shift",
  "to": "parabola#vertex",
  "relation": "determines",
  "label": "顶点纵坐标"
}
```

### `mark` 和 `link`（决定 0046，player 0.31.0）

`mark` 在一个数学卡片的公式里圈出、划线或框出一段；`link` 用一条弧把两段（可以在两张卡片上）连起来。`text` 是这一段的 LaTeX，按公式的单元匹配，空格不算；`nth` 是第几次出现（默认 1）。`label` 最多 12 个字。两者都没有别名。

```json
{"do": "mark", "target": {"node": "step-3", "text": "\\lg 3", "nth": 2}, "style": "loop", "label": "约掉", "when": "after_speech"}
{"do": "link", "from": {"node": "fact-1", "text": "\\log_2 3"}, "to": {"node": "step-2", "text": "\\log_2 3"}, "when": "after_speech"}
```

目标卡片必须是这一课在这个动作播放之前已经写出、还显示着的数学卡片。按播放顺序算：先比 Beat，同一个 Beat 里按 `before_speech`、`during_speech`、`after_speech`，同一阶段里按动作的先后。所以同一个 Beat 里 `after_speech` 写出的卡片，要标它的 mark 也写 `after_speech`，放在写卡片的动作后面。`continues` 同样要指已经写出的那一行。公式里没有这一段（或公式不能切成单元），播放器就不画，不报错。

### 数学行的 `continues`（决定 0046）

数学卡片的 `write` 可以写 `continues: <前面一张数学卡片的别名>`：这一行写完后，播放器把它和那一行相比新出现的部分轻轻标亮。它不是摆放位置（`place.relation: "continues"` 管位置），两者互不影响。

```json
{"do": "write", "as": "step-3", "kind": "math", "role": "derivation", "content": {"latex": "mn = \\frac{\\lg 4}{\\lg 2} = 2"}, "place": {"relation": "below", "anchor": "step-2"}, "continues": "step-2"}
```

### `group`

```json
{
  "do": "group",
  "as": "derivation-group",
  "role": "derivation",
  "label": "配方过程",
  "members": ["original", "balanced-expression", "vertex-form"]
}
```

### `focus`

```json
{"do": "focus", "targets": ["lesson-map"], "intent": "lesson_overview"}
```

### `point` 与 `expression`

分别控制老师指向已存在内容和有限表情 token。它们不能承载唯一教学信息。

### `animate`

把一个已声明变量从当前值连续变化到目标值：

```json
{
  "do": "animate",
  "variable": "theta",
  "value": 6.283185307179586,
  "easing": "linear",
  "duration_intent": "extended"
}
```

`easing` 可选 `linear` 或 `ease_in_out`；`duration_intent` 可选 `brief`、`normal` 或 `extended`。两者缺省为 `linear` 和 `normal`。模型不能写动画毫秒、帧率或 CSS。Headless Reducer 直接得到动作终值，Web Runtime 负责中间帧、暂停恢复和降低动态效果。

## 7. 动作阶段

动作可以声明 `before_speech`、`during_speech` 或 `after_speech`；缺省为 `during_speech`。模型不能输出毫秒时间。

## 8. 相对位置

v0.1 关系：

```text
new_region, below, above, left_of, right_of, near, inside, overlay
```

除 `new_region` 外必须引用已经存在的 node 或 group 作为 anchor。模型不输出坐标。

## 9. 确定性规范化

给定相同 Authoring Lesson 和宿主字段：

```json
{
  "lessonId": "lesson-001",
  "boardId": "board-001",
  "baseRevision": 3,
  "regionIntent": "continue_topic"
}
```

Normalizer 必须产生相同 Canonical Events。Normalization 不改写教学内容，不自动补充缺失讲解，也不修复学科错误。

## 10. 学生讲课课程（执行版本 0.6）

学生讲课课程由宿主从孩子的逐卡录制确定性生成，不由模型生成（决定记录 0005–0008）。

- `lesson.mode: "learner_taught"`，并且必须带 `lesson.author`：`{"kind": "learner", "learner_ref": "learner:<不透明标识>", "presented_by": {"avatar_ref": "avatar:…", "voice_ref": "voice:…"}}`。`explain` 课程不能带 learner 作者。
- `write kind: "ink"`：`content` 为 `snapshot_id`、`sha256`、`alt`，可选 `replay`（`stroke_order` / `static`）、`shown_strokes`（只显示按书写顺序的前 N 笔；之后用 `revise` 同一快照、更大的 `shown_strokes` 显示更多笔，播放器只把新出现的笔画写出来，能力 `ink:shown-strokes`，播放器 0.8.0）与 `selections`（`[{"as", "selection_id", "label"}]`，成为可寻址 fragment）。快照必须出现在 Session Context 的 `ink_snapshots` 中且校验值一致。
- `place.relation: "annotates"`：笔迹标注附着在一张卡片上，`content.annotation` 给出它在锚点卡片上的相对位置（0–1）。
- `place.relation: "replaces"`：新卡片占用被替换卡片的位置，被替换卡片隐藏（“整理一下”）。
- `place.relation: "continues"`（播放器 0.9.0，决定记录 0011）：笔迹或数学卡片接着写在一张卡片上，`place.offset: {"x", "y"}` 是它离锚点卡片左上角的距离（白板单位，即孩子写下时的位置）。锚点与所有接着写的卡片组成一个整体，一起排版、共用一个外框；接着写的数学卡片（或替换接着写的笔迹的数学卡片）可以写 `align: "equals"`，让自己的“=”与块中上面最近一行数学的“=”对齐。能力 `placement:continues`。
- 笔迹 `content.drawn_size: {"width", "height"}`（播放器 0.9.0）：按写下时的大小显示（白板单位，超过 1200 宽时等比缩小），不再放进固定大小的卡片。能力 `ink:drawn-size`。
- `{"do": "hide", "target": "<卡片>"}`：隐藏孩子自己的整张卡片。擦除重写用 `revise` 指向新的快照。被隐藏或替换的卡片之后不能再被引用。
- `write.source`：`{"selection": "sel-…", "confirmed_by": "learner"}`，记录卡片由哪段笔迹选区派生。
- 以上笔迹、标注、替换、隐藏与来源只允许出现在 `learner_taught` 课程中。

`{"do": "view", "target": "<3D 场景>", "show": "<场景>#<高亮部件>"}` 或 `"preset": "front" | "top" | "side" | "isometric"`：把 3D 场景转到能看到某个高亮部件或某个预设视角，二者选一；不写相机数值。任何课程都可以使用。

## 11. 当前限制

学生笔迹不是 AI 生成课程（`explain`）的节点类型。模型可以在后续增强请求中收到宿主提供的只读 `source_id`，但不能输出“修改、规整、纠正、移动或删除原稿”的动作。所有建议和新图必须成为独立白板内容。

- `image`、`diagram` 和 `table` 已在几何示例中完成第一轮表达验证，但还没有前端视觉 Runtime 证明；
- `shape` 和复杂科学流程图仍待完整示例；
- 当前完整示例覆盖数学、几何图片和英语文本，尚未覆盖同板追问；
- 已开始模型可生成性评测；first-pass 结果必须与教学质量分开报告；
- Authoring Schema 仍可能过于冗长；
- 任何无法由真实课程解释的字段都应删除，而不是为了完整感保留。
- 数值变量、binding、变量动画和滑杆控制已经进入实现；直接拖动 Geometry 图元、循环动画和多变量时间线尚未进入当前合同。


## 选区辅助手写交付边界

选区辅助的 `board_writing` 是宿主能力协商后的独立 artifact，不是新的 OLL 作者动作。模型只给简短说明和另起一行的线性公式，宿主决定字体、轮廓、位置并调用受控追加入口。不得产生修改/删除学生笔迹的命令，也不把“整理成可绘图形式”当作已经要求绘图。学习证据需区分 student 与 ai 来源。
