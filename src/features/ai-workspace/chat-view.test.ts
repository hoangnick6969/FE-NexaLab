import test from "node:test";
import assert from "node:assert/strict";
import {
  appendMessages,
  attemptFingerprint,
  failureKey,
  failureText,
  isStuck,
  messageDisplay,
  pickActiveThread,
  promptDraftFor,
  questionBefore,
  replaceMessage,
  shouldPollThread,
  STUCK_AFTER_MS,
  threadPollInterval,
  type ThreadDetail,
  type ThreadMessage,
} from "./chat-view.ts";

/** TAI8-T6: Q&A chat polling, the 6-minute stuck rule, failure text and request helpers. */

const NOW = Date.parse("2026-12-07T10:00:00.000Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

function msg(partial: Partial<ThreadMessage>): ThreadMessage {
  return {
    id: "m",
    threadId: "t",
    role: "AI",
    body: "",
    suggestedPrompt: null,
    status: "SUCCEEDED",
    aiJobId: "job",
    failureCode: null,
    createdAt: ago(1000),
    ...partial,
  };
}

test("isStuck: only AI answers still PENDING/RUNNING after 6 minutes", () => {
  assert.equal(isStuck(msg({ status: "PENDING", createdAt: ago(STUCK_AFTER_MS + 1) }), NOW), true);
  assert.equal(isStuck(msg({ status: "RUNNING", createdAt: ago(STUCK_AFTER_MS + 1) }), NOW), true);
  assert.equal(isStuck(msg({ status: "PENDING", createdAt: ago(STUCK_AFTER_MS - 1) }), NOW), false);
  assert.equal(isStuck(msg({ status: "FAILED", createdAt: ago(STUCK_AFTER_MS * 2) }), NOW), false);
  assert.equal(isStuck(msg({ role: "TEACHER", status: null, createdAt: ago(STUCK_AFTER_MS * 2) }), NOW), false);
  assert.equal(isStuck(msg({ status: "PENDING", createdAt: "not a date" }), NOW), false);
});

test("polling runs every 1.5 s while an answer is active and stops when none is (or it is stuck)", () => {
  const question = msg({ id: "q", role: "TEACHER", status: null, aiJobId: null });
  assert.equal(threadPollInterval([question, msg({ status: "PENDING" })], NOW), 1500);
  assert.equal(threadPollInterval([question, msg({ status: "RUNNING" })], NOW), 1500);
  assert.equal(threadPollInterval([question, msg({ status: "SUCCEEDED" })], NOW), false);
  assert.equal(threadPollInterval([question, msg({ status: "CANCELLED" })], NOW), false);
  assert.equal(threadPollInterval([msg({ status: "PENDING", createdAt: ago(STUCK_AFTER_MS + 5) })], NOW), false);
  assert.equal(shouldPollThread(undefined, NOW), false);
  assert.equal(shouldPollThread([], NOW), false);
  // One stuck answer does not stop polling for a newer active one.
  assert.equal(shouldPollThread([msg({ id: "a", status: "PENDING", createdAt: ago(STUCK_AFTER_MS + 5) }), msg({ id: "b", status: "PENDING" })], NOW), true);
});

test("messageDisplay maps statuses, and a stuck answer renders as stuck (failed with retry)", () => {
  assert.equal(messageDisplay(msg({ role: "TEACHER", status: null }), NOW), "question");
  assert.equal(messageDisplay(msg({ status: "PENDING" }), NOW), "pending");
  assert.equal(messageDisplay(msg({ status: "RUNNING" }), NOW), "pending");
  assert.equal(messageDisplay(msg({ status: "SUCCEEDED" }), NOW), "answer");
  assert.equal(messageDisplay(msg({ status: "FAILED" }), NOW), "failed");
  assert.equal(messageDisplay(msg({ status: "CANCELLED" }), NOW), "cancelled");
  assert.equal(messageDisplay(msg({ status: "RUNNING", createdAt: ago(STUCK_AFTER_MS + 1) }), NOW), "stuck");
});

test("failure codes map to teacher-friendly text in both languages, never the raw code", () => {
  assert.equal(failureKey("RUNNER_UNAVAILABLE"), "runnerUnavailable");
  assert.equal(failureKey("INPUT_POLICY_REJECTED"), "policyRejected");
  for (const code of ["INTERNAL_ERROR", "PROVIDER_UNAVAILABLE", "PROVIDER_TIMEOUT", "OUTPUT_SCHEMA_INVALID", "SOMETHING_NEW", null]) {
    assert.equal(failureKey(code), "retry");
  }
  assert.equal(failureText("failed", "RUNNER_UNAVAILABLE", "vi"), "Trợ lý AI đang tạm dừng, thầy cô thử lại sau.");
  assert.match(failureText("failed", "INPUT_POLICY_REJECTED", "vi"), /^Câu hỏi có thông tin cá nhân nên không được gửi/);
  assert.equal(failureText("failed", "PROVIDER_TIMEOUT", "vi"), "AI chưa trả lời được, thử lại nhé.");
  assert.equal(failureText("failed", "INTERNAL_ERROR", "en"), "The AI could not answer. Please try again.");
  assert.match(failureText("stuck", null, "vi"), /6 phút/);
  assert.match(failureText("cancelled", null, "en"), /cancelled/);
  for (const locale of ["vi", "en"] as const) {
    for (const code of ["RUNNER_UNAVAILABLE", "INPUT_POLICY_REJECTED", "INTERNAL_ERROR"]) {
      assert.ok(!failureText("failed", code, locale).includes(code));
    }
  }
});

test("promptDraftFor sends the editor text cut to 1000 characters only when attached", () => {
  assert.equal(promptDraftFor(false, "abc"), "");
  assert.equal(promptDraftFor(true, "abc"), "abc");
  assert.equal(promptDraftFor(true, "x".repeat(1500)).length, 1000);
});

test("questionBefore finds the teacher question of an answer for “Hỏi lại”", () => {
  const list = [
    msg({ id: "q1", role: "TEACHER", status: null, body: "câu 1" }),
    msg({ id: "a1", status: "SUCCEEDED" }),
    msg({ id: "q2", role: "TEACHER", status: null, body: "câu 2" }),
    msg({ id: "a2", status: "FAILED" }),
  ];
  assert.equal(questionBefore(list, 3), "câu 2");
  assert.equal(questionBefore(list, 1), "câu 1");
  assert.equal(questionBefore(list, 0), "");
});

test("pickActiveThread: explicit choice in the list, else newest thread of the current class + lesson, else none", () => {
  const threads = [
    { id: "t-other", classId: "c1", lessonId: "l2" },
    { id: "t-match", classId: "c1", lessonId: "l1" },
    { id: "t-old-match", classId: "c1", lessonId: "l1" },
  ];
  assert.equal(pickActiveThread(threads, "t-other", "c1", "l1"), "t-other");
  assert.equal(pickActiveThread(threads, "gone", "c1", "l1"), "t-match");
  assert.equal(pickActiveThread(threads, null, "c1", "l1"), "t-match");
  assert.equal(pickActiveThread(threads, null, "c2", "l1"), null);
  assert.equal(pickActiveThread([], null, "c1", "l1"), null);
});

test("attemptFingerprint changes with any field that changes the request body", () => {
  const base = { threadId: "t", question: "q", promptDraft: "", confirmedCredits: 2 };
  assert.equal(attemptFingerprint(base), attemptFingerprint({ ...base }));
  assert.notEqual(attemptFingerprint(base), attemptFingerprint({ ...base, confirmedCredits: 3 }));
  assert.notEqual(attemptFingerprint(base), attemptFingerprint({ ...base, promptDraft: "x" }));
  assert.notEqual(attemptFingerprint(base), attemptFingerprint({ ...base, threadId: "u" }));
  assert.notEqual(attemptFingerprint({ ...base, confirmedCredits: undefined }), attemptFingerprint({ ...base, confirmedCredits: 0 }));
});

test("appendMessages / replaceMessage keep the cached thread consistent", () => {
  const detail: ThreadDetail = {
    id: "t", title: "x", promptId: null, classId: "c", lessonId: "l", createdAt: ago(0), updatedAt: ago(0),
    messages: [msg({ id: "a0" })],
  };
  const q = msg({ id: "q1", role: "TEACHER", status: null });
  const a = msg({ id: "a1", status: "PENDING" });
  const appended = appendMessages(detail, [q, a]);
  assert.deepEqual(appended.messages.map((m) => m.id), ["a0", "q1", "a1"]);
  assert.deepEqual(appendMessages(appended, [q, a]).messages.map((m) => m.id), ["a0", "q1", "a1"]);
  const cancelled = replaceMessage(appended, { ...a, status: "CANCELLED" });
  assert.equal(cancelled.messages[2].status, "CANCELLED");
  assert.equal(appended.messages[2].status, "PENDING");
});
