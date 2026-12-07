/**
 * Component cards in the web runtime (decision 0032): each is drawn as the card kind its picture is (a bar chart
 * as a data chart, a solution set as a number line), so zoom, emphasis, sizing and redrawing are that kind's; and
 * its learner controls are built from the signature's adjustable parameters and their current limits.
 */
import {
  COMPONENT_KIND, adjustableAddresses, componentDefinition, parameterValue,
  type ComponentCardState, type ParameterAddress, type SemanticBoardState,
} from "../../core/src/index.js";
import { studentInputMethod, type StudentInputMethod } from "./student-operations.js";

type BoardNode = SemanticBoardState["nodes"][string];

/** The words a drawing needs that are not the lesson's, in the board's language. */
export interface ComponentCardWords {
  /** An empty solution set. */
  noSolution: string;
}

/** A component card as the kind its picture is drawn as, or the node itself. */
export function presentComponentNode(node: BoardNode, words: ComponentCardWords): BoardNode {
  if (node.kind !== COMPONENT_KIND) return node;
  const card = node.content as unknown as ComponentCardState;
  const derived = card.derived ?? {};
  if (card.component === "shared/bar_chart@1") {
    return {
      ...node, kind: "data_chart", content: structuredClone(derived.chart), component: card.component,
      ...(typeof derived.statistics_of === "number" ? { statistics_of: derived.statistics_of } : {}),
    };
  }
  if (card.component === "math/number_line_solution@1") {
    // The words row is always there, empty but for a space when the set is not empty, so the card keeps one height.
    return {
      ...node, kind: "number_line", component: card.component,
      content: { ...structuredClone(derived.line), caption: derived.empty ? words.noSolution : " " },
    };
  }
  return node;
}

/** The board with every component card drawn as its picture's kind. */
export function presentComponentCards(board: SemanticBoardState, words: ComponentCardWords): SemanticBoardState {
  if (!Object.values(board.nodes).some((node) => node.kind === COMPONENT_KIND)) return board;
  return { ...board, nodes: Object.fromEntries(Object.entries(board.nodes).map(([id, node]) => [id, presentComponentNode(node, words)])) };
}

/** A learner's words for a parameter's control: a source text the UI localizes, or the lesson's own text (a row's label). */
export type ComponentControlLabel = { source: string } | { text: string };

export interface ComponentControlModel {
  /** `<node id>|<path>`: one control per card and parameter, whatever else changes. */
  key: string;
  nodeId: string;
  /** `shown`, `rows.r2.value`. */
  path: string;
  component: string;
  type: "number" | "integer" | "boolean" | "choice";
  label: ComponentControlLabel;
  value: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  choices?: readonly string[];
  /** Under the picture, or in the section the learner opens (a bar chart's row values). */
  section: "main" | "rows";
  /** Locked while the lesson changes this card. */
  disabled: boolean;
  /** No control now (a one-bound form's b): kept, so a host's controls keep their places. */
  hidden: boolean;
}

/** The learner's words for each component's own parameters; a row field is named by the row's label. */
const LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "shared/bar_chart@1": { shown: "画出的条数", show_values: "显示数值", show_mean: "平均数", show_median: "中位数" },
  "math/number_line_solution@1": { relation: "解集形式", a: "边界 a", b: "边界 b" },
};
export const COMPONENT_ROWS_SECTION_LABEL = "每根条的数";

function labelOf(component: string, card: ComponentCardState, address: ParameterAddress): ComponentControlLabel {
  if (address.row) {
    const row = (card.args[address.parameter.name] as Array<Record<string, unknown>>).find((candidate) => candidate.name === address.row!.name);
    return { text: String(row?.label ?? address.row.name) };
  }
  return { source: LABELS[component]?.[address.parameter.name] ?? address.parameter.name };
}

export interface ComponentControlOptions {
  /** Whether the lesson is changing this card now: its controls are locked until it ends. */
  locked?(nodeId: string): boolean;
}

