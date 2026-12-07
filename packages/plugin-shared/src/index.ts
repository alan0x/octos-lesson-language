/**
 * The shared subject plugin's shared layer (decision 0012): tools every
 * subject uses. It is never a choice in the Jev subject question. Coach and
 * Studio both call these builders.
 */
import type { AuthoringAction, Placement } from "../../core/src/index.js";
import { buildDataChart } from "./data-chart-builder.js";

export * from "./data-chart.js";
export * from "./data-chart-plot.js";
export * from "./data-chart-builder.js";

export * from "./bar-chart-component.js";
export * from "./component-table.js";
export * from "./component-steps.js";
export * from "./line-graph-component.js";
export * from "./picture-graph-component.js";
export * from "./dot-plot-component.js";
export * from "./scatter-plot-component.js";

export const SHARED_PLUGIN_MANIFEST = {
  id: "shared",
  // 0.3.0: the bar chart component `shared/bar_chart@1`, run by the player (decision 0032). 0.4.0: the data-chart
  // family (Phase 2B-1): the line graph in the chart engine, parameters a component gains after its first version,
  // computed facts, and the Jev lines of the dot plot, picture graph, line graph and scatter plot.
  version: "0.4.0",
  depends: {},
  ollCore: ">=0.10.0",
} as const;

/**
 * The shared plugin's choices in the Jev component question (decision 0012 revision 1), by Coach recipe ID:
 * one line per component, opening with what the learner sees. English for every lesson language: the probe
 * measured Chinese requests with these English lines (2026-11-28). plugin-subjects puts them in Coach's order.
 */
export const SHARED_COMPONENT_LINES: Readonly<Record<string, string>> = {
  process_diagram: "A static flowchart of 2 to 8 ordered steps or stages, with no numbers or motion: the steps of a procedure, the stages of a cycle, or a sequence of events or ideas.",
  // The bar chart (decision 0032 amendment 3; owner, 2026-12-06): the line Coach's route B confirming run asked Jev with.
  // It names Jev's line `bar_chart`; Coach reads it as the route B component shared/bar_chart@1.
  bar_chart: "A bar chart of data the lesson gives: one bar for each category, with each bar's value, the mean or the median marked; the bars can appear one at a time, and a bar's value can change.",  // The data-chart family (Phase 2B-1): after the bar chart's line, so every earlier line keeps its place. Jev's names;
  // Coach reads each as its route B component (shared/dot_plot@1 and so on).
  dot_plot: "A dot plot (line plot) of measurements the lesson gives: a dot for each value, stacked on a number line, with the mean or the median marked; the dots can appear one at a time, and a value can change.",
  line_graph: "A line graph of values the lesson gives at named points in order, such as days or years, joined by straight lines; the points can appear one at a time, and a value can change.",
  scatter_plot: "A scatter plot of x-y pairs the lesson gives, with the line of best fit and its equation, or a line fitted by eye; the points can appear one at a time, and a point's y value can change.",
  picture_graph: "A picture graph of counts the lesson gives: a column of icons for each category, each icon standing for a stated number of items; the columns can appear one at a time, and a count can change.",
};

export interface BuiltRecipe {
  actions: AuthoringAction[];
  whole: string;
  /** Logical part name to OLL reference ("node" or "node#fragment"). */
  parts: Record<string, string>;
}

const pad = (index: number) => String(index).padStart(2, "0");

/** The element name of step `index` (1-based). */
export const processStepId = (index: number) => `step-${pad(index)}`;
/** The edge leading from step `index` to the next one (1-based). */
export const processEdgeId = (index: number) => `edge-${pad(index)}`;
/** The edge that closes a cycle, from the last step back to the first. */
export const PROCESS_CYCLE_EDGE_ID = "edge-close";

export interface ProcessDiagramInput {
  as: string;
  role: string;
  place: Placement | Record<string, unknown>;
  title?: string;
  /** Steps in order. `link` labels the edge arriving at this step. */
  steps: Array<{ label: string; link?: string }>;
  /** A cycle also joins the last step back to the first (with three or more steps). */
  shape?: "chain" | "cycle";
  /** Label for edges whose step has no `link`. */
  link_label?: string;
}

/** The diagram's content alone, for writing it or revising it after steps are added. */
export function processDiagramContent(input: Omit<ProcessDiagramInput, "as" | "role" | "place">): Record<string, unknown> {
  const { steps } = input;
  const elements = steps.map((step, index) => ({ as: processStepId(index + 1), label: step.label }));
  const edges: Array<Record<string, unknown>> = steps.slice(1).map((step, index) => {
    const label = step.link ?? input.link_label;
    return { as: processEdgeId(index + 1), from: processStepId(index + 1), to: processStepId(index + 2), ...(label !== undefined ? { label } : {}) };
  });
  if (input.shape === "cycle" && steps.length > 2) {
    edges.push({ as: PROCESS_CYCLE_EDGE_ID, from: processStepId(steps.length), to: processStepId(1) });
  }
  return { ...(input.title !== undefined ? { title: input.title } : {}), elements, edges };
}

export function buildProcessDiagram(input: ProcessDiagramInput): BuiltRecipe {
  const count = input.steps.length;
  return {
    actions: [{ do: "write", as: input.as, kind: "diagram", role: input.role, content: processDiagramContent(input), place: input.place } as AuthoringAction],
    whole: input.as,
    parts: {
      whole: input.as,
      first_step: `${input.as}#${processStepId(1)}`,
      current_step: `${input.as}#${processStepId(Math.min(2, count))}`,
      last_step: `${input.as}#${processStepId(count)}`,
    },
  };
}

export const SHARED_BUILDERS = {
  process_diagram: buildProcessDiagram,
  data_chart: buildDataChart,
} as const;
