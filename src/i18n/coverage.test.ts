import assert from "node:assert/strict";
import { test } from "node:test";
import { sourceFiles, untranslated } from "./untranslated";

// The admin area, the developer portal and AqarArena Sales show their text in the reader's language:
// every Arabic line in their code must be the second argument of t("English", "عربي"), so the English
// one is always there too. Arabic that is meant to stay Arabic (an email, say) says so with a comment
// `i18n-skip: why` on its line or the line above, or `i18n-skip-file: why` at the top of the file.

const FOLDERS = [
  "src/app/admin",
  "src/app/portal",
  "src/app/sales",
  "src/components/admin",
  "src/components/portal",
  "src/components/sales",
  "src/lib/admin",
  "src/lib/portal",
  "src/lib/sales",
  "src/components/stats",
];
// Shared with the public site, but what they say reaches these screens too.
const SHARED_FILES = ["src/lib/throttle.ts", "src/lib/email-typo.ts", "src/lib/unit-rules.ts", "src/lib/stats-events.ts", "src/lib/catalog/plan-steps.ts"];
// Client-facing code that is Arabic by design (the offer's and comparison's own wording, emails).
const ALWAYS_ARABIC = new Set(["src/lib/sales/offer-copy.ts"]);


test("admin, portal and Sales code has no Arabic outside t(English, Arabic)", () => {
  const problems = [...FOLDERS.flatMap(sourceFiles), ...SHARED_FILES]
    .filter((f) => !ALWAYS_ARABIC.has(f))
    .flatMap((f) => untranslated(f).map(([line, s]) => `${f}:${line}  ${s}`));
  assert.deepEqual(problems, [], `Arabic text without an English version:\n${problems.join("\n")}`);
});
