// A small, safe formula language for character sheets. No eval: text is
// tokenized, parsed into a tree and walked. Values are numbers (true = 1,
// false = 0); strings only appear as arguments, e.g. has("Cowboy").
//
//   [Körperkraft Mod] + #Agilität * 2        references (names, any case)
//   rounddown(([Agilität] + [Körperkraft Mod] - 10) / 2)
//   if([Revolver] >= 10, 5, 0)               conditions: = != < > <= >=, and/or/not
//   switch([Level], 1, 2, 5, 3, 0)           value, case, result, …, default
//   max(a, b, …), min(…), abs(x), clamp(x, lo, hi), round(x[, digits])
//   roundup / rounddown (also ceil / floor, aufrunden / abrunden, wenn)
//   has("Cowboy")                            1 if the character has that entry
//
// A leading "=" and CSO-style braces ={ … } are accepted.

export type FormulaNode =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "ref"; name: string }
  | { t: "un"; op: "-" | "+" | "not"; a: FormulaNode }
  | { t: "bin"; op: string; a: FormulaNode; b: FormulaNode }
  | { t: "call"; fn: string; args: FormulaNode[] };

export class FormulaError extends Error {
  at: number;
  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}

type Tok =
  | { k: "num"; v: number; at: number }
  | { k: "str"; v: string; at: number }
  | { k: "ref"; v: string; at: number }
  | { k: "id"; v: string; at: number }
  | { k: "op"; v: string; at: number }
  | { k: "end"; at: number };

const MAX_LEN = 2000;
const MAX_DEPTH = 60;
const NAME_CHAR = /[\p{L}\p{N}_.']/u;

/** Normal form of a reference name: lower case, single spaces. */
export function refKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de");
}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) { i++; continue; }
    const at = i;
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j]!)) j++;
      const text = src.slice(i, j);
      const v = Number(text);
      if (!Number.isFinite(v)) throw new FormulaError(`Bad number "${text}"`, at);
      out.push({ k: "num", v, at });
      i = j;
      continue;
    }
    if (c === '"' || c === "„" || c === "“") {
      let j = i + 1;
      while (j < src.length && !['"', "“", "”"].includes(src[j]!)) j++;
      if (j >= src.length) throw new FormulaError("A text in quotes is not closed", at);
      out.push({ k: "str", v: src.slice(i + 1, j), at });
      i = j + 1;
      continue;
    }
    if (c === "[") {
      const j = src.indexOf("]", i);
      if (j < 0) throw new FormulaError("A [name] is not closed with ]", at);
      const name = src.slice(i + 1, j).trim();
      if (!name) throw new FormulaError("Empty [ ]", at);
      out.push({ k: "ref", v: name, at });
      i = j + 1;
      continue;
    }
    if (c === "#") {
      let j = i + 1;
      while (j < src.length && NAME_CHAR.test(src[j]!)) j++;
      const name = src.slice(i + 1, j);
      if (!name) throw new FormulaError("# needs a name after it (use [Name] for names with spaces)", at);
      out.push({ k: "ref", v: name, at });
      i = j;
      continue;
    }
    if (/[\p{L}_]/u.test(c)) {
      let j = i;
      while (j < src.length && NAME_CHAR.test(src[j]!)) j++;
      out.push({ k: "id", v: src.slice(i, j), at });
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["<=", ">=", "!=", "<>", "==", "&&", "||"].includes(two)) {
      out.push({ k: "op", v: two, at });
      i += 2;
      continue;
    }
    if ("+-*/%^()<>=,!{};".includes(c)) {
      out.push({ k: "op", v: c === "{" ? "(" : c === "}" ? ")" : c === ";" ? "," : c, at });
      i++;
      continue;
    }
    throw new FormulaError(`Unexpected "${c}"`, at);
  }
  out.push({ k: "end", at: src.length });
  return out;
}

const WORD_OPS: Record<string, string> = { and: "and", und: "and", or: "or", oder: "or", not: "not", nicht: "not" };

const FN_ALIASES: Record<string, string> = {
  round: "round", runden: "round",
  roundup: "roundup", ceil: "roundup", aufrunden: "roundup",
  rounddown: "rounddown", floor: "rounddown", abrunden: "rounddown",
  if: "if", wenn: "if",
  switch: "switch",
  max: "max", min: "min", abs: "abs", clamp: "clamp",
  has: "has", hat: "has",
};

/** The functions, for buttons and help text. */
export const FORMULA_FUNCTIONS: { name: string; insert: string; hint: string }[] = [
  { name: "round", insert: "round()", hint: "Round to the nearest whole number" },
  { name: "roundup", insert: "roundup()", hint: "Round up" },
  { name: "rounddown", insert: "rounddown()", hint: "Round down" },
  { name: "if", insert: "if( , , )", hint: "if(condition, then, else)" },
  { name: "switch", insert: "switch( , , )", hint: "switch(value, case, result, …, default)" },
  { name: "max", insert: "max( , )", hint: "The largest value" },
  { name: "min", insert: "min( , )", hint: "The smallest value" },
  { name: "has", insert: 'has("")', hint: "1 if the character has that entry, else 0" },
];

