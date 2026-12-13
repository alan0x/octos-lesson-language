/**
 * Every subject plugin's manifest and Jev subject line, by plugin ID. Hosts
 * build the Jev subject question from the plugins a lesson generator reports
 * as installed (P2); the shared plugin has no subject line because it is
 * always included. The Jev component question is assembled here too, from
 * the component lines each plugin owns (decision 0012 revision 1).
 */
import { MATH_COMPONENT_LINES, MATH_PLUGIN_MANIFEST, MATH_SUBJECT_DESCRIPTION } from "../../plugin-math/src/index.js";
import { PHYSICS_COMPONENT_LINES, PHYSICS_PLUGIN_MANIFEST, PHYSICS_SUBJECT_DESCRIPTION } from "../../plugin-physics/src/index.js";
import { SHARED_COMPONENT_LINES } from "../../plugin-shared/src/index.js";
import { CHEMISTRY_PLUGIN_MANIFEST, CHEMISTRY_SUBJECT_DESCRIPTION } from "../../plugin-chemistry/src/index.js";
import { BIOLOGY_PLUGIN_MANIFEST, BIOLOGY_SUBJECT_DESCRIPTION } from "../../plugin-biology/src/index.js";
import { EARTH_SPACE_PLUGIN_MANIFEST, EARTH_SPACE_SUBJECT_DESCRIPTION } from "../../plugin-earth-space/src/index.js";

export type SubjectLanguage = "zh-CN" | "en-US";

export interface SubjectPlugin {
  manifest: { id: string; version: string; depends: Readonly<Record<string, string>> };
  description: Readonly<Record<SubjectLanguage, string>>;
}

/** Subject plugins in a fixed order (decision S12). */
export const SUBJECT_PLUGINS: readonly SubjectPlugin[] = [
  { manifest: MATH_PLUGIN_MANIFEST, description: MATH_SUBJECT_DESCRIPTION },
  { manifest: PHYSICS_PLUGIN_MANIFEST, description: PHYSICS_SUBJECT_DESCRIPTION },
  { manifest: CHEMISTRY_PLUGIN_MANIFEST, description: CHEMISTRY_SUBJECT_DESCRIPTION },
  { manifest: BIOLOGY_PLUGIN_MANIFEST, description: BIOLOGY_SUBJECT_DESCRIPTION },
  { manifest: EARTH_SPACE_PLUGIN_MANIFEST, description: EARTH_SPACE_SUBJECT_DESCRIPTION },
];

/** The subject line of a plugin in a language (English for other languages); undefined for unknown IDs and shared. */
export function subjectDescription(id: string, language: string): string | undefined {
  const plugin = SUBJECT_PLUGINS.find((entry) => entry.manifest.id === id);
  if (!plugin) return undefined;
  return language.toLowerCase().startsWith("zh") ? plugin.description["zh-CN"] : plugin.description["en-US"];
}

/** Probability thresholds from the P0 baseline (70 of 78 lesson requests scoped correctly). */
export const SUBJECT_THRESHOLDS = { top: 0.6, second: 0.05 } as const;

/**
 * The Jev subject question (subject plan §5.2): the given plugins' subject
 * lines plus `none` (no installed subject applies) and `unclear` (cannot
 * tell). Plugins without a subject line, such as `shared`, are not choices.
 */
export function subjectQuestion(pluginIds: readonly string[], language: string) {
  const criteria: Record<string, string> = {};
  for (const id of pluginIds) {
    const description = subjectDescription(id, language);
    if (description) criteria[id] = description;
  }
  criteria.none = "不属于以上任何学科，例如历史、语言、文学、艺术或日常生活问题";
  criteria.unclear = "无法判断属于哪个学科，例如只说'这道题'而看不到题目内容";
  return {
    type: "choice" as const,
    instructions: "判断这个学习请求属于哪个学科。请求结合图片或 state.current_lesson 才能看懂时，按它们判断",
    criteria,
  };
}

export interface SubjectSelection {
  plugins: string[];
  confidence: number;
}

/**
 * Plugins from Jev's subject probabilities: the top subject at or above T1,
 * plus the second subject at or above T2; `none` at or above T1 selects the
 * shared tools alone. Below T1, or when `unclear` wins, nothing is selected.
 */
export function selectSubjectPlugins(
  probabilities: Readonly<Record<string, number>> | undefined,
  pluginIds: readonly string[],
  thresholds: { top: number; second: number } = SUBJECT_THRESHOLDS,
): SubjectSelection | undefined {
  if (!probabilities) return undefined;
  const ranked = Object.entries(probabilities)
    .filter(([, probability]) => typeof probability === "number" && Number.isFinite(probability))
    .sort(([, a], [, b]) => b - a);
  const top = ranked[0];
  if (!top || top[1] < thresholds.top || top[0] === "unclear") return undefined;
  if (top[0] === "none") return { plugins: ["shared"], confidence: top[1] };
  if (!pluginIds.includes(top[0])) return undefined;
  const second = ranked.slice(1).find(([id]) => pluginIds.includes(id) && id !== "none" && id !== "unclear");
  return { plugins: second && second[1] >= thresholds.second ? [top[0], second[0]] : [top[0]], confidence: top[1] };
}

