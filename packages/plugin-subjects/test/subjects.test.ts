import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MATH_COMPONENT_LINES } from "../../plugin-math/src/index.js";
import { PHYSICS_COMPONENT_LINES } from "../../plugin-physics/src/index.js";
import { SHARED_COMPONENT_LINES } from "../../plugin-shared/src/index.js";
import {
  COMPONENT_IDS,
  COMPONENT_LINES,
  COMPONENT_NONE_LINE,
  COMPONENT_QUESTION_NAME,
  SUBJECT_PLUGINS,
  componentQuestion,
  selectSubjectPlugins,
  subjectDescription,
  subjectQuestion,
} from "../src/index.js";

test("the five subject plugins are listed in a fixed order with their subject lines", () => {
  assert.deepEqual(SUBJECT_PLUGINS.map((plugin) => plugin.manifest.id), ["math", "physics", "chemistry", "biology", "earth_space"]);
  for (const plugin of SUBJECT_PLUGINS) assert.deepEqual(plugin.manifest.depends, { shared: "0.4.0" });
  assert.match(subjectDescription("earth_space", "zh-CN")!, /水循环/);
  assert.match(subjectDescription("biology", "en-US")!, /cells/);
  assert.match(subjectDescription("chemistry", "fr-FR")!, /Chemistry/);
  assert.equal(subjectDescription("shared", "en-US"), undefined);
  assert.equal(subjectDescription("history", "en-US"), undefined);
});


test("the Jev subject question offers the plugins' subject lines plus none and unclear", () => {
  const question = subjectQuestion(["math", "physics", "earth_space", "shared"], "en-US");
  assert.deepEqual(Object.keys(question.criteria), ["math", "physics", "earth_space", "none", "unclear"]);
  assert.match(question.criteria.earth_space!, /water cycle/);
});

test("plugins are selected from Jev's probabilities with T1 0.6 and T2 0.05", () => {
  const installed = ["math", "physics", "chemistry", "biology", "earth_space", "shared"];
  assert.deepEqual(selectSubjectPlugins({ math: 0.9, physics: 0.04, none: 0.06 }, installed), { plugins: ["math"], confidence: 0.9 });
  assert.deepEqual(selectSubjectPlugins({ physics: 0.7, math: 0.25, unclear: 0.05 }, installed)?.plugins, ["physics", "math"]);
  assert.deepEqual(selectSubjectPlugins({ none: 0.8, math: 0.1 }, installed)?.plugins, ["shared"]);
  assert.equal(selectSubjectPlugins({ math: 0.5, physics: 0.4 }, installed), undefined);
  assert.equal(selectSubjectPlugins({ unclear: 0.7, math: 0.2 }, installed), undefined);
  assert.equal(selectSubjectPlugins({ biology: 0.9 }, ["math", "physics", "shared"]), undefined);
  assert.equal(selectSubjectPlugins(undefined, installed), undefined);
});

