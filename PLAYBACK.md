# OLL Headless Playback Profile

状态：Exploration Draft，面向 OLL v0.1 candidate。

## 1. 目的

Headless Playback 把 Canonical Events 编译为可逐步执行、可暂停、可恢复、可审计的课堂操作序列。它不依赖 DOM、Canvas、布局、动画、TTS 或网络，是前端 Learning Runtime 必须遵守的播放语义基准。

它回答的问题不是“最终白板能否归约”，而是：

- 板书是否按 Step → Beat → Phase → Action 渐进出现；
- narration 的开始和结束是否包围 `during_speech` 动作；
- 暂停和刷新后是否能从 checkpoint 恢复；
- 重复动作是否幂等；
- 每个可寻址动作执行时，其依赖是否已经存在；
- 完整播放的最终状态是否与批量 Reducer 完全一致。

## 2. 确定性操作序列

每个 Canonical Lesson 编译为以下操作：

```text
lesson.open
  step.begin
    beat.begin
      phase.begin(before_speech)
        action.apply*
      phase.end(before_speech)
      narration.begin?
      phase.begin(during_speech)
        action.apply*
      phase.end(during_speech)
      narration.end?
      phase.begin(after_speech)
        action.apply*
      phase.end(after_speech)
    beat.end
  step.commit
lesson.close
```

`during_speech` 只表示动作发生在 narration 区间内。v0.1 不规定动作对齐到哪个词，也不规定毫秒时间；这些属于宿主播放策略。

## 3. Projection

Player 在每个操作后产出 Playback Projection：

- `status`：`ready | playing | paused | completed`；
- `cursor` / `total_operations`；
- 当前 `step_id`、`beat_id`、`phase`；
- 当前 narration；
- 当前 Semantic BoardState。

Renderer 只能从 Projection 绘制当前课堂，不得提前读取未来动作并显示最终答案。

### 只计算当前事件流末尾的白板

从 `octos-lesson-language/player` 导入 `projectLessonEvents` 和 `HeadlessLessonPlayer`。完整课程可直接调用 `projectLessonEvents(events)`，未结束的事件流传入 `{ allowIncomplete: true }`。返回值为独立的 `SemanticBoardState`，与 `playAll()` 最后一帧的 `projection.board` 一致。

增量接收时保留同一个播放器。首批事件必须包含 `lesson.open`。

```ts
const player = new HeadlessLessonPlayer(firstBatch, { allowIncomplete: true });
const initial = player.projectRemaining();
player.appendEvents(nextBatch);
const updated = player.projectRemaining();
```

`projectRemaining()` 从当前游标执行到已接收事件的末尾，即使播放器处于暂停状态。成功后状态为 `waiting` 或 `completed`，失败则恢复原游标和白板。它保留已有的 `trace`，不为跳过的中间状态生成帧。需要逐帧回放时使用 `playAll()`。

## 4. Step commit 与 revision

Action 逐个改变中间 BoardState，但正式 `revision` 只在 `step.commit` 增加一次。暂停在 Step 中间时，checkpoint 会保存当前中间 Projection；恢复后继续剩余动作，不能重复已经应用的 action，也不能提前提交 Step。

## 5. Checkpoint

Checkpoint 至少包含：

- Playback Profile 版本；
- Canonical program fingerprint；
- lesson ID；
- 下一个 operation cursor；
- 完整 Playback Projection。

浏览器 Runtime 若正在播放 `lesson.variable.animate`，还必须保存当前变量值以及动画动作 ID、起点、终点和完成比例。该字段属于浏览器播放恢复信息，不改变 Canonical Lesson；Headless Player 可以忽略它。

