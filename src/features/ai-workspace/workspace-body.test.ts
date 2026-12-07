import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRunBody,
  cleanDefaults,
  computeLineDiff,
  effectiveSettings,
  parseTabRun,
  resolveContext,
  runProblems,
  toPromptRecord,
  toTemplateRecord,
} from "./workspace-body.ts";

/** F1 step 2a: the AiJob create body built from the "Thiết lập chạy" strip and the resolved prompt text. */

test("GENERATE_RESOURCE body: strip settings + resolved text as instruction, no null difficulty", () => {
  assert.deepEqual(buildRunBody("GENERATE_RESOURCE", "lesson-1", { targetKind: "TEST", itemCount: 12, difficulty: null }, "  Soạn 12 câu  "), {
    purpose: "GENERATE_RESOURCE",
    targetKind: "TEST",
    lessonId: "lesson-1",
    itemCount: 12,
    instruction: "Soạn 12 câu",
  });
  const withDifficulty = buildRunBody("GENERATE_RESOURCE", "lesson-1", { difficulty: "ADVANCED" }, "x");
  assert.equal(withDifficulty.purpose === "GENERATE_RESOURCE" && withDifficulty.difficulty, "ADVANCED");
});

test("GENERATE_RESOURCE caps itemCount per kind and fills fallbacks", () => {
  const quiz = buildRunBody("GENERATE_RESOURCE", "l", { targetKind: "STUDY_QUIZ", itemCount: 30 }, "x");
  assert.equal(quiz.purpose === "GENERATE_RESOURCE" && quiz.itemCount, 20);
  const deck = buildRunBody("GENERATE_RESOURCE", "l", { targetKind: "DECK", itemCount: 30 }, "x");
  assert.equal(deck.purpose === "GENERATE_RESOURCE" && deck.itemCount, 30);
  assert.deepEqual(effectiveSettings("GENERATE_RESOURCE", {}), { targetKind: "STUDY_QUIZ", itemCount: 6, difficulty: null });
});

test("empty resolved text omits instruction and is reported", () => {
  const body = buildRunBody("DRAFT_LAB_CHALLENGE", "l", { proposalCount: 9 }, "   ");
  assert.deepEqual(body, { purpose: "DRAFT_LAB_CHALLENGE", lessonId: "l", proposalCount: 3 });
  assert.deepEqual(runProblems("c", body), ["EMPTY_PROMPT"]);
});

test("GENERATE_ASSESSMENT body carries assessmentType, matrix and sections (defaults per type)", () => {
  assert.deepEqual(buildRunBody("GENERATE_ASSESSMENT", "l", { assessmentType: "MIDTERM_45M" }, "Đề"), {
    purpose: "GENERATE_ASSESSMENT",
    lessonId: "l",
    assessmentType: "MIDTERM_45M",
    matrix: { RECALL: 30, UNDERSTAND: 40, APPLY: 30 },
    sections: { mcqCount: 10, writtenCount: 2, lab: null },
    instruction: "Đề",
  });
});

test("assessment cross-field rules mirror the create schema", () => {
  const bad = buildRunBody("GENERATE_ASSESSMENT", "l", {
    assessmentType: "REGULAR_15M",
    matrix: { RECALL: 50, UNDERSTAND: 40, APPLY: 20 },
    sections: { mcqCount: 6, writtenCount: 0, lab: null },
  }, "x");
  assert.deepEqual(runProblems("c", bad), ["MATRIX_NOT_100", "SECTIONS_TOO_FEW"]);
  const missing = buildRunBody("GENERATE_RESOURCE", "", {}, "x".repeat(1001));
  assert.deepEqual(runProblems("", missing), ["NO_CLASS", "NO_LESSON", "INSTRUCTION_TOO_LONG"]);
});

test("cleanDefaults keeps only the purpose's keys, in range, without null", () => {
  assert.deepEqual(cleanDefaults("GENERATE_RESOURCE", { targetKind: "DECK", itemCount: 99, difficulty: null, proposalCount: 2 }), { targetKind: "DECK", itemCount: 30 });
  assert.deepEqual(cleanDefaults("DRAFT_LAB_CHALLENGE", { proposalCount: 2, itemCount: 5 }), { proposalCount: 2 });
  assert.deepEqual(
    cleanDefaults("GENERATE_ASSESSMENT", { sections: { mcqCount: 40, writtenCount: 9, lab: { labId: "" } }, matrix: { RECALL: 40, UNDERSTAND: 40 } }),
    { sections: { mcqCount: 20, writtenCount: 3, lab: null } },
  );
});

test("resolve context uses lesson metadata and the effective settings (preview = what is sent)", () => {
  const ctx = resolveContext("GENERATE_RESOURCE", { id: "l", title: "Định luật Ohm", grade: 9, subject: { name: "Vật lí" } }, {});
  assert.equal(ctx.lessonTitle, "Định luật Ohm");
  assert.equal(ctx.grade, 9);
  assert.equal(ctx.subject, "Vật lí");
  assert.equal(ctx.itemCount, 6);
  assert.equal(resolveContext("GENERATE_RESOURCE", null, {}).lessonTitle, undefined);
});

test("view mapping: list items carry a preview, archivedAt becomes archived, templates are read-only summaries", () => {
  const base = { id: "p1", purpose: "GENERATE_RESOURCE" as const, title: "T", defaults: { difficulty: "STANDARD" }, pinned: true, archivedAt: "2026-12-01T00:00:00.000Z", version: 3, lastRunAt: null, createdAt: "", updatedAt: "u" };
  const summary = toPromptRecord({ ...base, bodyPreview: "preview" });
  assert.equal(summary.body, "preview");
  assert.equal(summary.bodyComplete, false);
  assert.equal(summary.archived, true);
  assert.equal(toPromptRecord({ ...base, body: "full" }).bodyComplete, true);
  const template = toTemplateRecord({ purpose: "DRAFT_LAB_CHALLENGE", promptVersion: "lab@1", summaryVi: "vi", summaryEn: "en" }, "Mẫu", "vi");
  assert.equal(template.id, "system:DRAFT_LAB_CHALLENGE");
  assert.equal(template.isSystem, true);
  assert.equal(template.body, "");
  assert.equal(template.summary, "vi");
});

test("stored tab run: malformed storage reads as no run", () => {
  const run = { jobId: "j", classId: "c", lessonId: "l", promptId: "p", purpose: "GENERATE_RESOURCE", ranAt: "t" };
  assert.deepEqual(parseTabRun(JSON.stringify(run)), run);
  assert.equal(parseTabRun("{"), null);
  assert.equal(parseTabRun(JSON.stringify({ ...run, purpose: "OTHER" })), null);
  assert.equal(parseTabRun(null), null);
});

test("line diff marks added and removed lines", () => {
  assert.deepEqual(computeLineDiff("a\nb", "a\nc"), [
    { type: "same", text: "a" },
    { type: "removed", text: "b" },
    { type: "added", text: "c" },
  ]);
});
