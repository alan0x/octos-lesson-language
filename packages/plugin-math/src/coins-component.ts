/**
 * `math/coins@1` (decision 0040 §5): coins and notes of one currency. The model writes the currency, the coins as
 * values in the smallest unit (cents, 分, pence) with a count each, and what the question asks: `total` (how much the
 * coins make), `make` (an amount, made from the coins the learner is given), `exchange` (one coin or note traded for
 * smaller ones) or `change` (the change from paying `paid` for `price`; owner, 2026-12-11). The program works out the
 * total in both written forms, the fewest coins for an amount, the trade, and the change with its coins.
 * Taps add or take away a coin (§12), the same change the count's slider makes; on `exchange` a tap on the coin is the
 * trade, `reveal`.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { CLOCKS_COINS_PLUGIN_VERSION } from "./clock-component.js";

export const COINS_COMPONENT_ID = "math/coins";
export const COINS_COMPONENT_FEATURE = "plugin:math/coins@1";

export const CURRENCIES = ["USD", "CNY", "GBP"] as const;
export type Currency = typeof CURRENCIES[number];
const QUESTIONS = ["total", "make", "exchange", "change"] as const;
type Question = typeof QUESTIONS[number];

/**
 * The most of one coin a card holds, the most kinds of coin, the largest amount to make, and the largest price or amount
 * paid (as `make`'s amount, owner 2026-12-11: a change needs at most one column per kind of coin and note, 12, and a
 * column past four pieces is drawn as one and "× n", so it always draws).
 */
export const COINS_LIMITS = Object.freeze({ count: 50, rows: 8, amount: 100_000, paid: 100_000 });

/**
 * Each currency's coins and notes in its smallest unit (decision 0040 table 5.1; sources: the US Mint and the Federal
 * Reserve, the People's Bank of China's fifth series, the Bank of England and the Royal Mint). USD's 100 is drawn as the
 * $1 note, CNY's 100 as the 1元 coin.
 */
type Denomination = { value: number; kind: "coin" | "note" };
const pieces = (coins: number[], notes: number[]): Denomination[] =>
  [...coins.map((value): Denomination => ({ value, kind: "coin" })), ...notes.map((value): Denomination => ({ value, kind: "note" }))];
export const DENOMINATIONS: Readonly<Record<Currency, readonly Denomination[]>> = Object.freeze({
  USD: pieces([1, 5, 10, 25, 50], [100, 200, 500, 1000, 2000, 5000, 10000]),
  CNY: pieces([1, 2, 5, 10, 50, 100], [500, 1000, 2000, 5000, 10000]),
  GBP: pieces([1, 2, 5, 10, 20, 50, 100, 200], [500, 1000, 2000, 5000]),
});

const valuesOf = (currency: Currency) => DENOMINATIONS[currency].map((each) => each.value);
/**
 * The coins and notes change is given in (owner, 2026-12-11): the everyday ones. US change has no half-dollar (50¢) and
 * no $2 note; Chinese and British change uses every coin and note of table 5.1.
 */
export const changeValues = (currency: Currency) => valuesOf(currency).filter((value) => currency !== "USD" || (value !== 50 && value !== 200));
/**
 * Every value a coin or note has in one of the three currencies (14), the only values a coin's value takes (owner,
 * 2026-12-10, option (a)): the schema then never lets the model write one that is no coin. A value of another currency
 * (25 in CNY) is still the component's to refuse, by name.
 */
