import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

// Finds Arabic text in a source file that is not the Arabic half of t("English", "عربي"). Used by
// coverage.test.ts. Arabic that is meant to stay Arabic says so with a comment `i18n-skip: why` on its
// line or the line above, or `i18n-skip-file: why` at the top of the file.

const ROOT = path.resolve(import.meta.dirname, "../..");

const ARABIC_LETTER = /[ء-ي]/;

export function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return sourceFiles(rel);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [rel] : [];
  });
}

/** `t(...)` or `f.t(...)` / `this.t(...)`. */
const isT = (e: ts.Expression): boolean =>
  (ts.isIdentifier(e) && e.text === "t") || (ts.isPropertyAccessExpression(e) && e.name.text === "t") || (ts.isParenthesizedExpression(e) && /\bt\b/.test(e.expression.getText()));

/** The Arabic text in a file that is not the Arabic half of a t(...) call: [line, text]. */
export function untranslated(file: string): [number, string][] {
  const text = fs.readFileSync(path.join(ROOT, file), "utf8");
  if (/i18n-skip-file/.test(text)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = text.split(/\r?\n/);
  const found: [number, string][] = [];
  const isArabicHalf = (n: ts.Node) =>
    n.parent && ts.isCallExpression(n.parent) && isT(n.parent.expression) && n.parent.arguments[1] === n;
  const note = (n: ts.Node, value: string) => {
    if (!ARABIC_LETTER.test(value)) return;
    const line = sf.getLineAndCharacterOfPosition(n.getStart()).line;
    if (/i18n-skip/.test(lines[line] ?? "") || /i18n-skip/.test(lines[line - 1] ?? "")) return;
    found.push([line + 1, value.trim().slice(0, 60)]);
  };
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isLiteralTypeNode(n)) return;
    // t(English, Arabic): the Arabic half may be any expression, whatever it holds is Arabic by design.
    if (ts.isCallExpression(n) && isT(n.expression) && n.arguments.length === 2) {
      visit(n.expression);
      visit(n.arguments[0]);
      return;
    }
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (!isArabicHalf(n)) note(n, n.text);
      return;
    }
    if (ts.isTemplateExpression(n)) {
      if (!isArabicHalf(n)) note(n, n.head.text + n.templateSpans.map((s) => s.literal.text).join(" "));
      n.templateSpans.forEach((s) => visit(s.expression));
      return;
    }
    if (ts.isJsxText(n)) {
      note(n, n.text);
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

