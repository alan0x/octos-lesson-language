import { NUMBER_LINE_BINDINGS, NUMBER_LINE_KIND } from "../../plugin-math/src/number-line.js";
import { FRACTION_MODEL_BINDINGS, FRACTION_MODEL_KIND } from "../../plugin-math/src/fraction-model.js";
import { BASE_TEN_TRADE_BINDINGS, BASE_TEN_TRADE_KIND } from "../../plugin-math/src/base-ten-trade.js";
import { PLACE_VALUE_CHART_BINDINGS, PLACE_VALUE_CHART_CARD_BINDINGS, PLACE_VALUE_CHART_KIND } from "../../plugin-math/src/place-value-chart.js";
import { PLACE_VALUE_TRADE_BINDINGS, PLACE_VALUE_TRADE_CARD_BINDINGS, PLACE_VALUE_TRADE_KIND } from "../../plugin-math/src/place-value-trade.js";
import { MAKE_TEN_CARD_BINDINGS, MAKE_TEN_KIND } from "../../plugin-math/src/make-ten.js";
import { PLACE_VALUE_TIMES_TEN_CARD_BINDINGS, PLACE_VALUE_TIMES_TEN_KIND, PLACE_VALUE_TIMES_TEN_ROW_FIELDS } from "../../plugin-math/src/place-value-times-ten.js";
import { PLACE_VALUE_COMPARE_BINDINGS, PLACE_VALUE_COMPARE_KIND } from "../../plugin-math/src/place-value-compare.js";
import { DATA_CHART_BINDINGS, DATA_CHART_KIND } from "../../plugin-shared/src/data-chart.js";
import { FOURIER_DRAWING_BINDINGS, FOURIER_DRAWING_KIND } from "../../plugin-math/src/fourier-drawing.js";

/**
 * Executable capabilities implemented by the current OLL core/runtime.
 *
 * This is deliberately a code-owned table, not a model-authored plan. New
 * entries must be backed by validation and runtime behavior before they are
 * added here.
 */

export const OLL_NODE_KINDS = [
  "text",
  "math",
  "shape",
  "diagram",
  "geometry",
  "plot",
  "scene3d",
  "image",
  "table",
  "note",
  "ink",
  // A component call (decision 0032): the card is drawn by the named first-party component.
  "component",
] as const;

/**
 * Node kinds of first-party subject plugins (decision 0013 §3). They ship with
 * OLL and are always installed; their execution feature is the plugin's, not
 * `node:<kind>`, so an older player refuses them before playback.
 */
export const OLL_PLUGIN_NODE_KINDS = [NUMBER_LINE_KIND, FRACTION_MODEL_KIND, BASE_TEN_TRADE_KIND, PLACE_VALUE_CHART_KIND, PLACE_VALUE_TRADE_KIND, MAKE_TEN_KIND, PLACE_VALUE_TIMES_TEN_KIND, PLACE_VALUE_COMPARE_KIND, DATA_CHART_KIND, FOURIER_DRAWING_KIND] as const;

export type OllNodeKind = typeof OLL_NODE_KINDS[number] | typeof OLL_PLUGIN_NODE_KINDS[number];

export const OLL_ACTION_NAMES = [
  "write",
  "revise",
  "emphasize",
  "connect",
  "group",
  "focus",
  "point",
  "expression",
  "animate",
  "hide",
  "view",
  "tap",
  // Sets a component card's parameter (decision 0032 §3).
  "set",
] as const;

export type OllActionName = typeof OLL_ACTION_NAMES[number];

/** Numeric fragment fields that can be driven by lesson variables. */
export const OLL_BINDING_CAPABILITIES = {
  geometry: {
    // A crossing of circles carries its two radii (decision 0030 amendment 2).
    points: ["x", "y", "first_radius", "second_radius"],
    circles: ["radius"],
    regular_polygons: ["sides", "radius", "rotation"],
    arcs: ["radius", "start_angle", "end_angle"],
  },
  plot: {
    points: ["x", "y"],
    guides: ["value"],
    intervals: ["from", "to"],
  },
  scene3d: {
    sections: ["value"],
    objects: ["unfold"],
  },
  number_line: NUMBER_LINE_BINDINGS,
  fraction_model: FRACTION_MODEL_BINDINGS,
  base_ten_trade: BASE_TEN_TRADE_BINDINGS,
  place_value_chart: PLACE_VALUE_CHART_BINDINGS,
  place_value_trade: PLACE_VALUE_TRADE_BINDINGS,
  // The make-ten card has no parts: every field it binds is card-level (below).
  make_ten: {},
  // The shared plugin's data chart (decision 0031): a category's or a value's `value`.
  data_chart: DATA_CHART_BINDINGS,
  // The math plugin's Fourier drawing (decision 0033) is sealed: nothing on it is bound.
  fourier_drawing: FOURIER_DRAWING_BINDINGS,
} as const;