export const COIN_VALUES: readonly number[] = Object.freeze([...new Set(Object.values(DENOMINATIONS).flatMap((list) => list.map((each) => each.value)))].sort((a, b) => a - b));

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: total (how much the coins make), make (an amount made from the coins given), exchange (one coin or note traded for smaller ones) or change (the change when an amount is paid for a price)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "currency", meaning: "the money: USD (cents and dollars), CNY (分, 角 and 元) or GBP (pence and pounds)", type: "choice", required: true, allowed: { choices: CURRENCIES }, access: "hidden" },
  {
    name: "coins", meaning: "the coins and notes, one row for each kind: its value in the smallest unit (25 for 25¢, 50 for 5角, 100 for £1) and how many. For make, the kinds the learner makes the amount from (count 0 to start)", type: "rows", required: false, allowed: { min_rows: 1, max_rows: COINS_LIMITS.rows }, access: "hidden",
    required_when: { parameter: "question", in: ["total", "make"] },
    rows: { fields: [
      { name: "value", meaning: "the coin's or note's value in the smallest unit", type: "integer", required: true, allowed: { min: 1, max: 10_000, values: COIN_VALUES }, access: "hidden" },
      { name: "count", meaning: "how many", type: "integer", required: true, allowed: { min: 0, max: COINS_LIMITS.count }, access: "adjustable" },
    ] },
  },
  { name: "amount", meaning: "the amount to make, in the smallest unit (65 for 65¢, 125 for $1.25)", type: "integer", required: false, allowed: { min: 1, max: COINS_LIMITS.amount }, access: "hidden", required_when: { parameter: "question", equals: "make" } },
  { name: "coin", meaning: "the coin or note traded, its value in the smallest unit", type: "integer", required: false, allowed: { min: 1, max: 10_000, values: COIN_VALUES }, access: "hidden", required_when: { parameter: "question", equals: "exchange" } },
  { name: "into", meaning: "the smaller coin it is traded into, its value in the smallest unit (1元 into 1角: coin 100, into 10)", type: "integer", required: false, allowed: { min: 1, max: 10_000, values: COIN_VALUES }, access: "hidden", required_when: { parameter: "question", equals: "exchange" } },
  { name: "price", meaning: "the price, in the smallest unit (72 for 72¢, 325 for $3.25)", type: "integer", required: false, allowed: { min: 1, max: COINS_LIMITS.paid }, access: "hidden", required_when: { parameter: "question", equals: "change" } },
  { name: "paid", meaning: "the amount paid, in the smallest unit (100 for $1, 500 for a $5 note)", type: "integer", required: false, allowed: { min: 1, max: COINS_LIMITS.paid }, access: "hidden", required_when: { parameter: "question", equals: "change" } },
  { name: "reveal", meaning: "the answer shown: the total (total), the coins after the trade (exchange), or the change and its coins (change); off, the total is ?, the coin is not yet traded, and the change is ? with its coins not yet given. For make, the amount the learner has put out is always written", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

const questionOf = (args: JsonObject): Question => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as Question : "total");
export const currencyOf = (args: JsonObject): Currency => ((CURRENCIES as readonly string[]).includes(String(args.currency)) ? args.currency as Currency : "USD");
const whole = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback);
export const rowsOf = (args: JsonObject): Array<{ value: number; count: number }> =>
  (Array.isArray(args.coins) ? args.coins as JsonObject[] : []).map((row) => ({ value: whole(row.value), count: Math.max(0, whole(row.count)) }));

/** A value as its coin is named (25¢, $1, 5角, 1元, 50p, £2): the card's, the controls' and the facts' one writer. */
export function denominationText(value: number, currency: Currency): string {
  if (currency === "USD") return value < 100 ? `${value}¢` : `$${value / 100}`;
  if (currency === "GBP") return value < 100 ? `${value}p` : `£${value / 100}`;
  if (value >= 100) return `${value / 100}元`;
  return value >= 10 ? `${value / 10}角` : `${value}分`;
}

/** A coin row's words (§14): the key of its `labels` entry and the number or symbol it is written with. */
export function coinRowLabel(value: number, currency: Currency): { key: string; values: { label: string } } {
  if (currency !== "CNY") return { key: "coins.*@coin", values: { label: denominationText(value, currency) } };
  if (value >= 100) return { key: "coins.*@yuan", values: { label: String(value / 100) } };
  return value >= 10 ? { key: "coins.*@jiao", values: { label: String(value / 10) } } : { key: "coins.*@fen", values: { label: String(value) } };
}

/**
 * Words the card writes, language-free (§14): a source text the runtime localizes and its values. Dollars, cents,
 * pounds and pence are written the same in every language (25¢, $1.25, 50p, £2); Chinese money is written 1元6角5分,
 * in English 1 yuan 6 jiao 5 fen, by the parts it has.
 */
export interface MoneyWords { source: string; values?: Record<string, number | string> }

export function moneyWords(amount: number, currency: Currency): MoneyWords {
  if (currency !== "CNY") return { source: moneyText(amount, currency) };
  const y = Math.floor(amount / 100), j = Math.floor((amount % 100) / 10), f = amount % 10;
  const source = `${y ? "{y}元" : ""}${j ? "{j}角" : ""}${f ? "{f}分" : ""}` || "{y}元";
  return { source, values: { y, j, f } };
}

