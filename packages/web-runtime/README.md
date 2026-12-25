# OLL Web Runtime

Browser-side reference Runtime for Canonical OLL. It combines the DOM-free Player Core with the reusable DOM/SVG infinite-board renderer that is exercised by the playback Harness.

## Public boundary

Production code imports the stable surface from `octos-lesson-language/web-runtime`:

```ts
import {
  BrowserLessonSession,
  LocalPlaybackStore,
  mountInfiniteBoard,
  parseCanonicalJsonl,
} from "octos-lesson-language/web-runtime";
import "octos-lesson-language/web-runtime/styles.css";

const events = parseCanonicalJsonl(source);
const mounted = mountInfiniteBoard(viewport, resolveImageAsset);
const session = new BrowserLessonSession(
  events,
  new LocalPlaybackStore(),
  `learn:${events[0].lesson_id}`,
);

const unsubscribe = session.subscribe(() => {
  mounted.view.render(session.projection.board, session.currentOperation);
});
```

For a lesson that is still arriving, start with the accepted `lesson.open`
prefix and enable incremental playback:

```ts
const session = new BrowserLessonSession(
  [openEvent],
  new LocalPlaybackStore(),
  `learn:${openEvent.lesson_id}`,
  { incremental: true },
);

session.play();
session.appendEvents(validatedStepEvents);
session.appendEvents([closeEvent]);
```

At the current end of an unclosed program the session reports `waiting`.
Appending an identical sequence is idempotent; gaps, conflicting retries and
events after `lesson.close` are rejected atomically.

The host owns the page, lesson acquisition, learner/session identity, errors, TTS, avatar, controls and product persistence policy. The Runtime owns deterministic playback, board layout, DOM/SVG rendering, camera behavior and incremental node updates. Image URLs and region metadata enter through `ImageAssetResolver`; the Runtime does not fetch private assets itself.

`mountInfiniteBoard()` creates only the internal board layers inside the supplied viewport. Host overlays such as narration, controls and the Octos avatar remain untouched. Call `mounted.destroy()` when unmounting the page.

The board exposes the integration boundary used by optional input layers:

- `getCameraState()` reads the camera actually visible during a transition.
- `getCameraSnapshot()` combines that camera with window-relative viewport bounds in CSS pixels and a `settled` flag.
- `subscribeCamera((camera, snapshot) => …)` replays the current view and shares one immutable snapshot across listeners for each frame. One-argument callbacks still receive the camera.
- `subscribeCameraSettled(snapshot => …)` reports completion once per move, including immediate moves. Subscribe before requesting a move. For an already mounted view, check `getCameraSnapshot().settled` as well. A paused glide waits for release. If a new move supersedes the old one, only the latest destination settles. Check the final position against the intended target before starting dependent work.
- `boardToViewport()` / `viewportToBoard()` convert stable board coordinates;
- `setInputOwner()` explicitly hands pointer/wheel input to the Runtime, ink, or a future course-object interaction;
- `isPanOverrideActive()` lets capture-phase input layers honor the space-pan override, and `abortActiveGesture()` stops an in-flight pan/pinch without changing ownership;
- `takePointer(event)` leaves one press to the board while an input layer owns the input, whatever the device, and `isGestureActive()` tells whether the board is being dragged or pinched.

The optional `octos-lesson-language/ink-runtime` uses only this public boundary. Do not statically import it on an ordinary lesson route; load its JavaScript and stylesheet when the learner enables writing.

Hosts with persistent overlays should call
`mounted.view.setViewportInsets({ top, right, bottom, left })`. Automatic
teaching focus is then composed inside the unobstructed rectangle instead of
the raw canvas viewport. The method also reframes the current teaching target,
so it can be called from a `ResizeObserver`.

Content a host lays out in screens of its own (the pages of a worksheet) needs
an exact move instead: `mounted.view.showWorldRect(rect)` centres exactly that
rectangle at the scale that fits it (or at `scale`), whatever the insets and
the automatic scale limits, from wherever the learner left the camera. Like
`focusWorldRect` it holds the camera from layout re-plans; the host asks again
when the viewport changes size.

## Stage presentation and spotlight

A board draws its cards in one of two presentations (`mounted.view.setPresentation()`):

- `"card"` (the default) draws each card in its frame with its kind in the corner, as an editor needs;
- `"stage"` draws a played lesson as one open board: no card frames, backgrounds, shadows or corner tags, and notes as marginal notes. Only paint changes. Every card keeps its border width and padding, so boxes, the layout, the camera and anything anchored to a card stay exactly where they are.

On a stage, `mounted.view.setSpotlight(session.spotlightTargets)` keeps the cards the lesson is about now at full strength. Other cards of the active region (`setActiveRegion()`) dim, and other regions recede further. With no active region (a host may clear it between Steps), the regions of the spotlit cards count as active. An empty list, a list with no card of the active region, or the card presentation dims nothing.