test("the Jev component question is the 2026-11-28 probe's question plus the figure's line, its two components' lines, the bar chart's, the data-chart family's, counters and groups', the tape family's, the fraction models', the number line family's and the clocks, time lines and coins', less the retired fraction model's and the two retired number lines', key for key and byte for byte", () => {
  const question = componentQuestion("en-US");
  assert.equal(COMPONENT_QUESTION_NAME, "component");
  assert.deepEqual(Object.keys(question.criteria), [
    "function_plot", "unit_circle_projection", "circle_polygon_bounds", "circle_and_arc", "spring_and_mass",
    "function_surface_with_section", "implicit_surface_with_section", "coordinate_circle", "rectangle_unit_square_array",
    "geometric_rearrangement", "circle_area_rearrangement", "process_diagram",
    "number_line_solution", "number_line_rounding", "number_line_steps", "solid_3d", "base_ten_trade", "place_value_chart",
    "constant_speed_motion", "place_value_trade", "make_ten", "place_value_times_ten", "place_value_compare",
    "figure", "right_triangle_leg", "point_mirror_in_axis", "bar_chart", "dot_plot", "line_graph", "scatter_plot", "picture_graph",
    "ten_frame", "part_whole", "equal_groups", "share", "compare_bars", "unit_bars", "ratio_table",
    "fraction_parts", "fraction_strips", "hundred_grid", "number_line_skips", "number_line_points", "number_line_names", "clock", "clock_duration", "coins", "ruler", "scale_reading", "protractor", "area_model", "fraction_product", "algebra_tiles", "balance", "chance", "sample_space", "venn", "two_way", "none",
  ]);
  assert.equal(question.type, "choice");
  assert.equal(question.instructions, "Which interactive component best helps teach this request? Choose none when no component fits.");
  assert.equal(question.criteria.none, "No interactive component fits this request: it needs a plain explanation, or a picture none of the other choices draws.");
  assert.equal(COMPONENT_NONE_LINE, question.criteria.none);
  // The probe's question object (raw/probe.mjs over lines.json), serialized: any edit to a line, the order, the
  // instructions or `none` changes this digest, and the probe no longer measures what hosts ask. The 2026-11-28 probe's
  // was 5495 characters (sha256 73e0b08e…369d; regenerated from its lines.json). This one adds the figure's line
  // (decision 0030), measured against that question on the probe's 47 confirm cases on 2026-12-01 (Learn
  // docs/INSTRUMENT_PLAN.md section 7 step 3; evidence in the handoff folder's jev-components/figure-line-2026-12-01):
  // 5702 characters (sha256 63cfe127…9769). This one adds the lines of the two components built on the figure
  // (right_triangle_leg, point_mirror_in_axis; owner, 2026-12-04): 6090 characters (sha256 bc10e666…594a). This one
  // adds the route B bar chart's line (decision 0032 amendment 3; owner, 2026-12-06): 6288 characters (sha256
  // 32c0d251…98b0). This one adds the data-chart family's four lines after it (Phase 2B-1: dot_plot, line_graph,
  // scatter_plot, picture_graph), to be measured the same way before hosts take it; picture_graph's key is described
  // without a list (any whole number from 1 to 100, decision 0034 修订 1): 7105 characters (sha256 484756f4…6686). This
  // one adds counters and groups' four lines after it (decision 0035 §8: ten_frame, part_whole, equal_groups, share),
  // as decision 0035 §8 writes them (the three long ones shortened under the 200 cap): 7934 characters (sha256
  // 023ed3cc…0201). This one changes only equal_groups' line, after the Jev check (owner, decision 0035 §8): "skip
  // counting by the group size" drew a count-by-fifths question (0.38/0.27, above the 0.12 floor, where the number line
  // is the fit); it now says "counting the counters group by group": 7939 characters (sha256 3385d9f4…8246). This one
  // adds the tape family's three lines after it (decision 0036 §10: compare_bars, unit_bars, ratio_table) and rewords
  // part_whole's in its place to name the bar, as decision 0036 §10 writes them; measured by the Jev check before
  // hosts take it (paid, the owner's go-ahead first): 8547 characters (sha256 7d7792bf…b0a7). This one drops the
  // retired fraction model's line (decision 0037 §1, §10: the first line taken out, so every later line moves up one
  // place) and adds the three fraction models' lines after every other (fraction_parts, fraction_strips, hundred_grid);
  // measured by the Jev check before hosts take it (paid, the owner's go-ahead first): 8960 characters (sha256
  // 09ed3867…4f46). This one drops the two retired number lines (decision 0039 §1, §12: number_line and
  // number_line_compare, so every later line moves up two places), widens number_line_steps' line in its place to one
  // jump, and adds the number line family's three lines after every other (number_line_skips, number_line_points,
  // number_line_names); measured by the Jev check before hosts take it (paid, the owner's go-ahead first): 9199
  // characters (sha256 7adfe71b…135e). This one adds the clocks, time lines and coins' three lines after every other
  // (decision 0040 §10: clock, time_line, coins); measured by the Jev check before hosts take it (paid, the owner's
  // go-ahead first): 9784 characters (sha256 00d0bf70…b430). This one rewords time_line's line in its place so it does
  // not say "time line" (owner, 2026-12-11: Jev led history-year questions with it); re-measured by a Jev check of its
  // own before hosts take it. This one names math/time_line@1's line clock_duration, worded "A day's clock times …"
  // (owner, 2026-12-11, after the name test); re-measured by the confirming Jev check before hosts take it: 9802
  // characters (sha256 9d0632d0…9e5f). This one adds the measuring tools' lines after every other (decision 0041 §10);
  // measured by the Jev check (10401 characters, sha256 c4f7b178…4a34). This one rewords the three after that check
  // (decision 0041 §19, owner 2026-12-11: the scale line drew pan-balance questions); re-measured by the confirming
  // Jev check before hosts take it (paid, the owner's go-ahead given). This one adds the algebra and area lines after
  // every other (decision 0042 §11); measured by the Jev check (11166 characters, sha256 afdfb995…79be). This one rewords
  // area_model's and algebra_tiles' after that check (owner 2026-12-12: tile products went to algebra_tiles); re-measured by
  // a confirming Jev check before hosts take it (paid, the owner's go-ahead first): 11212 characters (sha256 915e7c1b…40e9f0).
  // This one adds the probability and sets lines after every other (decision 0043 §10); to be measured by the Jev check
  // before hosts take it (paid, the owner's go-ahead first): 11852 characters (sha256 e042558a…48c9c8). Measured by that
  // check (2026-12-14); this one rewords venn's (owner 2026-12-14: up to twenty given items, no primes: the primes question
  // drew it); to be re-measured by a Jev check (paid, the owner's go-ahead first): 11862 characters (sha256 afcb68d7…9456c).
  const json = JSON.stringify(question);
  assert.equal(json.length, 11862);
  assert.equal(createHash("sha256").update(json).digest("hex"), "afcb68d7e0e2ec2cdb42ada26112fc749d24bc53fb6e35143c2a6f5ff039456c");
});

