/**
 * The data chart's 8 example questions (instrument plan, phase 2; decision 0031), each with the chart a lesson on it
 * draws. Shared by the test page (scripts/data-chart-test-page.mjs) and the builder's tests. The prompts are the
 * approved note's, word for word.
 */
import type { AuthoringLesson } from "../../core/src/index.js";
import { buildDataChart, dataChartCard, type DataChartInput } from "../src/data-chart-builder.js";

export interface DataChartExample {
  id: string;
  language: "en-US" | "zh-CN";
  subject: string;
  /** The chart type in words, for the page. */
  kind: string;
  prompt: string;
  /** What moves, for the page. */
  moves: string;
  chart: Omit<DataChartInput, "as" | "role" | "place">;
  /** The chart starts empty and each step draws one more row. */
  build_up?: boolean;
  /** After the build-up: lesson numbers moved to these values, one step each. */
  steps?: Array<Record<string, number>>;
  /** Slider names and steps, by lesson number. */
  sliders?: Record<string, { label: string; step: number }>;
}

export const DATA_CHART_EXAMPLES: DataChartExample[] = [
  {
    id: "CH-01", language: "en-US", subject: "math (2.MD.D.10)", kind: "bar chart, scale of 1", moves: "the bars appear one at a time",
    prompt: "Our class voted for a favorite fruit: 6 children chose apples, 9 chose bananas, 4 chose grapes and 7 chose oranges. Show the votes on a bar graph. How many more children chose bananas than grapes?",
    chart: { chart: "bar", title: "Favorite fruit", x_label: "Fruit", y_label: "Children", rows: [{ label: "apples", value: 6 }, { label: "bananas", value: 9 }, { label: "grapes", value: 4 }, { label: "oranges", value: 7 }] },
    build_up: true,
  },
  {
    id: "CH-01b", language: "en-US", subject: "math (2.MD.D.10)", kind: "picture graph (the same votes; no example question asks for one)", moves: "the columns appear one at a time",
    prompt: "Our class voted for a favorite fruit: 6 children chose apples, 9 chose bananas, 4 chose grapes and 7 chose oranges. Show the votes on a bar graph. How many more children chose bananas than grapes?",
    chart: { chart: "picture", title: "Favorite fruit", x_label: "Fruit", y_label: "Children", unit: "children", icon_value: 2, rows: [{ label: "apples", value: 6 }, { label: "bananas", value: 9 }, { label: "grapes", value: 4 }, { label: "oranges", value: 7 }] },
    build_up: true,
  },
  {
    id: "CH-02", language: "en-US", subject: "math (5.MD.B.2)", kind: "dot plot (line plot) in quarters", moves: "the marks appear one at a time",
    prompt: "Ten bean seedlings were measured to the nearest quarter inch: 2, 2 1/4, 2 1/4, 2 1/2, 2 1/2, 2 1/2, 2 3/4, 3, 3 and 3 1/4 inches. Make a line plot of the heights. How much taller is the tallest seedling than the shortest?",
    chart: { chart: "dot", title: "Bean seedlings", x_label: "Height (inches)", rows: [2, 2.25, 2.25, 2.5, 2.5, 2.5, 2.75, 3, 3, 3.25].map((value) => ({ value })) },
    build_up: true,
  },
  {
    id: "CH-03", language: "zh-CN", subject: "math (6.SP.B.5)", kind: "dot plot with the mean and the median", moves: "a slider moves the largest value",
    prompt: "七位同学上周的阅读时间分别是 2、3、3、4、4、5、21 小时。平均数和中位数各是多少？为什么其中一个被 21 拉走了，另一个几乎没变？",
    chart: {
      chart: "dot", title: "上周的阅读时间", x_label: "阅读时间（小时）", show: ["mean", "median"],
      rows: [2, 3, 3, 4, 4, 5].map((value) => ({ value } as { value: number | string })).concat([{ value: "n1" }]),
      lesson_numbers: [{ name: "n1", initial: 21, min: 5, max: 21 }],
    },
    steps: [{ n1: 13 }, { n1: 5 }, { n1: 21 }],
    sliders: { n1: { label: "最多的那位同学（小时）", step: 1 } },
  },
  {
    id: "CH-04", language: "zh-CN", subject: "math (8.SP.A.1, 8.SP.A.2)", kind: "scatter plot with a line the learner tilts", moves: "two sliders tilt and lift the line",
    prompt: "八名同学每周练琴的小时数和考级分数是：(1, 62)、(2, 65)、(3, 71)、(4, 70)、(5, 78)、(6, 80)、(7, 85)、(8, 88)。把它们画成散点图。练琴时间和分数有什么关系？怎样画一条直线来概括这种趋势？",
    chart: {
      chart: "scatter", title: "练琴时间和考级分数", x_label: "每周练琴（小时）", y_label: "分数", show: ["tilt_line"],
      rows: [[1, 62], [2, 65], [3, 71], [4, 70], [5, 78], [6, 80], [7, 85], [8, 88]].map(([x, y]) => ({ x: x!, y: y! })),
      lesson_numbers: [{ name: "n1", initial: 1, min: 0, max: 6 }, { name: "n2", initial: 70, min: 50, max: 75 }],
      tilt: { slope: "n1", height: "n2" }, line_label: "你画的直线",
    },
    steps: [{ n1: 3.8 }, { n2: 58 }],
    sliders: { n1: { label: "直线的倾斜", step: 0.1 }, n2: { label: "直线的高低", step: 1 } },
  },
  {
    id: "CH-05", language: "zh-CN", subject: "physics / chemistry (NGSS MS-PS1-4)", kind: "line graph", moves: "the points appear minute by minute",
    prompt: "把一杯碎冰放在酒精灯上慢慢加热，每分钟记一次温度：−10、−5、0、0、0、0、6、14 ℃。画出温度随时间变化的折线图。为什么中间有一段温度一直是 0 ℃？",
    chart: { chart: "line", title: "加热碎冰", x_label: "时间（分钟）", y_label: "温度（℃）", rows: [-10, -5, 0, 0, 0, 0, 6, 14].map((y, x) => ({ x, y })) },
    build_up: true,
  },
  {
    id: "CH-06", language: "en-US", subject: "biology (NGSS MS-LS2-1)", kind: "line graph", moves: "the points appear year by year",
    prompt: "Rabbits were released on a small island and counted every spring: 20, 45, 90, 150, 160, 158. Graph the count year by year. Why does the population stop growing?",
    chart: { chart: "line", title: "Rabbits on the island", x_label: "Year", y_label: "Rabbits", show: ["values"], rows: [20, 45, 90, 150, 160, 158].map((y, index) => ({ x: index + 1, y })) },
    build_up: true,
  },
  {
    id: "CH-07", language: "en-US", subject: "earth science (NGSS 3-ESS2-1)", kind: "bar chart, 12 bars, scaled", moves: "nothing",
    prompt: "A town recorded its rainfall for each month of one year, in millimetres: 12, 15, 30, 55, 90, 140, 160, 150, 80, 40, 20, 10. Show the year as a bar chart. Which season is the wettest, and how can you tell from the chart?",
    chart: { chart: "bar", title: "Rainfall in one year", x_label: "Month", y_label: "Rainfall", unit: "mm", rows: [{"label": "Jan", "value": 12}, {"label": "Feb", "value": 15}, {"label": "Mar", "value": 30}, {"label": "Apr", "value": 55}, {"label": "May", "value": 90}, {"label": "Jun", "value": 140}, {"label": "Jul", "value": 160}, {"label": "Aug", "value": 150}, {"label": "Sep", "value": 80}, {"label": "Oct", "value": 40}, {"label": "Nov", "value": 20}, {"label": "Dec", "value": 10}] },
  },
  {
    id: "CH-08", language: "en-US", subject: "chemistry (NGSS MS-PS1-2 (density as a property))", kind: "scatter plot with the line of best fit and its slope", moves: "nothing",
    prompt: "Five pieces of the same metal were measured: 10 cm3 has a mass of 27 g, 20 cm3 has 54 g, 30 cm3 has 80 g, 40 cm3 has 109 g and 50 cm3 has 135 g. Plot mass against volume. What does the slope of the line through the points tell you about the metal?",
    chart: { chart: "scatter", title: "Mass against volume", x_label: "Volume (cm³)", y_label: "Mass (g)", show: ["best_fit", "slope"], rows: [[10, 27], [20, 54], [30, 80], [40, 109], [50, 135]].map(([x, y]) => ({ x: x!, y: y! })) },
  },
];