/** Every visible component card's controls, in board order and signature order. */
export function componentControlModels(board: SemanticBoardState | null, options: ComponentControlOptions = {}): ComponentControlModel[] {
  if (!board) return [];
  return Object.values(board.nodes).flatMap((node): ComponentControlModel[] => {
    if (node.kind !== COMPONENT_KIND || node.hidden) return [];
    const card = node.content as unknown as ComponentCardState;
    const definition = componentDefinition(card.component);
    const locked = options.locked?.(node.id) ?? false;
    return adjustableAddresses(definition, card.args).map((address): ComponentControlModel => {
      const limits = definition.limits(card.args, card.frame, address);
      const type = (address.row?.field ?? address.parameter).type as ComponentControlModel["type"];
      const value = parameterValue(card.args, address);
      const fallback = type === "boolean" ? false : type === "choice" ? "" : type === "integer" && address.parameter.name === "shown"
        ? ((card.args.rows as unknown[] | undefined)?.length ?? 0) : 0;
      return {
        key: `${node.id}|${address.path}`, nodeId: node.id, path: address.path, component: card.component, type,
        label: labelOf(card.component, card, address),
        value: (value ?? (address.parameter.default as never) ?? fallback) as number | boolean | string,
        ...(limits?.type === "number" ? { min: limits.min, max: limits.max, step: limits.step } : {}),
        ...(limits?.type === "integer" ? { min: limits.min, max: limits.max, step: 1 } : {}),
        ...(limits?.type === "choice" ? { choices: limits.choices } : {}),
        section: address.row ? "rows" : "main",
        disabled: locked,
        hidden: limits === undefined,
      };
    });
  });
}

export type ComponentParameterInputPhase = "start" | "update" | "commit";
export type ComponentParameterInputHandler = (
  nodeId: string, path: string, value: number | boolean | string,
  event: { phase: ComponentParameterInputPhase; input: StudentInputMethod },
) => void;

/** A solution form as the learner reads it: `a ≤ x < b`, `x < a or x > b`. */
export function formatSolutionForm(form: string, or: string): string {
  return form.split("|").map((part) => part.replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/([<>≤≥])/g, " $1 ").replace(/\s+/g, " ").trim()).join(` ${or} `);
}

/**
 * The learner's controls of component cards, as DOM: one element per card and parameter, made once and changed in
 * place, so focus, a drag in progress and an open row section survive every change of the board.
 */
export class ComponentControlsView {
  private readonly cards = new Map<string, { group: HTMLElement; main: HTMLElement; rows: HTMLDetailsElement; rowList: HTMLElement }>();
  private readonly controls = new Map<string, { element: HTMLElement; input: HTMLInputElement | HTMLSelectElement; output?: HTMLOutputElement; model: ComponentControlModel }>();

  constructor(
    private readonly container: HTMLElement,
    private readonly onChange: ComponentParameterInputHandler,
    /** The learner's words in the board's language; a row's label is the lesson's and is shown as written. */
    private readonly words: (source: string, values?: Record<string, string | number>) => string = (source) => source,
  ) {}

  render(models: readonly ComponentControlModel[]): void {
    const keys = new Set(models.map((model) => model.key));
    for (const [key, control] of this.controls) if (!keys.has(key)) { control.element.remove(); this.controls.delete(key); }
    const nodes = new Set(models.map((model) => model.nodeId));
    for (const [nodeId, card] of this.cards) if (!nodes.has(nodeId)) { card.group.remove(); this.cards.delete(nodeId); }
    for (const model of models) {
      const card = this.card(model.nodeId);
      let control = this.controls.get(model.key);
      if (!control) {
        control = this.create(model);
        this.controls.set(model.key, control);
        (model.section === "rows" ? card.rowList : card.main).append(control.element);
      }
      this.update(control, model);
    }
    for (const [nodeId, card] of this.cards) {
      // The words follow the board's language, which can change between renders.
      const summary = card.rows.firstElementChild as HTMLElement;
      const sectionLabel = this.words(COMPONENT_ROWS_SECTION_LABEL);
      if (summary.textContent !== sectionLabel) summary.textContent = sectionLabel;
      const ofCard = models.filter((model) => model.nodeId === nodeId);
      card.rows.hidden = !ofCard.some((model) => model.section === "rows");
      card.group.hidden = ofCard.every((model) => model.hidden);
    }
    this.container.hidden = models.every((model) => model.hidden);
  }

  /**
   * Brings one parameter's control into sight (decision 0032 amendment 3: a practice target names a parameter, never
   * a control): opens the card's collapsible section when the control is in it, and returns the control's element so
   * the host can scroll to it. Undefined when the card has no such control now.
   */
  reveal(nodeId: string, path: string): HTMLElement | undefined {
    const control = this.controls.get(`${nodeId}|${path}`);
    if (!control) return undefined;
    const card = this.cards.get(nodeId);
    if (card && control.model.section === "rows" && !card.rows.open) card.rows.open = true;
    return control.element;
  }

