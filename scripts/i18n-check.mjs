// Lists English text that has no German yet. Run: npm run i18n:check
//  - every t("…") whose text is missing from the German dictionaries
//  - text written straight into JSX (not wrapped in t()), which can never be translated
// Dictionaries: src/i18n/de/*.ts and src/modules/*/de.ts.
// Mark an element data-no-i18n (as on the LiF site) when its text is meant to stay as written.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "src");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk(src);
const isDict = (f) => /[\\/]i18n[\\/]de[\\/][^\\/]+\.ts$/.test(f) || /[\\/]modules[\\/][^\\/]+[\\/]de\.ts$/.test(f);
const parse = (f) => ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const text = (n) => (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : null);

const german = new Map();
for (const f of files.filter(isDict)) {
  const visit = (n) => {
    if (ts.isPropertyAssignment(n)) {
      const k = ts.isStringLiteral(n.name) || ts.isIdentifier(n.name) ? n.name.text : null;
      if (k !== null) german.set(k, path.relative(root, f));
    }
    ts.forEachChild(n, visit);
  };
  visit(parse(f));
}

const missing = [];
const raw = [];
const ATTRS = new Set(["placeholder", "title", "aria-label", "alt", "label"]);
const looksLikeWords = (s) => /[A-Za-z]{2,}/.test(s) && !/^\s*[IVXL]+\s*$/.test(s); // not roman numerals

for (const f of files.filter((f) => !isDict(f))) {
  const sf = parse(f);
  const where = (n) => `${path.relative(root, f)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const skipped = (n) => {
    for (let p = n.parent; p; p = p.parent) {
      const open = ts.isJsxElement(p) ? p.openingElement : ts.isJsxSelfClosingElement(p) ? p : null;
      if (open && open.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText() === "data-no-i18n")) return true;
    }
    return false;
  };
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "t" && n.arguments.length) {
      const k = text(n.arguments[0]);
      if (k !== null && !german.has(k)) missing.push(`${where(n)}  ${JSON.stringify(k)}`);
    }
    if (ts.isJsxText(n) && looksLikeWords(n.text) && !skipped(n)) {
      raw.push(`${where(n)}  ${JSON.stringify(n.text.trim())}`);
    }
    if (ts.isJsxAttribute(n) && ATTRS.has(n.name.getText()) && n.initializer && ts.isStringLiteral(n.initializer) && looksLikeWords(n.initializer.text)) {
      raw.push(`${where(n)}  ${n.name.getText()}=${JSON.stringify(n.initializer.text)}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

console.log(`${german.size} German entries.`);
if (missing.length) console.log(`\nt() text with no German (${missing.length}):\n` + missing.join("\n"));
if (raw.length) console.log(`\nText written straight into JSX, not in t() (${raw.length}):\n` + raw.join("\n"));
if (!missing.length && !raw.length) console.log("Everything has German.");
process.exitCode = missing.length || raw.length ? 1 : 0;