**Learner camera hold** (opt-in). `mounted.view.setLearnerHold(true)` lets the learner keep the camera: after a drag, the wheel, a pinch or a host `zoomBy`, teaching operations no longer move it until the host calls `releaseLearnerHold({ reframe: true, targets })` (for example from an always-visible "back to the lesson" control). `subscribeLearnerHold` tells the host when the hold starts and ends, and `isLearnerHeld()` reads it. Moving a number line, drawing, selecting or pressing without moving the board does not hold the camera. With `reframe`, the camera frames the lesson now: the latest teaching focus the hold kept from it, from where teaching left the camera, else that camera; when another lesson began meanwhile, `targets`, then the current operation, then the host's `fallbackRect`.

`session.spotlightTargets` is a function of the lesson and the playback position only, so playing to a point and seeking to it give the same set. It is every card the latest Beat begun has acted on so far: focused, written, revised, emphasised, connected, grouped, pointed at, or moved by an animated variable. Only applied operations count, never the next one. Each target resolves to the cards shown now.

The spotlight holds steady between Beats:
- The latest Beat keeps it through its end, the Step's commit and the next Step's opening, so the board does not flash to full strength between Steps.
- When none of its cards is on the board, the latest earlier Beat with a card on the board keeps it.
- It is empty before the first Beat and after `lesson.close`, until a Beat begins after the close.

A host clears it (passes `[]`) when it shows a finished course whole.

`mountWorldLayer(layer, { behind: true })` puts a host layer under the connections, groups and cards, for example a lesson zone drawn from `getRegionBoundsMap()`.

## Board navigation and gestures

Pointer input runs through a DOM-free gesture recognizer
(`BoardGestureRecognizer`, exported from this package), so the camera behaves
identically for mouse and touch:

- A single-pointer drag pans. A second touch starts pinch zoom without
  resetting the ongoing pan; pinch applies an incremental zoom factor anchored
  at the current midpoint (the midpoint's own motion keeps panning), and
  lifting one finger rebuilds the pan baseline from the remaining finger, so
  the camera never jumps. A third contact is ignored.
- Space+left-drag, right-drag and middle-drag pan in every tool mode,
  including while an ink tool owns primary input. The browser context menu is
  suppressed over the canvas so right-drag panning is uninterrupted.
- Mouse-wheel zoom keeps fixed ×1.1/×0.9 steps. Trackpad pinch (reported by
  browsers as ctrl+wheel) instead zooms smoothly, proportional to pinch
  velocity and anchored at the pointer.

While any gesture is active, new teaching-camera requests are deferred and
replayed once the last pointer lifts, so automatic camera moves never shift
pinch baselines mid-gesture. A press during a camera move takes the board where
it is seen; if it moves nothing, the camera move then goes on to its end. `setInputOwner()` away from the Runtime and
`abortActiveGesture()` both abort in-flight gestures immediately.

## Teaching clock

Continuous playback has one content-aware teaching pace; there is no separate
legacy or instant playback mode. The Runtime derives a minimum reading budget
for each narration from its CJK characters, Latin words, mathematical tokens,
punctuation and `delivery`. Visible board actions receive delays based on their
operation and content, and Beat/Step boundaries add short classroom pauses.
Board work performed during speech consumes the same narration budget, so the
two proceed in parallel instead of being timed twice. A host using generated
audio can select `narrationTiming: "external"`, call `startNarration(beatId)`
when playback really begins, and call `completeNarration(beatId)` when it ends.
This keeps `during_speech` animation behind the real audio-start boundary.

The stage clock (North Star M2) is read from `session.stagePosition`:
`seekGeneration`, `phaseMs`, `speechOffsetMs`, `speechDone`, `timing`. Its
contract with an external-timing host:

- **After a pause mid-speech** (anywhere from the speech phase's start to
  `narration.end`), `play()` holds everything where it stands until the host
  calls `startNarration` again. Before, it went on at once. If no clip will
  start (audio off or failed), the host calls `completeNarration` instead.
  Every host that restarts its clip on resume already does one of these.
- **`startNarration(beatId, epoch, { generation, offsetMs })`**: give the
  `seekGeneration` the clip was started for, and where it actually started.
  A clip that cannot start part way reports `offsetMs: 0`, and the speech
  phase's actions start again with it. Leaving out `offsetMs` goes on from
  where the stage stands. `completeNarration(beatId, epoch, generation)`
  takes the generation too. A start or completion of an earlier generation
  is refused.
- **A pause is a new playback request**: `seekGeneration` changes, so a
  clip's start or end that arrives after the pause (a late decode) is
  refused. Read the generation again when the clip is started for the
  resume. Before the speech phase (its clip started within the lead-in after
  `narration.begin`), a pause also withdraws the start: the phase waits for
  the new clip. While paused, a start that would rewind the board is ignored.
- **A clip that starts within the lead-in** after `narration.begin` starts
  the speech phase at once, so the phase's time is the clip's from its first
  sound.
- **`attachMediaClock(beatId, generation, clock)`**, before reporting the
  start: while the clip plays, its position is the stage's time. The stage
  reads the clock and never moves the audio. Over a clip longer than its
  actions, ordinary actions spread over it; demonstrations and animations
  keep their length and may run past the voice.
- **`seekStage(beatId, phase, phaseMs)`** shows a phase part way in, as a new
  playback request. Within the current speech phase, it keeps the learner's
  changes, each at the operation it followed and at its moment in the phase
  (`phase_ms`).
- **Checkpoints** keep what is left of the current wait and whether the
  Beat's clip has ended: after a reload, a finished clip is neither played
  nor waited for again.

`pause()` preserves the remaining wait, `setSpeed()` rescales it, and manual
`step()` / `advanceBeat()` deliberately skip it. A host restoring a completed
lesson for review should advance the session to the available end without
calling `play()`. The Runtime aligns the start and end boundaries but does not
attempt word-level audio synchronization.

A lesson's demonstration on a tap card has its own pace (owner, 2026-11-27):
one card action at a time, each `DEMONSTRATION_STEP_MS` (2 s) of motion and
`DEMONSTRATION_HOLD_MS` (0.6 s) held, and the lesson goes on after the last.
The Runtime sets the card's demonstration field one action at a time
(`CardDemonstration.stepValues`), and a lesson's own tap on the mat or the chart
takes one such slot. The speed divides both; a host that calls `setSpeed()`
should also call `InfiniteBoardView.setPlaybackSpeed()` with the same value, so
the card's motion fits the slot. With `reducedMotion` the card changes at once;
when a host leaves the option unset, a demonstration follows the page's
`prefers-reduced-motion`.

## Student variable operations

`setVariable()` remains a host/programmatic update and does not pretend to be
a learner action. For a real slider or geometry gesture, use one shared flow:

1. `beginStudentVariableOperation()` captures the value before the gesture;
2. `updateStudentVariableOperation()` updates the board as often as needed;
3. `commitStudentVariableOperation()` stores one semantic `variable_change`.

The stored operation records the variable, before/after values, control source
and input method. `studentOperations` returns completed operations in sequence.
`LocalPlaybackStore` persists this log separately from the playback checkpoint,
so course replay does not erase learner history and a repeated operation ID is
deduplicated. Pointer samples themselves are never stored.

The same log also stores two non-variable learner actions. `ink_selection`
records only an immutable source reference (document/version/bounds/checksum),
not a second copy of the ink SVG. `scene3d_view` records the camera before and
after one orbit, zoom burst, preset, or reset gesture. Pointer-move and wheel
samples are rendered live but collapsed into one completed operation. Restoring
a session reapplies the most recent view for each 3D node.

## Basic 3D scenes

`scene3d` nodes render safe declarative boxes, spheres, cylinders, cones,
sampled `z=f(x,y)` surfaces, sampled implicit `F(x,y,z)=level` surfaces, axes,
and axis-aligned section planes. Plot curves also support locally sampled
implicit `F(x,y)=level` contours when a relation is not a single-valued
`y=f(x)`. A section
can explicitly target scene objects and render their geometric intersection;
solid intersections are filled loops and surface intersections are curves. The node
contains mathematical objects and an initial camera; learner orbit/zoom changes
only the stored view and never rewrites the node. The board provides isometric,
front, top, and reset controls. Surface expressions use the same restricted
math evaluator as Geometry and Plot, and section values can bind to Lesson
variables. Declarative point, edge, and face highlights make spatial evidence
addressable without arbitrary meshes. Every scene also carries a required
static fallback description, which the board shows if interactive rendering
cannot start.

## After-lesson student tasks

Validated `lesson.tasks` become available only after playback reaches
`lesson.close`. `studentTasks` exposes the current prompt, attempt count, hint,
and completion state. A committed slider, geometry-point, or allowed 3D-view
operation is judged
against only the first unfinished task; the gesture that completes one task is
not reused as an answer to the next task. Tasks that name a practice queue
(`availability.queue`, decision 0038) are ordered within their queue only: each
queue's first unfinished task is open, and an operation is an attempt at one
open task at most (the first, in lesson order, that accepts it). A held-back
answer (`component_answer`, decision 0044) is submitted with
`submitStudentAnswer` like a numeric answer; while it is open its card is fixed
(every control `disabled`, masked readouts `valueText: "?"`, taps inert) and the
answer once right switches the card's value back on. Write `completion.label`
beside the box, localized like control words.

Use `requestStudentTaskHint(taskId)` to reveal the next planned hint and
`retryStudentTask(taskId)` to restore the task variables to their initial
values. Task progress is stored separately from playback checkpoints and
student-operation history, so refresh restores all three without conflating
them.

## Testing API

`octos-lesson-language/web-runtime/testing` exports the real-Chrome teaching Observer and gates. It is intentionally separate from the production surface.

```bash
npm run test:web-runtime
npm run teaching:observe:geometry
```

## Current boundary

The v0.1 Runtime accepts complete Canonical programs and validated incremental
prefixes. The host still owns Authoring validation/normalization, transport and
the decision to append `lesson.close`; the Runtime does not execute partial JSON
tokens or unvalidated model output.