class Parser {
  private p = 0;
  private toks: Tok[];
  constructor(toks: Tok[]) {
    this.toks = toks;
  }
  private peek() { return this.toks[this.p]!; }
  private next() { return this.toks[this.p++]!; }
  private isOp(v: string) { const t = this.peek(); return t.k === "op" && t.v === v; }
  private isWord(w: string) { const t = this.peek(); return t.k === "id" && WORD_OPS[t.v.toLowerCase()] === w; }
  private expect(v: string) {
    const t = this.next();
    if (t.k !== "op" || t.v !== v) throw new FormulaError(`Expected "${v}"`, t.at);
  }

  parse(): FormulaNode {
    const n = this.or(0);
    const t = this.peek();
    if (t.k !== "end") throw new FormulaError("Unexpected text after the formula", t.at);
    return n;
  }
  private guard(d: number) {
    if (d > MAX_DEPTH) throw new FormulaError("The formula is nested too deeply", this.peek().at);
  }
  private or(d: number): FormulaNode {
    let a = this.and(d);
    while (this.isOp("||") || this.isWord("or")) { this.next(); a = { t: "bin", op: "or", a, b: this.and(d) }; }
    return a;
  }
  private and(d: number): FormulaNode {
    let a = this.cmp(d);
    while (this.isOp("&&") || this.isWord("and")) { this.next(); a = { t: "bin", op: "and", a, b: this.cmp(d) }; }
    return a;
  }
  private cmp(d: number): FormulaNode {
    const a = this.add(d);
    const t = this.peek();
    if (t.k === "op" && ["=", "==", "!=", "<>", "<", ">", "<=", ">="].includes(t.v)) {
      this.next();
      const op = t.v === "==" ? "=" : t.v === "<>" ? "!=" : t.v;
      return { t: "bin", op, a, b: this.add(d) };
    }
    return a;
  }
  private add(d: number): FormulaNode {
    let a = this.mul(d);
    while (this.isOp("+") || this.isOp("-")) { const op = this.next() as { v: string }; a = { t: "bin", op: op.v, a, b: this.mul(d) }; }
    return a;
  }
  private mul(d: number): FormulaNode {
    let a = this.unary(d);
    while (this.isOp("*") || this.isOp("/") || this.isOp("%")) { const op = this.next() as { v: string }; a = { t: "bin", op: op.v, a, b: this.unary(d) }; }
    return a;
  }
  private unary(d: number): FormulaNode {
    this.guard(d);
    if (this.isOp("-") || this.isOp("+")) { const op = (this.next() as { v: "-" | "+" }).v; return { t: "un", op, a: this.unary(d + 1) }; }
    if (this.isOp("!") || this.isWord("not")) { this.next(); return { t: "un", op: "not", a: this.unary(d + 1) }; }
    const base = this.primary(d);
    if (this.isOp("^")) { this.next(); return { t: "bin", op: "^", a: base, b: this.unary(d + 1) }; }
    return base;
  }
  private primary(d: number): FormulaNode {
    this.guard(d);
    const t = this.next();
    if (t.k === "num") return { t: "num", v: t.v };
    if (t.k === "str") return { t: "str", v: t.v };
    if (t.k === "ref") return { t: "ref", name: t.v };
    if (t.k === "op" && t.v === "(") {
      const n = this.or(d + 1);
      this.expect(")");
      return n;
    }
    if (t.k === "id") {
      const lower = t.v.toLowerCase();
      if (this.isOp("(")) {
        const fn = FN_ALIASES[lower];
        if (!fn) throw new FormulaError(`Unknown function "${t.v}"`, t.at);
        this.next();
        const args: FormulaNode[] = [];
        if (!this.isOp(")")) {
          do { args.push(this.or(d + 1)); } while (this.isOp(",") && this.next());
        }
        this.expect(")");
        checkArity(fn, args.length, t.at);
        return { t: "call", fn, args };
      }
      if (lower === "true" || lower === "wahr") return { t: "num", v: 1 };
      if (lower === "false" || lower === "falsch") return { t: "num", v: 0 };
      return { t: "ref", name: t.v };
    }
    if (t.k === "end") throw new FormulaError("The formula ends too early", t.at);
    throw new FormulaError(`Unexpected "${(t as { v: string }).v}"`, t.at);
  }
}

function checkArity(fn: string, n: number, at: number) {
  const [lo, hi] = ({
    round: [1, 2], roundup: [1, 1], rounddown: [1, 1], if: [2, 3], switch: [3, 99],
    max: [1, 99], min: [1, 99], abs: [1, 1], clamp: [3, 3], has: [1, 1],
  } as Record<string, [number, number]>)[fn]!;
  if (n < lo || n > hi) throw new FormulaError(`${fn}() takes ${lo === hi ? lo : `${lo} to ${hi}`} values, not ${n}`, at);
}

/** Text → tree. Throws FormulaError. Empty text = null. */
export function parseFormula(src: string): FormulaNode | null {
  let s = String(src ?? "");
  if (s.length > MAX_LEN) throw new FormulaError("The formula is too long", MAX_LEN);
  s = s.trim();
  if (s.startsWith("=")) s = s.slice(1);
  if (!s.trim()) return null;
  return new Parser(tokenize(s)).parse();
}