/** A coin's or note's name on its face and its row (§14): 25¢, £2; 5角 (5 jiao) in the host's words. */
export function coinWords(value: number, currency: Currency): MoneyWords {
  const row = coinRowLabel(value, currency);
  return row.key === "coins.*@coin" ? { source: row.values.label } : { source: `{label}${row.key.endsWith("yuan") ? "元" : row.key.endsWith("jiao") ? "角" : "分"}`, values: row.values };
}

/**
 * An amount written (§5): `short` is how the card writes a total (65¢, $1.25; 1元2角5分; 65p, £1.25); `long` both ways,
 * for the facts (125¢ = $1.25; 1元2角5分 = 1.25元; 125p = £1.25).
 */
export function moneyText(amount: number, currency: Currency, form: "short" | "long" = "short"): string {
  const decimal = (value: number) => (value % 100 === 0 ? String(value / 100) : (value / 100).toFixed(2));
  if (currency === "CNY") {
    const yuan = Math.floor(amount / 100), jiao = Math.floor((amount % 100) / 10), fen = amount % 10;
    const parts = `${yuan ? `${yuan}元` : ""}${jiao ? `${jiao}角` : ""}${fen ? `${fen}分` : ""}` || "0元";
    return form === "long" ? `${parts} = ${decimal(amount)}元` : parts;
  }
  const small = currency === "USD" ? `${amount}¢` : `${amount}p`;
  const big = `${currency === "USD" ? "$" : "£"}${decimal(amount)}`;
  if (form === "long") return `${small} = ${big}`;
  return amount < 100 ? small : big;
}

/** The fewest coins and notes of `values` that make `amount` exactly (largest first), or undefined when none do. */
export function fewest(amount: number, values: readonly number[]): number[] | undefined {
  const best = new Array<number>(amount + 1).fill(Infinity);
  const last = new Array<number>(amount + 1).fill(0);
  best[0] = 0;
  for (let total = 1; total <= amount; total += 1) {
    for (const value of values) {
      if (value <= total && best[total - value]! + 1 < best[total]!) { best[total] = best[total - value]! + 1; last[total] = value; }
    }
  }
  if (!Number.isFinite(best[amount]!)) return undefined;
  const out: number[] = [];
  for (let total = amount; total > 0; total -= last[total]!) out.push(last[total]!);
  return out.sort((a, b) => b - a);
}

/**
 * The change (owner, 2026-12-11): what is left when `paid` pays `price`, in the fewest coins and notes of the currency,
 * largest first; `short` when the amount paid is less than the price (then there is no change).
 */
export function change(price: number, paid: number, currency: Currency): { amount: number; pieces: number[]; short: number } {
  if (paid < price) return { amount: 0, pieces: [], short: price - paid };
  const amount = paid - price;
  return { amount, pieces: amount ? fewest(amount, changeValues(currency)) ?? [] : [], short: 0 };
}

/** Counting up from the price to the amount paid with the change's coins, smallest first: 72¢ → 73¢ … → 75¢ → $1. */
export function countUp(price: number, pieces: readonly number[]): number[] {
  const steps = [price];
  for (const value of [...pieces].sort((a, b) => a - b)) steps.push(steps[steps.length - 1]! + value);
  return steps;
}

/** The trade (§5): `coin` into as many `into` as it holds, the rest in the fewest smaller coins. */
export function trade(coin: number, into: number, currency: Currency): { pieces: number[]; intoCount: number; settled?: "into_not_smaller" | "smallest" } {
  const smaller = valuesOf(currency).filter((value) => value < coin);
  if (!smaller.length) return { pieces: [coin], intoCount: 0, settled: "smallest" };
  if (into >= coin) return { pieces: fewest(coin, smaller) ?? [coin], intoCount: 0, settled: "into_not_smaller" };
  const intoCount = Math.floor(coin / into);
  const rest = coin - intoCount * into;
  return { pieces: [...new Array<number>(intoCount).fill(into), ...(rest ? fewest(rest, smaller) ?? [] : [])], intoCount };
}

function valid(args: JsonObject): true | { reason: string } {
  const currency = currencyOf(args);
  const known = valuesOf(currency);
  const list = known.map((value) => denominationText(value, currency)).join(", ");
  const wrong = (value: number) => `${value} is not a ${currency} coin or note: its values in the smallest unit are ${known.join(", ")} (${list})`;
  for (const row of rowsOf(args)) if (!known.includes(row.value)) return { reason: wrong(row.value) };
  for (const name of ["coin", "into"] as const) {
    if (typeof args[name] === "number" && !known.includes(whole(args[name]))) return { reason: `'${name}': ${wrong(whole(args[name]))}` };
  }
  const values = rowsOf(args).map((row) => row.value);
  if (new Set(values).size !== values.length) return { reason: "each kind of coin has one row: write its count once" };
  return true;
}

