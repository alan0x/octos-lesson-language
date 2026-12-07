import test from "node:test";
import assert from "node:assert/strict";
import { bindUi, disposeBoardUiLocale, inheritUiLocale, setBoardUiLocale, ui } from "../src/ui-localization.js";
import { FIRST_PARTY_COMPONENTS } from "../../core/src/index.js";
import { COMPONENT_PLOT_WORDS } from "../src/component-cards.js";

function element(parentElement: Element | null = null): Element {
  return { parentElement, ownerDocument: parentElement?.ownerDocument ?? {}, isConnected: true } as Element;
}

test("language switches update explicit labels without recreating controls or touching authored text", () => {
  const root=element(), button=element(root), authored=element(root);
  setBoardUiLocale(root,"zh-CN");
  let label="", updates=0;
  bindUi(root,button,"text",()=>{label=ui(root,"探索");updates++;});
  const courseText="原始课程内容 x²";
  assert.equal(label,"探索");
  setBoardUiLocale(root,"en-US");
  assert.equal(label,"Explore");
  assert.equal(updates,2);
  assert.equal(authored.parentElement,root);
  assert.equal(courseText,"原始课程内容 x²");
  setBoardUiLocale(root,"en-US");
  assert.equal(updates,2);
  setBoardUiLocale(root,"zh-CN");
  assert.equal(label,"探索");
});

test("board locales are independent and portalled controls inherit their board", () => {
  const first=element(), second=element(), dialog=element();
  setBoardUiLocale(first,"en-US");setBoardUiLocale(second,"zh-CN");
  inheritUiLocale(dialog,first);
  assert.equal(ui(dialog,"复位"),"Reset");
  assert.equal(ui(second,"复位"),"复位");
  assert.equal(ui(dialog,"{label}，{sides} 边",{label:"ABC",sides:3}),"ABC, 3 sides");
});

test("disposed boards release label callbacks", () => {
  const root=element(), button=element(root);
  setBoardUiLocale(root,"zh-CN");
  let updates=0;
  bindUi(root,button,"text",()=>{updates++;});
  disposeBoardUiLocale(root);
  setBoardUiLocale(root,"en-US");
  assert.equal(updates,1);
});

test("a live readout keeps its latest state through a language switch", () => {
  const root=element(), readout=element(root);
  setBoardUiLocale(root,"zh-CN");
  let text="";
  bindUi(root,readout,"text",()=>{text=ui(root,"当前位置没有可读曲线");});
  const values={label:"y = 2x + 1",equation:"",x:"x",xValue:1.5,y:"y",yValue:4};
  bindUi(root,readout,"text",()=>{text=ui(root,"{label}：{x} ≈ {xValue}，{y} ≈ {yValue}",values);});
  assert.equal(text,"y = 2x + 1：x ≈ 1.5，y ≈ 4");
  setBoardUiLocale(root,"en-US");
  assert.equal(text,"y = 2x + 1: x ≈ 1.5, y ≈ 4");
  assert.equal(ui(root,"{first}、{second}",{first:"A",second:"B"}),"A and B");
  setBoardUiLocale(root,"zh-CN");
  assert.equal(ui(root,"{first}、{second}",{first:"A",second:"B"}),"A、B");
  disposeBoardUiLocale(root);
});

test("an English template writes {n|ordinal} as an ordinal; Chinese keeps the number", () => {
  const root = element();
  setBoardUiLocale(root, "en-US");
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 30].map((n) => ui(root, "第 {n} 个数", { n })),
    ["1st value", "2nd value", "3rd value", "4th value", "11th value", "12th value", "13th value", "21st value", "22nd value", "30th value"]);
  setBoardUiLocale(root, "zh-CN");
  assert.equal(ui(root, "第 {n} 个数", { n: 2 }), "第 2 个数");
  // A value that is not there (undefined or null) leaves its token, as before.
  assert.equal(ui(root, "第 {n} 个数", { n: null as unknown as number }), "第 {n} 个数");
});

test("every component's control words have English", () => {
  const root = element();
  setBoardUiLocale(root, "en-US");
  for (const definition of FIRST_PARTY_COMPONENTS) {
    for (const [name, source] of Object.entries(definition.labels ?? {})) {
      assert.doesNotMatch(ui(root, source, { n: 1 }), /[\u2e80-\u9fff]/u, `${definition.id} ${name}`);
    }
  }
  // A component plot's line names and reasons.
  for (const [name, source] of Object.entries(COMPONENT_PLOT_WORDS)) assert.doesNotMatch(ui(root, source), /[\u2e80-\u9fff]/u, name);
});
