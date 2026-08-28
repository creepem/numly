/**
 * numly — tiny, typed number formatting.
 * A modern alternative to Numeral.js.
 */

export type RoundFn = (value: number) => number;

export interface NumlyLocale {
  delimiters: { thousands: string; decimal: string };
  abbreviations: { thousand: string; million: string; billion: string; trillion: string };
  ordinal: (value: number) => string;
  currency: { symbol: string };
}

const en: NumlyLocale = {
  delimiters: { thousands: ",", decimal: "." },
  abbreviations: { thousand: "k", million: "m", billion: "b", trillion: "t" },
  ordinal(value) {
    const abs = Math.abs(Math.round(value));
    const tens = abs % 100;
    if (tens >= 11 && tens <= 13) return "th";
    switch (abs % 10) {
      case 1: return "st";
      case 2: return "nd";
      case 3: return "rd";
      default: return "th";
    }
  },
  currency: { symbol: "$" },
};

const ko: NumlyLocale = {
  delimiters: { thousands: ",", decimal: "." },
  abbreviations: { thousand: "천", million: "백만", billion: "십억", trillion: "조" },
  ordinal: () => "번째",
  currency: { symbol: "₩" },
};

const locales: Record<string, NumlyLocale> = { en, ko };
let currentLocale = "en";

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB", "PB", "EB"];
const IBYTE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"];

/** Round `value` to `decimals` places without float artifacts (0.615 → 0.62). */
function roundTo(value: number, decimals: number, round: RoundFn): number {
  const factor = 10 ** decimals;
  return round(Number((value * factor).toPrecision(15))) / factor;
}

