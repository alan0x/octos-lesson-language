/**
 * What the three measuring components of decision 0041 share: the math plugin version they arrive in, and how a
 * number written with a unit mark is read ("10.5 cm", "250 ml", "45°", "−5 °C", "2 3/8 in").
 */
import { readWrittenNumber, valueOf } from "./number-line-common.js";

/** Decision 0041 §16: the ruler, the scale and the protractor arrive in math 0.24.0. */
export const MEASURE_PLUGIN_VERSION = "0.24.0";

/**
 * Every unit mark a measuring card reads after a number, as the card writes it (English) and as a question may
 * (Chinese, other spellings). Longest first, so "fl oz" is matched before "oz" and "kg" before "g".
 */
const MARKS: ReadonlyArray<readonly [mark: string, spellings: readonly string[]]> = [
  ["fl oz", ["fl oz", "fl. oz.", "fl. oz", "fluid ounces", "fluid ounce", "液量盎司"]],
  ["cm", ["cm", "centimeters", "centimetres", "centimeter", "centimetre", "厘米", "公分"]],
  ["mm", ["mm", "millimeters", "millimetres", "millimeter", "millimetre", "毫米"]],
  ["in", ["in", "in.", "inches", "inch", "\"", "″", "英寸"]],
  ["ml", ["ml", "mL", "milliliters", "millilitres", "milliliter", "millilitre", "毫升"]],
  ["L", ["l", "L", "liters", "litres", "liter", "litre", "升"]],
  ["cup", ["cups", "cup", "杯"]],
  ["kg", ["kg", "kilograms", "kilogram", "千克", "公斤"]],
  ["g", ["g", "grams", "gram", "克"]],
  ["lb", ["lb", "lbs", "pounds", "pound", "磅"]],
  ["oz", ["oz", "ounces", "ounce", "盎司"]],
  ["°C", ["°C", "° C", "℃", "degrees Celsius", "摄氏度"]],
  ["°F", ["°F", "° F", "℉", "degrees Fahrenheit", "华氏度"]],
  ["N", ["N", "newtons", "newton", "牛顿", "牛"]],
  ["°", ["°", "degrees", "degree", "度"]],
];
const SPELLINGS = MARKS.flatMap(([mark, spellings]) => spellings.map((spelling) => [mark, spelling] as const))
  .sort((a, b) => b[1].length - a[1].length);

export type MeasureRead =
  | { value: number; mark?: string; foreign?: boolean }
  | { problem: string };

/**
 * A measure written as text (decision 0041 §2): a number as 0039 §2 reads it, then optionally one unit mark. `marks`
 * are the marks this card writes (["cm", "mm"] for a centimetre ruler); a mark written that is not one of them is read
 * as the number alone and flagged `foreign` (the card records it, §8). A number already held as a number is returned
 * as it is. Anything unreadable is a problem whose words say how to write it.
 */
export function readMeasure(raw: unknown, marks: readonly string[]): MeasureRead {
  const how = "write the number as the question writes it, such as 3, 10.5 or 2 3/8";
  if (typeof raw === "number") return Number.isFinite(raw) ? { value: raw } : { problem: how };
  if (typeof raw !== "string" || !raw.trim()) return { problem: how };
  let text = raw.trim();
  let mark: string | undefined;
  for (const [name, spelling] of SPELLINGS) {
    const caseless = spelling.length > 1 && /^[a-z]/iu.test(spelling) && spelling !== "mL";
    const ends = caseless ? text.toLowerCase().endsWith(spelling.toLowerCase()) : text.endsWith(spelling);
    if (!ends) continue;
    const rest = text.slice(0, text.length - spelling.length);
    // A letter mark needs the number (and an optional space) before it: "3 in" is a mark, "3 tin" is not read.
    if (/[a-z]$/iu.test(spelling) && /[a-z]$/iu.test(rest.trimEnd())) continue;
    text = rest.trim();
    mark = name;
    break;
  }
  const read = readWrittenNumber(text);
  if ("problem" in read) return { problem: `"${raw}" is not a number as written: ${how}` };
  const value = valueOf(read.value);
  return mark === undefined ? { value } : { value, mark, foreign: !marks.includes(mark) };
}

/**
 * Each unit mark's name as a source text the runtime localizes (§12): a card and a slider write the English mark (3 cm)
 * in the facts and the model's words, and the board writes the name in its language (3 厘米 in Chinese, 3 cm in English).
 * Degrees and temperatures (°, °C, °F) are written alike in both languages, so they have none.
 */
export const MEASURE_UNIT_SOURCES: Readonly<Record<string, string>> = {
  cm: "厘米", mm: "毫米", in: "英寸", ml: "毫升", L: "升", cup: "杯", "fl oz": "液量盎司", g: "克", kg: "千克", lb: "磅", oz: "盎司", N: "牛",
};