  private card(nodeId: string) {
    let card = this.cards.get(nodeId);
    if (card) return card;
    const group = document.createElement("div");
    group.className = "oll-component-controls";
    group.dataset.node = nodeId;
    const main = document.createElement("div");
    main.className = "oll-component-controls-main";
    const rows = document.createElement("details");
    rows.className = "oll-component-controls-rows";
    const summary = document.createElement("summary");
    summary.textContent = this.words(COMPONENT_ROWS_SECTION_LABEL);
    const rowList = document.createElement("div");
    rowList.className = "oll-component-controls-row-list";
    rows.append(summary, rowList);
    group.append(main, rows);
    this.container.append(group);
    card = { group, main, rows, rowList };
    this.cards.set(nodeId, card);
    return card;
  }

  private labelText(model: ComponentControlModel): string {
    return "text" in model.label ? model.label.text : this.words(model.label.source);
  }

  private create(model: ComponentControlModel) {
    const element = document.createElement("label");
    element.className = "oll-component-control";
    element.dataset.key = model.key;
    element.dataset.type = model.type;
    const title = document.createElement("span");
    title.className = "oll-component-control-label";
    let input: HTMLInputElement | HTMLSelectElement;
    let output: HTMLOutputElement | undefined;
    let method: StudentInputMethod = "unknown";
    let active = false;
    const read = (): number | boolean | string => model.type === "boolean" ? (input as HTMLInputElement).checked
      : model.type === "choice" ? input.value : Number(input.value);
    const send = (phase: ComponentParameterInputPhase) => this.onChange(model.nodeId, model.path, read(), { phase, input: method });
    const start = (next: StudentInputMethod) => { if (active) return; active = true; method = next; send("start"); };
    const commit = () => { if (!active) return; send("commit"); active = false; method = "unknown"; };
    if (model.type === "choice") {
      input = document.createElement("select");
      input.addEventListener("change", () => { start("unknown"); commit(); });
    } else if (model.type === "boolean") {
      input = document.createElement("input");
      input.type = "checkbox";
      input.addEventListener("change", () => { start("unknown"); commit(); });
    } else {
      input = document.createElement("input");
      input.type = "range";
      output = document.createElement("output");
      input.addEventListener("pointerdown", (event) => start(studentInputMethod(event.pointerType)));
      input.addEventListener("keydown", (event) => { if (event.key.startsWith("Arrow") || ["Home", "End", "PageUp", "PageDown"].includes(event.key)) start("keyboard"); });
      input.addEventListener("input", () => { if (!active) start(method === "unknown" ? "keyboard" : method); send("update"); });
      for (const name of ["change", "pointerup", "pointercancel", "keyup", "blur"]) input.addEventListener(name, commit);
    }
    element.append(title, input, ...(output ? [output] : []));
    const control = { element, input, ...(output ? { output } : {}), model };
    return control;
  }

  private update(control: { element: HTMLElement; input: HTMLInputElement | HTMLSelectElement; output?: HTMLOutputElement; model: ComponentControlModel }, model: ComponentControlModel): void {
    control.model = model;
    const { element, input, output } = control;
    const label = this.labelText(model);
    (element.firstElementChild as HTMLElement).textContent = label;
    input.setAttribute("aria-label", label);
    element.hidden = model.hidden;
    input.disabled = model.disabled;
    element.classList.toggle("locked", model.disabled);
    if (input instanceof HTMLSelectElement) {
      const choices = model.choices ?? [];
      if ([...input.options].map((option) => option.value).join("|") !== choices.join("|")) {
        input.replaceChildren(...choices.map((choice) => {
          const option = document.createElement("option");
          option.value = choice;
          return option;
        }));
      }
      const or = this.words("或");
      for (const option of input.options) {
        const text = formatSolutionForm(option.value, or);
        if (option.textContent !== text) option.textContent = text;
      }
      input.value = String(model.value);
    } else if (input.type === "checkbox") {
      input.checked = model.value === true;
    } else {
      input.min = String(model.min ?? 0);
      input.max = String(model.max ?? 0);
      input.step = String(model.step ?? 1);
      // A value the learner is dragging is the input's own; set it only when it differs.
      if (Number(input.value) !== model.value) input.value = String(model.value);
      if (output) output.textContent = String(Number(Number(model.value).toPrecision(10)));
    }
  }
}