export const dataChartPlace = { relation: "new_region" } as const;

/** How many steps the page's "Next step" button has for this example. */
export const exampleStepCount = (example: DataChartExample) => (example.build_up ? example.chart.rows.length : 0) + (example.steps?.length ?? 0);

/** A lesson that writes the chart, builds it up row by row when the example says so, then moves its lesson numbers. */
export function exampleLesson(example: DataChartExample): AuthoringLesson {
  const zh = example.language === "zh-CN";
  const built = buildDataChart({ ...example.chart, as: "chart", role: "main_visual", place: dataChartPlace, ...(example.build_up ? { shown: 0 } : {}) });
  const variables = (example.chart.lesson_numbers ?? []).map((number) => ({
    as: number.name, initial: number.initial, min: number.min, max: number.max, label: example.sliders?.[number.name]?.label ?? number.name,
    control: { kind: "slider", step: example.sliders?.[number.name]?.step ?? 1 },
  }));
  const rows = example.build_up ? example.chart.rows.map((_, index) => ({
    key: `row-${index + 1}`, say: zh ? "再画一个。" : "One more.",
    actions: [{ do: "revise", target: "chart", reason: zh ? "再画一个数据" : "one more item of data", content: dataChartCard({ ...example.chart, shown: index + 1 }).content }],
  })) : [];
  const moves = (example.steps ?? []).map((values, index) => ({
    key: `move-${index + 1}`, say: zh ? "看。" : "Look.",
    actions: Object.entries(values).map(([variable, value]) => ({ do: "animate", variable, value })),
  }));
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: example.language, title: example.chart.title ?? example.id, goals: [example.prompt], ...(variables.length ? { variables } : {}) },
    steps: [{ key: "s", purpose: "Look at the chart", beats: [{ key: "b", say: zh ? "这是图。" : "Here is the chart.", actions: built.actions }, ...rows, ...moves] }],
    close: { summary: zh ? "完。" : "Done.", focus: [built.whole] },
  } as unknown as AuthoringLesson;
}