/**
 * The components in the Jev component question, by Coach recipe ID, in Coach's
 * order (`OFFERED_RECIPES` with every trial recipe on, Coach f4935df). The Jev
 * probe of 2026-11-28 asked the first 26 in this order; the figure's (decision
 * 0030) follows them, measured against it on 2026-12-01; then the two components
 * built on the figure (2026-12-04), then the route B bar chart (2026-12-06), then the data-chart family (Phase 2B-1).
 * Each plugin owns its lines.
 */
export const COMPONENT_IDS = [
  "function_plot",
  "unit_circle_projection",
  "circle_polygon_bounds",
  "circle_and_arc",
  "spring_and_mass",
  "function_surface_with_section",
  "implicit_surface_with_section",
  "coordinate_circle",
  "rectangle_unit_square_array",
  "geometric_rearrangement",
  "circle_area_rearrangement",
  "process_diagram",
  // number_line and number_line_compare (decision 0013) are retired (decision 0039 §12): no longer asked; every later
  // line moves up two places.
  "number_line_solution",
  "number_line_rounding",
  "number_line_steps",
  "solid_3d",
  "base_ten_trade",
  "place_value_chart",
  "constant_speed_motion",
  // fraction_model (decision 0021) is retired (decision 0037 §1, §10): no longer asked, so it takes no fraction
  // question's score from fraction_parts; every later line moves up one place.
  "place_value_trade",
  "make_ten",
  "place_value_times_ten",
  "place_value_compare",
  // The figure (decision 0030), a Coach trial: last, so the earlier lines keep their order.
  "figure",
  // The two components built on the figure (owner, 2026-12-04): after it, so every earlier line keeps its place.
  "right_triangle_leg",
  "point_mirror_in_axis",
  // The route B bar chart (decision 0032 amendment 3; owner, 2026-12-06): last, so every earlier line keeps its place.
  "bar_chart",
  // The data-chart family (Phase 2B-1): after the bar chart, so every earlier line keeps its place.
  "dot_plot",
  "line_graph",
  "scatter_plot",
  "picture_graph",
  // Counters and groups (decision 0035 §8): after every earlier line, so none moves.
  "ten_frame",
  "part_whole",
  "equal_groups",
  "share",
  // Tape diagrams, bar models and ratio tables (decision 0036 §10): after every earlier line, so none moves.
  "compare_bars",
  "unit_bars",
  "ratio_table",
  // Fraction models (decision 0037 §10): after every earlier line.
  "fraction_parts",
  "fraction_strips",
  "hundred_grid",
  // The number line family (decision 0039 §12): after every earlier line. number_line_steps keeps its place above.
  "number_line_skips",
  "number_line_points",
  "number_line_names",
  // Clocks, time lines and coins (decision 0040 §10): after every earlier line.
  "clock",
  "clock_duration",
  "coins",
  // Measuring tools (decision 0041 §10): after every earlier line.
  "ruler",
  "scale_reading",
  "protractor",
  // Algebra and area (decision 0042 §11): after every earlier line.
  "area_model",
  "fraction_product",
  "algebra_tiles",
  "balance",
  // Probability and sets (decision 0043 §10): after every earlier line.
  "chance",
  "sample_space",
  "venn",
  "two_way",
] as const;

const PLUGIN_COMPONENT_LINES: Readonly<Record<string, string>> = {
  ...MATH_COMPONENT_LINES,
  ...PHYSICS_COMPONENT_LINES,
  ...SHARED_COMPONENT_LINES,
};

/** Each component's line, by Coach recipe ID, in `COMPONENT_IDS` order. */
export const COMPONENT_LINES: Readonly<Record<string, string>> = Object.fromEntries(
  COMPONENT_IDS.map((id) => {
    const line = PLUGIN_COMPONENT_LINES[id];
    if (!line) throw new Error(`no plugin has a component line for ${id}`);
    return [id, line];
  }),
);

/** The `none` choice: no component fits, so the lesson is written on the board. */
export const COMPONENT_NONE_LINE =
  "No interactive component fits this request: it needs a plain explanation, or a picture none of the other choices draws.";

/**
 * The Jev component question (decision 0012 revision 1; owner, 2026-11-28),
 * asked as `component` in the host's admission request: one choice over the
 * component lines plus `none`. The lines and instructions stay English for
 * every lesson language, because the probe measured Chinese requests with
 * English lines (Chinese single-need top 1: 39 of 41; top 2: 41 of 41).
 * Translating them would be a question the probe never measured.
 * Hosts send the answer's probabilities to Coach as they come.
 */
export function componentQuestion(language: string) {
  void language;
  return {
    type: "choice" as const,
    instructions: "Which interactive component best helps teach this request? Choose none when no component fits.",
    criteria: { ...COMPONENT_LINES, none: COMPONENT_NONE_LINE } as Record<string, string>,
  };
}

/** The name of the component question in a Jev request. */
export const COMPONENT_QUESTION_NAME = "component";