浏览器 Runtime 的舞台时钟（North Star M2）另存 `stage`：当前 phase、phase 内已过时间、普通动作在语音片段上的展开倍数、当前 `during_speech` phase 开始时的 Projection 及该 phase 内学生的改动（各记在它发生的位置：之后的 operation 和语音 phase 内的时刻 `phase_ms`），以及刚应用的 operation 之后剩余的等待（`delay_ms`，页面不经暂停直接关闭时也保存）和本 Beat 语音片段是否已结束（`speech_done`：刷新后不再播放或等待该片段，也不会回退）；若组件卡片的 `lesson.parameter.set` 正在播放，还保存动作 ID、卡片、参数路径、解析出的起始参数、起点、终点、完成比例、缓动、时长意图和时长。恢复时该 set 必须正是刚应用的 operation、卡片仍在板上，否则丢弃并按结束值显示（与没有 `stage` 的旧 checkpoint 相同）。这些都是浏览器播放恢复信息，不改变 Canonical Lesson 或 checkpoint profile；Headless Player 忽略它们。

外部计时的语音（`narrationTiming: "external"`）在 `during_speech` 中途暂停时，声音随舞台一起停。继续播放时，一切保持原位，直到宿主用 `startNarration(beat, epoch, { generation, offsetMs })` 报告片段实际开始的位置。不能从中途开始的片段（原生音频、LiveKit）报告 0，该 phase 的动作随片段一起回到 0；未报告位置的宿主从舞台所在处继续；`completeNarration` 先到（音频关闭或失败）时同样从原处继续。暂停本身是一次新的播放请求（`seekGeneration` 改变），暂停前的片段开始或结束回调（迟到的解码）一律拒绝；若暂停发生在 phase 开始之前，已有的开始也作废，phase 等待新的片段。暂停期间，会导致回退的开始回调被忽略。片段在 `narration.begin` 之后的引导等待中就开始时，语音 phase 立即开始，phase 时间从片段的第一声算起。片段播放期间，舞台时间取自宿主提供的媒体时钟（只读，舞台从不移动音频；第一个可用读数之前不锚定）。回退后，学生的改动在它原来的时刻重新出现（触碰发生在 set 进行到 1.6 秒时，就在 1.6 秒时出现并结束该 set），不在 set 开始时出现。普通动作在较长的片段上展开；卡片演示的步长和动画的时长从不缩短，语音结束后画面可以继续。

恢复时 fingerprint、lesson ID 或 cursor 不匹配必须失败。为避免刷新后自动发声，未完成 checkpoint 恢复为 `paused`，宿主显式调用 `resume()` 后继续。

学生拖动公开变量控件属于宿主输入，不新增或重放 Canonical action。Runtime 先暂停并取消当前变量自动动画，再把学生选择的值写入 Projection 和 checkpoint。之后的 Canonical 变量动作仍可显式改变它。

学生笔迹不进入 Playback Projection 或 Canonical checkpoint。宿主先恢复课程播放器，再从独立 `InkDocumentStore` 验证 SHA-256 并恢复 SVG。课程重放、seek、reset 和模型动作都不能清空或改写该资源。

## 6. Conformance

一个实现合格需要满足：

1. Canonical event sequence 连续、lesson ID 一致、open/close 边界正确；
2. 每个 action 最多改变一次正式状态；
3. 任意 action 后快照都是合法中间状态；
4. 任意 checkpoint 恢复后得到与不中断播放相同的最终状态；
5. 完整播放结果与 `reduceCanonicalEvents()` 深度相等；
6. 未知 op、重复实体 ID、缺失引用、close 后事件必须明确失败；
7. narration/TTS 失败策略由宿主决定，但不得把课堂降级为聊天气泡。

## 7. 非目标

Headless Player 不负责：

- 像素布局和无限画布视口；
- 手写动画和插图渲染；
- TTS 供应商与音频缓冲；
- 模型生成、Skill 或 Session 持久化；
- 教学内容正确性评分。


## 独立笔迹回放与 AI 批注

AI 批注与学生笔迹属于同一个 Ink Editor 的独立资源，不进入 Canonical checkpoint。宿主回放临时使用新文档，结束后通过 `mergeSavedDocument` 合并旧笔迹和板书消费记录；不为 AI 另设隐藏层。恢复使用当前用户编辑结果，不依据 artifact 重建已经擦除或撤销的字。来源原稿删除不联动删除 AI 批注。
