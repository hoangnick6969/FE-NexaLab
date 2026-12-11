import test from "node:test";
import assert from "node:assert/strict";
import { examEditorLink, labLessonEditability, lessonEditorLink } from "./workspace-apply.ts";

/** Workspace "Kết quả": assessment and lab-challenge runs open in their own editors. */

test("the exam editor link opens the class resources with the AI job, never the Studio aiJob param", () => {
  assert.equal(examEditorLink("c1", "j1"), "/classes/c1?tab=resources&examAiJob=j1");
  assert.equal(examEditorLink("a b", "j/1"), "/classes/a%20b?tab=resources&examAiJob=j%2F1");
  assert.doesNotMatch(examEditorLink("c1", "j1"), /[?&]aiJob=/);
});

test("the lesson editor link names the lesson, the job and the class the job belongs to", () => {
  assert.equal(lessonEditorLink("l1", "c1", "j1"), "/lessons?edit=l1&labJob=j1&labClass=c1");
  const params = new URL(lessonEditorLink("l 1", "c&1", "j?1"), "http://x").searchParams;
  assert.deepEqual([params.get("edit"), params.get("labJob"), params.get("labClass")], ["l 1", "j?1", "c&1"]);
});

test("a proposal is applicable only to the teacher's own private draft lesson", () => {
  const own = { authorId: "t1", scope: "TEACHER_PRIVATE", status: "draft" };
  assert.equal(labLessonEditability(own, "t1"), "editable");
  assert.equal(labLessonEditability(undefined, "t1"), "missing");
  assert.equal(labLessonEditability(own, undefined), "not_owner");
  assert.equal(labLessonEditability({ ...own, authorId: "t2" }, "t1"), "not_owner");
  assert.equal(labLessonEditability({ ...own, scope: "SHARED_LIBRARY" }, "t1"), "not_private");
  assert.equal(labLessonEditability({ ...own, status: "published" }, "t1"), "not_draft");
  assert.equal(labLessonEditability({ ...own, status: "archived" }, "t1"), "not_draft");
  // Older rows without a scope are private by default, like the editor's own check.
  assert.equal(labLessonEditability({ authorId: "t1", status: "draft" }, "t1"), "editable");
});