/**
 * At the call, the coins given for `make` can always make the amount (§0.6, §8): when they cannot, the largest coin of
 * the currency that makes it possible is added with a count of 0, recorded. With eight kinds already there is no room;
 * the card is drawn as written and its facts say the amount cannot be made from them.
 */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  if (changed !== undefined || questionOf(args) !== "make" || typeof args.amount !== "number") return { args, records: [] };
  const currency = currencyOf(args);
  const rows = rowsOf(args);
  const amount = whole(args.amount);
  const have = rows.map((row) => row.value);
  if (fewest(amount, have) || rows.length >= COINS_LIMITS.rows) return { args, records: [] };
  const added = valuesOf(currency).filter((value) => value <= amount && !have.includes(value)).sort((a, b) => b - a).find((value) => fewest(amount, [...have, value]));
  if (added === undefined) return { args, records: [] };
  // Named as the core names a written row (r1, r2 …), so its count has an address.
  const coins = [...(args.coins as JsonObject[]), { name: `r${rows.length + 1}`, value: added, count: 0 }];
  return { args: { ...args, coins }, records: [{ field: "coins", from: { values: have }, to: { values: [...have, added] }, reason: `the coins given could not make ${moneyText(amount, currency)}: ${denominationText(added, currency)} added` }] };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const records: SettleRecord[] = [];
  const before = previous ?? {};
  // One column per kind of coin the lesson writes (for change, per kind the change needs); the columns never change
  // under the learner (§6): the price and the amount paid are the lesson's.
  const question = questionOf(own);
  const result = question === "change" ? change(whole(own.price), whole(own.paid), currencyOf(own)) : undefined;
  const kinds = question === "exchange" ? 1 : result ? Math.max(1, new Set(result.pieces).size) : rowsOf(own).length;
  const columns = Math.max(kinds, typeof before.columns === "number" ? before.columns : 0);
  if (result) {
    if (result.short && before.short !== result.short) {
      records.push({ field: "paid", from: { paid: whole(own.paid) }, to: { change: 0 }, reason: `the amount paid is less than the price, by ${moneyText(result.short, currencyOf(own))}: there is no change` });
    }
    return { frame: { columns, ...(result.short ? { short: result.short } : {}) }, records };
  }
  if (questionOf(own) === "exchange") {
    const result = trade(whole(own.coin), whole(own.into), currencyOf(own));
    if (result.settled && before.settled !== result.settled) {
      records.push({ field: "into", from: { into: whole(own.into) }, to: { pieces: result.pieces }, reason: result.settled === "smallest" ? "there is no smaller coin or note" : "the coin it is traded into is not smaller: traded into the fewest smaller coins" });
    }
    return { frame: { columns, ...(result.settled ? { settled: result.settled } : {}) }, records };
  }
  return { frame: { columns }, records };
}

function limits(_args: JsonObject, _frame: JsonObject, address: ParameterAddress) {
  if (address.parameter.name === "reveal") return { type: "boolean" as const };
  if (address.row?.field.name === "count") return { type: "integer" as const, min: 0, max: COINS_LIMITS.count };
  return undefined;
}

/** One kind of coin as the card draws it: its row (the place a tap names), value, look, name and count. */
export interface CoinsColumn { row: number; value: number; kind: "coin" | "note"; words: MoneyWords; count: number; amount?: MoneyWords }

/** The picture (language-free): the columns largest first, the totals the card writes, the trade. */
export interface CoinsPicture {
  picture: "coins";
  question: Question;
  currency: Currency;
  /** The columns the card's size holds (§6). */
  room: number;
  columns: CoinsColumn[];
  /** The line under the columns: `total` (? while hidden), or `make`'s amount put out and the amount to make. */
  total?: { words?: MoneyWords; hidden: boolean };
  make?: { built: MoneyWords; target: MoneyWords; done: boolean };
  /** `exchange`: the coin, and the pieces it is traded into by kind (drawn only while `reveal` is on). */
  exchange?: { coin: Piece; pieces: Array<Piece & { count: number }>; traded: boolean };
  /**
   * `change`: the amount paid, the price and the change, with the change's coins by kind in the columns (drawn only
   * while `reveal` is on); `short` when the amount paid is less than the price.
   */
  change?: { paid: MoneyWords; price: MoneyWords; amount: MoneyWords; short: boolean; given: boolean };
  /** The card's heading (the board writes it above the picture, as a counters card's label). */
  label?: string;
}