function group(intStr: string, sep: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

function formatTime(value: number): string {
  const neg = value < 0 ? "-" : "";
  let total = Math.round(Math.abs(value));
  const hours = Math.floor(total / 3600);
  total -= hours * 3600;
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${neg}${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Format `value` according to a Numeral.js-style `pattern`.
 *
 * format(1234.5, "0,0.00") === "1,234.50"
 */
export function format(
  value: number,
  pattern = "0,0",
  round: RoundFn = Math.round,
  localeCode?: string,
): string {
  const loc = locales[localeCode ?? currentLocale] ?? en;

  if (pattern.includes(":")) return formatTime(value);

  let v = value;
  let rest = pattern;
  let prefix = "";
  let suffix = "";

  // exponential (before "+" handling — "e+0" contains a plus)
  const expMatch = rest.match(/e[+-]0+/);
  if (expMatch) {
    rest = rest.replace(expMatch[0], "");
    const [mantissa, exp] = v.toExponential().split("e") as [string, string];
    const expSign = exp.startsWith("-") ? "" : "+";
    v = Number(mantissa);
    suffix = `e${expSign}${Number(exp)}` + suffix;
  }

  // parentheses for negatives
  const useParens = rest.includes("(");
  rest = rest.replace(/[()]/g, "");

  // forced plus sign
  const forcePlus = rest.includes("+");
  rest = rest.replace(/\+/g, "");

  // currency
  const dollarIdx = rest.indexOf("$");
  let currencyPrefix = "";
  let currencySuffix = "";
  if (dollarIdx !== -1) {
    const before = dollarIdx < rest.indexOf("0");
    const symbol = loc.currency.symbol;
    if (before) {
      currencyPrefix = rest.startsWith("$ ") ? `${symbol} ` : symbol;
      rest = rest.replace(/^\$\s?/, "");
    } else {
      currencySuffix = rest.endsWith(" $") ? ` ${symbol}` : symbol;
      rest = rest.replace(/\s?\$$/, "");
    }
  }

  // percent
  if (rest.includes("%")) {
    v *= 100;
    suffix = (rest.includes(" %") ? " %" : "%") + suffix;
    rest = rest.replace(/\s?%/, "");
  }

  // bytes: "ib" = binary (KiB), "b" = decimal (KB)
  const byteMatch = rest.match(/( ?)(ib|b)/);
  if (byteMatch) {
    const binaryBytes = byteMatch[2] === "ib";
    const units = binaryBytes ? IBYTE_UNITS : BYTE_UNITS;
    const base = binaryBytes ? 1024 : 1000;
    const space = byteMatch[1] ?? "";
    const abs = Math.abs(v);
    let power = abs > 0 ? Math.floor(Math.log(abs) / Math.log(base)) : 0;
    power = Math.min(Math.max(power, 0), units.length - 1);
    v /= base ** power;
    suffix = space + (units[power] ?? "") + suffix;
    rest = rest.replace(/\s?i?b/, "");
  }

  // abbreviation: k / m / b / t (locale-aware labels)
  if (rest.includes("a")) {
    const space = rest.includes(" a") ? " " : "";
    const abs = Math.abs(v);
    let label = "";
    if (abs >= 1e12) { v /= 1e12; label = loc.abbreviations.trillion; }
    else if (abs >= 1e9) { v /= 1e9; label = loc.abbreviations.billion; }
    else if (abs >= 1e6) { v /= 1e6; label = loc.abbreviations.million; }
    else if (abs >= 1e3) { v /= 1e3; label = loc.abbreviations.thousand; }
    suffix = space + label + suffix;
    rest = rest.replace(/\s?a/, "");
  }

  // ordinal
  if (rest.includes("o")) {
    suffix = loc.ordinal(v) + suffix;
    rest = rest.replace(/\s?o/, "");
  }

  // numeric core: "<int>[.<decimals>]" where decimals may contain [optional] zeros
  const dotIdx = rest.search(/\[?\./);
  const intPat = dotIdx === -1 ? rest : rest.slice(0, dotIdx);
  const decPat = dotIdx === -1 ? "" : rest.slice(dotIdx);
  const allDecimalsOptional = decPat.startsWith("[.");

  let mandatory = 0;
  let optional = 0;
  let inBracket = allDecimalsOptional;
  for (const ch of decPat) {
    if (ch === "[") inBracket = true;
    else if (ch === "]") inBracket = false;
    else if (ch === "0") {
      if (inBracket || allDecimalsOptional) optional++;
      else mandatory++;
    }
  }
  const totalDecimals = mandatory + optional;

  v = roundTo(v, totalDecimals, round);

  const negative = v < 0;
  const abs = Math.abs(v);
  const fixed = abs.toFixed(totalDecimals);
  let [intStr, decStr = ""] = fixed.split(".") as [string, string?];

  // trim optional trailing zeros
  if (optional > 0) {
    let keep = decStr.length;
    while (keep > mandatory && decStr[keep - 1] === "0") keep--;
    decStr = decStr.slice(0, keep);
  }

  // leading zero padding: "000" pads, "0,0" is just grouping
  const padTo = intPat.includes(",") ? 0 : (intPat.match(/0/g) ?? []).length;
  if (intStr.length < padTo) intStr = intStr.padStart(padTo, "0");

  if (intPat.includes(",")) intStr = group(intStr, loc.delimiters.thousands);

  let out = intStr + (decStr ? loc.delimiters.decimal + decStr : "");
  out = currencyPrefix + out + currencySuffix;

  if (negative) {
    out = useParens ? `(${out})` : `-${out}`;
  } else if (forcePlus && v > 0) {
    out = `+${out}`;
  }

  return prefix + out + suffix;
}

/**
 * Parse a formatted string back into a number.
 *
 * unformat("1,000.5") === 1000.5
 * unformat("($1.23)") === -1.23
 * unformat("1.2m")    === 1200000
 */
export function unformat(input: string, localeCode?: string): number {
  const loc = locales[localeCode ?? currentLocale] ?? en;
  let str = String(input).trim();
  if (str === "") return 0;

  // time
  if (/^-?\d+:\d{1,2}(:\d{1,2})?$/.test(str)) {
    const neg = str.startsWith("-") ? -1 : 1;
    const parts = str.replace("-", "").split(":").map(Number);
    let seconds = 0;
    for (const part of parts) seconds = seconds * 60 + part;
    return neg * seconds;
  }

  let sign = 1;
  if (str.startsWith("(") && str.endsWith(")")) {
    sign = -1;
    str = str.slice(1, -1);
  }
  str = str.replace(loc.currency.symbol, "").trim();
  if (str.startsWith("-")) {
    sign = -1;
    str = str.slice(1);
  } else if (str.startsWith("+")) {
    str = str.slice(1);
  }

  let multiplier = 1;

  if (str.endsWith("%")) {
    multiplier /= 100;
    str = str.slice(0, -1).trim();
  }

  // byte units (longest match first)
  const byteUnits = [...IBYTE_UNITS.slice(1), ...BYTE_UNITS.slice(1), "B"];
  for (const unit of byteUnits) {
    if (str.endsWith(unit)) {
      const list = unit.includes("i") ? IBYTE_UNITS : BYTE_UNITS;
      const power = list.indexOf(unit);
      if (power !== -1) {
        multiplier *= (unit.includes("i") ? 1024 : 1000) ** power;
        str = str.slice(0, -unit.length).trim();
      }
      break;
    }
  }

  // abbreviations (longest label first, so "백만" wins over "만")
  const abbrevs: [string, number][] = [
    [loc.abbreviations.trillion, 1e12],
    [loc.abbreviations.billion, 1e9],
    [loc.abbreviations.million, 1e6],
    [loc.abbreviations.thousand, 1e3],
  ].sort((a, b) => String(b[0]).length - String(a[0]).length) as [string, number][];
  for (const [label, factor] of abbrevs) {
    if (label && str.endsWith(label)) {
      // the label must follow the number itself ("1.2m"), not another
      // letter — otherwise "1st" would match trillion's "t"
      const stem = str.slice(0, -label.length).trim();
      if (!/[\d.]$/.test(stem)) continue;
      multiplier *= factor;
      str = stem;
      break;
    }
  }

  str = str
    .split(loc.delimiters.thousands).join("")
    .split(loc.delimiters.decimal).join(".")
    .replace(/[^\d.eE+-]+$/, ""); // trailing ordinal suffixes like "st" / "번째"

  const parsed = parseFloat(str);
  return Number.isNaN(parsed) ? 0 : sign * parsed * multiplier;
}

function decimalPlaces(value: number): number {
  const str = String(value);
  const eIdx = str.indexOf("e-");
  if (eIdx !== -1) return Number(str.slice(eIdx + 2));
  const dotIdx = str.indexOf(".");
  return dotIdx === -1 ? 0 : str.length - dotIdx - 1;
}

/** Float-safe arithmetic (0.1 + 0.2 → 0.3). */
function operate(a: number, b: number, op: (x: number, y: number) => number): number {
  const factor = 10 ** Math.max(decimalPlaces(a), decimalPlaces(b));
  return op(Math.round(a * factor), Math.round(b * factor)) / factor;
}

export class Num {
  private _value: number;

  constructor(input?: number | string | Num | null) {
    if (input instanceof Num) this._value = input.value();
    else if (typeof input === "string") this._value = unformat(input);
    else if (typeof input === "number" && !Number.isNaN(input)) this._value = input;
    else this._value = 0;
  }

  value(): number {
    return this._value;
  }

  set(value: number | string): this {
    this._value = new Num(value).value();
    return this;
  }

  format(pattern?: string, round?: RoundFn): string {
    return format(this._value, pattern, round);
  }

  add(other: number | string | Num): this {
    this._value = operate(this._value, new Num(other).value(), (x, y) => x + y);
    return this;
  }

  subtract(other: number | string | Num): this {
    this._value = operate(this._value, new Num(other).value(), (x, y) => x - y);
    return this;
  }

  multiply(other: number | string | Num): this {
    const b = new Num(other).value();
    const factor = 10 ** (decimalPlaces(this._value) + decimalPlaces(b));
    this._value =
      (Math.round(this._value * 10 ** decimalPlaces(this._value)) *
        Math.round(b * 10 ** decimalPlaces(b))) /
      factor;
    return this;
  }

  divide(other: number | string | Num): this {
    this._value = this._value / new Num(other).value();
    return this;
  }

  difference(other: number | string | Num): number {
    return Math.abs(operate(this._value, new Num(other).value(), (x, y) => x - y));
  }

  clone(): Num {
    return new Num(this._value);
  }

  valueOf(): number {
    return this._value;
  }

  toString(): string {
    return this.format();
  }
}

interface NumlyStatic {
  (input?: number | string | Num | null): Num;
  /** Get the current locale code, or switch locale: `numly.locale("ko")`. */
  locale(code?: string): string;
  /** Register a custom locale. */
  register(code: string, definition: NumlyLocale): void;
  /** All registered locales. */
  locales: Record<string, NumlyLocale>;
  format: typeof format;
  unformat: typeof unformat;
  version: string;
}

const numly = ((input?: number | string | Num | null) => new Num(input)) as NumlyStatic;

numly.locale = (code?: string): string => {
  if (code !== undefined) {
    if (!locales[code]) throw new Error(`numly: unknown locale "${code}"`);
    currentLocale = code;
  }
  return currentLocale;
};

numly.register = (code: string, definition: NumlyLocale): void => {
  locales[code] = definition;
};

numly.locales = locales;
numly.format = format;
numly.unformat = unformat;
numly.version = "1.0.0";

export default numly;
