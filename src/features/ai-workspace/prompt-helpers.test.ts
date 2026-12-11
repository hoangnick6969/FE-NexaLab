import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lintPrompt, PROMPT_LINT_VERSION, type PromptLintOptions } from "./prompt-lint.ts";
import { MAX_RESOLVED_LENGTH, resolvePrompt, type PromptResolution, type PromptResolveContext, type TeacherPromptPurpose } from "./prompt-variables.ts";

/** TAI8-T3: the FE copies of prompt-lint@1 and prompt variables run the fixture file shared with the BE. */
type LintCase = { name: string; text: string; opts?: PromptLintOptions; expect: string[]; serverOnly?: boolean };
type ResolveCase = { name: string; purpose: TeacherPromptPurpose; body: string; ctx: PromptResolveContext; expect: PromptResolution };
const fixtures = JSON.parse(readFileSync(new URL("./prompt-lint.fixtures.json", import.meta.url), "utf8")) as { version: string; lint: LintCase[]; resolve: ResolveCase[] };

test("fixture file matches the lint version", () => assert.equal(fixtures.version, PROMPT_LINT_VERSION));

for (const c of fixtures.lint.filter((entry) => !entry.serverOnly)) {
  test(`lint: ${c.name}`, () => {
    const findings = lintPrompt(c.text, c.opts);
    assert.deepEqual(findings.map((f) => f.code), c.expect);
    for (const f of findings) assert.ok(f.start >= 0 && f.start <= f.end && f.end <= c.text.length && f.messageVi && f.messageEn);
  });
}

for (const c of fixtures.resolve) {
  test(`resolve: ${c.name}`, () => assert.deepEqual(resolvePrompt(c.body, c.purpose, c.ctx), c.expect));
}

test("the FE never raises PL-08 (server only)", () => {
  const codes = lintPrompt("tran bao ngoc", { knownIdentities: [{ fullName: "Trần Bảo Ngọc" }] } as PromptLintOptions).map((f) => f.code);
  assert.ok(!codes.includes("PL-08"));
});

test("1000 resolved characters can run, 1001 raise PL-07", () => {
  const ctx = { lessonTitle: "Định luật Ohm" };
  const filler = MAX_RESOLVED_LENGTH - "Định luật Ohm ".length;
  for (const [extra, codes] of [[0, []], [1, ["PL-07"]]] as const) {
    const body = `{bai_hoc} ${"x".repeat(filler + extra)}`;
    const resolved = resolvePrompt(body, "GENERATE_RESOURCE", ctx);
    assert.equal(resolved.text.length, 1000 + extra);
    assert.deepEqual(lintPrompt(body, { resolvedLength: resolved.text.length }).map((f) => f.code), codes);
  }
});

test("a variable typed with diacritics is caught before Run", () => {
  const body = "Ôn {bài_học}";
  const resolved = resolvePrompt(body, "GENERATE_RESOURCE", {});
  const [finding] = lintPrompt(body, { unknownVariables: resolved.unknown });
  assert.equal(finding.code, "PL-06");
  assert.equal(finding.level, "error");
  assert.equal(body.slice(finding.start, finding.end), "{bài_học}");
});