test("the component question is the same for every lesson language: the lines stay English", () => {
  assert.deepEqual(componentQuestion("zh-CN"), componentQuestion("en-US"));
  assert.deepEqual(componentQuestion("fr-FR"), componentQuestion("en-US"));
});

test("each component line is owned by exactly one plugin, and every owned line is asked", () => {
  const owned = [MATH_COMPONENT_LINES, PHYSICS_COMPONENT_LINES, SHARED_COMPONENT_LINES].flatMap((lines) => Object.keys(lines));
  assert.equal(new Set(owned).size, owned.length);
  assert.deepEqual([...owned].sort(), [...COMPONENT_IDS].sort());
  assert.deepEqual(Object.keys(PHYSICS_COMPONENT_LINES), ["spring_and_mass", "constant_speed_motion"]);
  assert.deepEqual(Object.keys(MATH_COMPONENT_LINES).slice(-27), ["ten_frame", "part_whole", "equal_groups", "share", "compare_bars", "unit_bars", "ratio_table", "fraction_parts", "fraction_strips", "hundred_grid", "number_line_skips", "number_line_points", "number_line_names", "clock", "clock_duration", "coins", "ruler", "scale_reading", "protractor", "area_model", "fraction_product", "algebra_tiles", "balance", "chance", "sample_space", "venn", "two_way"]);
  assert.ok(!("fraction_model" in MATH_COMPONENT_LINES), "the retired fraction model is not asked (decision 0037 §1)");
  for (const retired of ["number_line", "number_line_compare"]) assert.ok(!(retired in MATH_COMPONENT_LINES) && !(COMPONENT_IDS as readonly string[]).includes(retired), `${retired} is not asked (decision 0039 §12)`);
  assert.equal(COMPONENT_IDS.indexOf("number_line_steps"), COMPONENT_IDS.indexOf("number_line_solution") + 2, "number_line_steps keeps its place among the number lines");
  assert.deepEqual(COMPONENT_IDS.slice(-27), ["ten_frame", "part_whole", "equal_groups", "share", "compare_bars", "unit_bars", "ratio_table", "fraction_parts", "fraction_strips", "hundred_grid", "number_line_skips", "number_line_points", "number_line_names", "clock", "clock_duration", "coins", "ruler", "scale_reading", "protractor", "area_model", "fraction_product", "algebra_tiles", "balance", "chance", "sample_space", "venn", "two_way"], "after every earlier line");
  assert.deepEqual(Object.keys(SHARED_COMPONENT_LINES), ["process_diagram", "bar_chart", "dot_plot", "line_graph", "scatter_plot", "picture_graph"]);
  for (const id of COMPONENT_IDS) {
    assert.ok(COMPONENT_LINES[id]!.length <= 200, `${id} line is at most 200 characters`);
    assert.doesNotMatch(COMPONENT_LINES[id]!, /\bslider\b|\bbutton\b|\btap\b/i, `${id} line names no control`);
  }
});