type Piece = { value: number; kind: "coin" | "note"; words: MoneyWords };
const lookOf = (value: number, currency: Currency) => DENOMINATIONS[currency].find((each) => each.value === value)?.kind ?? "coin";

export function deriveCoins(args: JsonObject, frame: JsonObject): CoinsPicture {
  const currency = currencyOf(args);
  const question = questionOf(args);
  const reveal = args.reveal !== false;
  const room = typeof frame.columns === "number" ? frame.columns : 1;
  const piece = (value: number): Piece => ({ value, kind: lookOf(value, currency), words: coinWords(value, currency) });
  const base = { picture: "coins" as const, question, currency, room, ...(typeof args.title === "string" ? { label: args.title } : {}) };
  if (question === "exchange") {
    const coin = whole(args.coin);
    const result = trade(coin, whole(args.into), currency);
    const kinds = [...new Set(result.pieces)].map((value) => ({ ...piece(value), count: result.pieces.filter((each) => each === value).length }));
    return { ...base, columns: [], exchange: { coin: piece(coin), pieces: kinds, traded: reveal } };
  }
  if (question === "change") {
    const price = whole(args.price), paid = whole(args.paid);
    const result = change(price, paid, currency);
    const columns = [...new Set(result.pieces)].map((value, index): CoinsColumn => {
      const count = result.pieces.filter((each) => each === value).length;
      return { row: index, ...piece(value), count, amount: moneyWords(value * count, currency) };
    });
    return { ...base, columns: reveal ? columns : [], change: { paid: moneyWords(paid, currency), price: moneyWords(price, currency), amount: moneyWords(result.amount, currency), short: result.short > 0, given: reveal } };
  }
  const rows = rowsOf(args);
  // A total kept back keeps each column's amount back too: adding them up is the question.
  const columns = rows.map((row, index): CoinsColumn => ({ row: index, ...piece(row.value), count: row.count, ...(question === "total" && !reveal ? {} : { amount: moneyWords(row.value * row.count, currency) }) }))
    .sort((a, b) => b.value - a.value);
  const sum = rows.reduce((total, row) => total + row.value * row.count, 0);
  if (question === "make") {
    const target = whole(args.amount);
    return { ...base, columns, make: { built: moneyWords(sum, currency), target: moneyWords(target, currency), done: sum === target } };
  }
  return { ...base, columns, total: { ...(reveal ? { words: moneyWords(sum, currency) } : {}), hidden: !reveal } };
}

function facts(args: JsonObject): ComponentFact[] {
  const currency = currencyOf(args);
  const question = questionOf(args);
  if (question === "exchange") {
    const coin = whole(args.coin), into = whole(args.into);
    const result = trade(coin, into, currency);
    const rest = result.settled ? [] : result.pieces.slice(result.intoCount);
    return [
      { name: "into_count", value: result.intoCount, text: String(result.intoCount), meaning: `how many ${denominationText(into, currency)} one ${denominationText(coin, currency)} is traded into` },
      { name: "pieces", value: result.pieces.map((value) => denominationText(value, currency)).join(" + "), text: result.pieces.map((value) => denominationText(value, currency)).join(" + "), meaning: result.settled === "smallest" ? "there is no smaller coin or note" : "the coins and notes after the trade" },
      ...(rest.length ? [{ name: "rest", value: rest.map((value) => denominationText(value, currency)).join(" + "), text: rest.map((value) => denominationText(value, currency)).join(" + "), meaning: "what makes up the rest, in the fewest smaller coins" } as ComponentFact] : []),
    ];
  }
  if (question === "change") return changeFacts(whole(args.price), whole(args.paid), currency);
  const rows = rowsOf(args);
  const sum = rows.reduce((total, row) => total + row.value * row.count, 0);
  const each: ComponentFact[] = rows.map((row) => ({ name: `amount_${row.value}`, value: row.value * row.count, text: moneyText(row.value * row.count, currency), meaning: `what the ${row.count} × ${denominationText(row.value, currency)} make` }));
  if (question === "total") return [{ name: "total", value: sum, text: moneyText(sum, currency, "long"), meaning: "how much the coins and notes make together" }, ...each];
  const target = whole(args.amount);
  const best = fewest(target, valuesOf(currency)) ?? [];
  const given = fewest(target, rows.map((row) => row.value));
  return [
    { name: "target", value: target, text: moneyText(target, currency, "long"), meaning: "the amount to make" },
    { name: "fewest", value: best.length, text: best.map((value) => denominationText(value, currency)).join(" + "), meaning: `the fewest coins and notes of the currency that make it (${best.length})` },
    { name: "built", value: sum, text: moneyText(sum, currency, "long"), meaning: "the amount put out now" },
    { name: "reachable", value: given !== undefined ? "yes" : "no", text: given ? given.map((value) => denominationText(value, currency)).join(" + ") : `these coins cannot make ${moneyText(target, currency)}`, meaning: "the fewest of the coins given that make it, or that they cannot" },
  ];
}