/** Every name a formula refers to (as written), incl. has("…") names. */
export function formulaRefs(node: FormulaNode | null): { refs: string[]; has: string[] } {
  const refs = new Set<string>();
  const has = new Set<string>();
  const walk = (n: FormulaNode) => {
    if (n.t === "ref") refs.add(n.name);
    else if (n.t === "un") walk(n.a);
    else if (n.t === "bin") { walk(n.a); walk(n.b); }
    else if (n.t === "call") {
      if (n.fn === "has" && n.args[0]?.t === "str") has.add(n.args[0].v);
      n.args.forEach(walk);
    }
  };
  if (node) walk(node);
  return { refs: [...refs], has: [...has] };
}

export type Scope = {
  /** The value of a reference; undefined = unknown name. */
  get(name: string): number | undefined;
  /** has("…"). */
  has?(name: string): boolean;
};

const num = (v: number) => (Number.isFinite(v) ? v : 0);

/** Walks a tree. Unknown names count as 0 and are reported in `missing`. */
export function evalFormula(node: FormulaNode | null, scope: Scope, missing?: Set<string>): number {
  if (!node) return 0;
  const ev = (n: FormulaNode): number => {
    switch (n.t) {
      case "num": return n.v;
      case "str": return 0;
      case "ref": {
        const v = scope.get(n.name);
        if (v === undefined) { missing?.add(n.name); return 0; }
        return num(v);
      }
      case "un": {
        const a = ev(n.a);
        return n.op === "-" ? -a : n.op === "not" ? (a ? 0 : 1) : a;
      }
      case "bin": {
        if (n.op === "and") return ev(n.a) && ev(n.b) ? 1 : 0;
        if (n.op === "or") return ev(n.a) || ev(n.b) ? 1 : 0;
        const a = ev(n.a);
        const b = ev(n.b);
        switch (n.op) {
          case "+": return a + b;
          case "-": return a - b;
          case "*": return a * b;
          case "/": return b === 0 ? 0 : a / b;
          case "%": return b === 0 ? 0 : a % b;
          case "^": return num(a ** b);
          case "=": return Math.abs(a - b) < 1e-9 ? 1 : 0;
          case "!=": return Math.abs(a - b) >= 1e-9 ? 1 : 0;
          case "<": return a < b ? 1 : 0;
          case ">": return a > b ? 1 : 0;
          case "<=": return a <= b + 1e-9 ? 1 : 0;
          case ">=": return a >= b - 1e-9 ? 1 : 0;
        }
        return 0;
      }
      case "call": {
        const A = n.args;
        switch (n.fn) {
          case "if": return ev(A[0]!) ? ev(A[1]!) : A[2] ? ev(A[2]) : 0;
          case "switch": {
            const v = ev(A[0]!);
            let i = 1;
            for (; i + 1 < A.length; i += 2) if (Math.abs(ev(A[i]!) - v) < 1e-9) return ev(A[i + 1]!);
            return i < A.length ? ev(A[i]!) : 0;
          }
          case "has": {
            const arg = A[0]!;
            const name = arg.t === "str" || arg.t === "ref" ? (arg.t === "str" ? arg.v : arg.name) : "";
            return name && scope.has?.(name) ? 1 : 0;
          }
        }
        const v = A.map(ev);
        switch (n.fn) {
          case "round": {
            const f = 10 ** Math.max(0, Math.min(6, Math.trunc(v[1] ?? 0)));
            return Math.round(v[0]! * f) / f;
          }
          case "roundup": return Math.ceil(v[0]! - 1e-9);
          case "rounddown": return Math.floor(v[0]! + 1e-9);
          case "max": return Math.max(...v);
          case "min": return Math.min(...v);
          case "abs": return Math.abs(v[0]!);
          case "clamp": return Math.min(Math.max(v[0]!, v[1]!), v[2]!);
        }
        return 0;
      }
    }
  };
  return num(ev(node));
}

/** Parse and say what's wrong, for the editor. */
export function checkFormula(src: string, known?: (name: string) => boolean): { ok: true; refs: string[]; unknown: string[] } | { ok: false; error: string; at: number } {
  try {
    const node = parseFormula(src);
    const { refs, has } = formulaRefs(node);
    const unknown = known ? [...refs, ...has].filter((r) => !known(r)) : [];
    return { ok: true, refs, unknown };
  } catch (e) {
    if (e instanceof FormulaError) return { ok: false, error: e.message, at: e.at };
    return { ok: false, error: String(e), at: 0 };
  }
}

/** One-off: parse + evaluate, 0 on errors. */
export function calc(src: string, scope: Scope): number {
  try {
    return evalFormula(parseFormula(src), scope);
  } catch {
    return 0;
  }
}

/** Number shown to people: at most 2 decimals, German or English comma. */
export function fmtNum(v: number, lang: "en" | "de" = "en"): string {
  const r = Math.round(v * 100) / 100;
  return lang === "de" ? String(r).replace(".", ",") : String(r);
}