/**
 * Card-level numeric fields lesson variables may drive, by node kind (player 0.16.0): a binding names one
 * by its bare name (`{"target": "target", "expression": "n"}`), not as `part.field`. The place-value chart
 * has one, its number, so a practice task starts on its own number (decision 0025); the place-value trade
 * card has its two numbers and the demonstration's "columns finished" (decision 0026, player 0.17.0); the
 * make-ten card has its pair, the demonstration's count in the bigger frame, and the count the learner moved
 * (decision 0027, player 0.18.0); the place-value times-ten card has its amount, its target, the demonstration's
 * "counted in" and the learner's row sets, every field of it card-level (decision 0028, player 0.19.0); the place-value
 * compare card has its pair, their written decimals, the demonstration's "compared" and the learner's "marked" and
 * "signed", every field of it card-level (decision 0029, player 0.20.0).
 */
export const OLL_CARD_BINDING_CAPABILITIES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  place_value_chart: PLACE_VALUE_CHART_CARD_BINDINGS,
  place_value_trade: PLACE_VALUE_TRADE_CARD_BINDINGS,
  make_ten: MAKE_TEN_CARD_BINDINGS,
  place_value_times_ten: [...PLACE_VALUE_TIMES_TEN_CARD_BINDINGS, ...PLACE_VALUE_TIMES_TEN_ROW_FIELDS],
  place_value_compare: PLACE_VALUE_COMPARE_BINDINGS,
});

/** The card-level fields of a node kind, or none. */
export function cardBindingCapabilitiesForNodeKind(kind: string): readonly string[] {
  return Object.hasOwn(OLL_CARD_BINDING_CAPABILITIES, kind) ? OLL_CARD_BINDING_CAPABILITIES[kind]! : [];
}

/** Every card-level field name, as canonical content binds it (a bare name). */
export const OLL_CANONICAL_CARD_BINDING_CAPABILITIES: readonly string[] = Object.freeze([...new Set(Object.values(OLL_CARD_BINDING_CAPABILITIES).flat())]);

/** Formula fields that may read declared lesson variables directly. */
export const OLL_EXPRESSION_CAPABILITIES = {
  plot: {
    curves: ["expression"],
  },
} as const;

export type OllBindableNodeKind = keyof typeof OLL_BINDING_CAPABILITIES;
export type OllBindingCollections = Readonly<Record<string, readonly string[]>>;

const EMPTY_BINDING_COLLECTIONS: OllBindingCollections = Object.freeze({});

export function bindingCapabilitiesForNodeKind(kind: string): OllBindingCollections {
  if (Object.hasOwn(OLL_BINDING_CAPABILITIES, kind)) {
    return OLL_BINDING_CAPABILITIES[kind as OllBindableNodeKind];
  }
  return EMPTY_BINDING_COLLECTIONS;
}

function collectBindingCapabilities(): OllBindingCollections {
  const collected: Record<string, string[]> = {};
  for (const collections of Object.values(OLL_BINDING_CAPABILITIES)) {
    for (const [collection, properties] of Object.entries(collections)) {
      const values = collected[collection] ?? [];
      for (const property of properties) {
        if (!values.includes(property)) values.push(property);
      }
      collected[collection] = values;
    }
  }
  return Object.freeze(Object.fromEntries(
    Object.entries(collected).map(([collection, properties]) => [
      collection,
      Object.freeze(properties),
    ]),
  ));
}

/** Canonical content has fragment IDs instead of authoring aliases. */
export const OLL_CANONICAL_BINDING_CAPABILITIES = collectBindingCapabilities();

export const OLL_VARIABLE_CONTROL_KINDS = ["slider", "geometry_point", "number_line_point"] as const;
export const OLL_SCENE3D_CONTROL_KINDS = ["orbit", "zoom", "preset", "reset"] as const;
export const OLL_TASK_COMPLETION_KINDS = ["expression_target", "scene3d_view_target", "numeric_answer", "card_fact", "numeric_row", "component_target"] as const;
export const OLL_SCENE3D_VIEW_MATCH_KINDS = ["view_direction", "camera_pose"] as const;
/** Named 3D views a lesson can turn a scene to; the runtime owns the camera numbers. */
export const OLL_SCENE3D_VIEW_PRESETS = ["front", "top", "side", "isometric"] as const;

/**
 * Serializable discovery surface for generators and hosts. It describes what
 * this version can execute; it does not say what a particular lesson must use.
 */
export const OLL_EXECUTION_CAPABILITIES = {
  version: "0.1",
  node_kinds: OLL_NODE_KINDS,
  /** First-party plugin node kinds, each required through its plugin feature. */
  plugin_node_kinds: OLL_PLUGIN_NODE_KINDS,
  action_names: OLL_ACTION_NAMES,
  value_bindings: OLL_BINDING_CAPABILITIES,
  card_value_bindings: OLL_CARD_BINDING_CAPABILITIES,
  binding_labels: { precision: { min: 0, max: 6 }, prefix: true, suffix: true },
  bound_radius: { allow_zero: true, default: "positive" },
  variable_expressions: OLL_EXPRESSION_CAPABILITIES,
  student_controls: {
    variable: OLL_VARIABLE_CONTROL_KINDS,
    scene3d: OLL_SCENE3D_CONTROL_KINDS,
  },
  student_tasks: {
    completion: OLL_TASK_COMPLETION_KINDS,
    scene3d_view_match: OLL_SCENE3D_VIEW_MATCH_KINDS,
  },
} as const;