/** `change`'s facts: the price, the amount paid, the change, its fewest coins and the count up from the price. */
function changeFacts(price: number, paid: number, currency: Currency): ComponentFact[] {
  const result = change(price, paid, currency);
  const pieces = result.pieces.map((value) => denominationText(value, currency)).join(" + ");
  const steps = countUp(price, result.pieces).map((value) => moneyText(value, currency)).join(" → ");
  return [
    { name: "price", value: price, text: moneyText(price, currency, "long"), meaning: "the price" },
    { name: "paid", value: paid, text: moneyText(paid, currency, "long"), meaning: "the amount paid" },
    result.short
      ? { name: "change", value: 0, text: `no change: the amount paid is ${moneyText(result.short, currency)} less than the price`, meaning: "the change" }
      : { name: "change", value: result.amount, text: moneyText(result.amount, currency, "long"), meaning: "the change: the amount paid take away the price" },
    ...(result.pieces.length ? [
      { name: "change_coins", value: result.pieces.length, text: pieces, meaning: `the change in the fewest coins and notes (${result.pieces.length})` } as ComponentFact,
      { name: "count_up", value: steps, text: steps, meaning: "counting up from the price to the amount paid with the change's coins, smallest first" } as ComponentFact,
    ] : []),
  ];
}

/**
 * A tap changes one count (§12): a column's + adds a coin, its − takes one away (the place is the row's, whatever order
 * the columns are drawn in); on `exchange` a tap on the coin is the trade (`reveal`). Past 0 or 50 a tap changes nothing.
 */
function tap(args: JsonObject, _frame: JsonObject, piece: { kind: string; place: number }) {
  if (questionOf(args) === "exchange") return piece.kind === "trade" ? { path: "reveal", value: args.reveal === false } : undefined;
  if (questionOf(args) === "change") return undefined;
  const row = rowsOf(args)[piece.place];
  if (!row) return undefined;
  const path = `coins.r${piece.place + 1}.count`;
  if (piece.kind === "add") return row.count < COINS_LIMITS.count ? { path, value: row.count + 1 } : undefined;
  if (piece.kind === "remove") return row.count > 0 ? { path, value: row.count - 1 } : undefined;
  return undefined;
}

export const COINS_COMPONENT: ComponentDefinition = {
  id: COINS_COMPONENT_ID,
  major: 1,
  feature: COINS_COMPONENT_FEATURE,
  plugin: { id: "math", version: CLOCKS_COINS_PLUGIN_VERSION },
  meaning: "coins and notes of one currency in columns: counting a set, making an amount, trading a coin for smaller ones, or giving change, with the totals written",
  signature: SIGNATURE,
  labels: { reveal: "写出答案", "reveal?question=exchange": "换开", coins: "钱", "coins.*@coin": "{label}", "coins.*@yuan": "{label}元", "coins.*@jiao": "{label}角", "coins.*@fen": "{label}分" },
  // A row is named by its coin, never with a measure word (§14): 25¢, $1, 50p and £2 as written in every language;
  // 1元, 5角 and 2分 in the host's words (1 yuan, 5 jiao, 2 fen).
  rowLabel: (args, parameter, index) => (parameter === "coins" ? coinRowLabel(rowsOf(args)[index]?.value ?? 0, currencyOf(args)) : undefined),
  valid,
  dependents,
  settle,
  limits,
  derive: (args, frame) => deriveCoins(args, frame) as unknown as JsonObject,
  facts,
  tap,
};
