// Decision 0041 §2: a measure written with a unit mark, read; a mark the card does not write is read and flagged.
import assert from "node:assert/strict";
import test from "node:test";
import { MEASURE_PLUGIN_VERSION, readMeasure } from "../src/measure-common.js";
import { MATH_PLUGIN_MANIFEST } from "../src/manifest.js";

test("the measuring tools arrive in the manifest's version", () => {
  // Decision 0042 moves the manifest to 0.25.0; the measuring tools stay 0.24.0's.
  assert.equal(MEASURE_PLUGIN_VERSION, "0.24.0");
  assert.ok(MATH_PLUGIN_MANIFEST.version >= MEASURE_PLUGIN_VERSION);
});

test("a measure is read with or without its unit mark, in English or Chinese", () => {
  const cm = ["cm", "mm"];
  const rows: Array<[unknown, readonly string[], unknown]> = [
    ["3", cm, { value: 3 }],
    ["10.5 cm", cm, { value: 10.5, mark: "cm", foreign: false }],
    ["10.5cm", cm, { value: 10.5, mark: "cm", foreign: false }],
    ["7 厘米", cm, { value: 7, mark: "cm", foreign: false }],
    ["2 3/8 in", ["in"], { value: 2.375, mark: "in", foreign: false }],
    ["2 3/8\"", ["in"], { value: 2.375, mark: "in", foreign: false }],
    ["3 in", cm, { value: 3, mark: "in", foreign: true }],
    ["250 ml", ["ml"], { value: 250, mark: "ml", foreign: false }],
    ["250 mL", ["ml"], { value: 250, mark: "ml", foreign: false }],
    ["1.5 L", ["L"], { value: 1.5, mark: "L", foreign: false }],
    ["8 fl oz", ["fl oz"], { value: 8, mark: "fl oz", foreign: false }],
    ["8 oz", ["fl oz"], { value: 8, mark: "oz", foreign: true }],
    ["1.5 kg", ["kg"], { value: 1.5, mark: "kg", foreign: false }],
    ["500 g", ["kg"], { value: 500, mark: "g", foreign: true }],
    ["−5 °C", ["°C"], { value: -5, mark: "°C", foreign: false }],
    ["-5℃", ["°C"], { value: -5, mark: "°C", foreign: false }],
    ["45°", ["°"], { value: 45, mark: "°", foreign: false }],
    ["45 度", ["°"], { value: 45, mark: "°", foreign: false }],
    ["37.5", ["°"], { value: 37.5 }],
    ["12 N", ["N"], { value: 12, mark: "N", foreign: false }],
    [7.25, cm, { value: 7.25 }],
  ];
  for (const [raw, marks, expected] of rows) assert.deepEqual(readMeasure(raw, marks), expected, String(raw));
});

test("an unreadable measure says how to write it", () => {
  for (const raw of ["三厘米", "a few", "", "3 tin", "1 l 250 ml", "2 lb 3 oz", Number.NaN, undefined]) {
    const read = readMeasure(raw, ["cm"]);
    assert.ok("problem" in read, String(raw));
    assert.match((read as { problem: string }).problem, /such as 3, 10\.5 or 2 3\/8/u);
  }
});
