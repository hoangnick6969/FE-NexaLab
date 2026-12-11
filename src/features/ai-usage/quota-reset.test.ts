import test from "node:test";
import assert from "node:assert/strict";
import { quotaResetsAt, quotaResetText, resetClock } from "./quota-reset.ts";

/** F-quota: a 429 AI_QUOTA_EXCEEDED with `details.resetsAt` tells the teacher when new requests are available. */

const quota = (details: unknown) => ({ code: "AI_QUOTA_EXCEEDED", status: 429, message: "x", details });

test("the reset time is read only from an AI_QUOTA_EXCEEDED error with a valid resetsAt", () => {
  assert.equal(quotaResetsAt(null), null);
  assert.equal(quotaResetsAt(undefined), null);
  assert.equal(quotaResetsAt(new Error("boom")), null);
  assert.equal(quotaResetsAt("AI_QUOTA_EXCEEDED"), null);
  assert.equal(quotaResetsAt({ code: "AI_CREDITS_INSUFFICIENT", details: { resetsAt: "2026-12-07T07:30:00.000Z" } }), null);
  assert.equal(quotaResetsAt(quota(undefined)), null);
  assert.equal(quotaResetsAt(quota({ purpose: "GENERATE_RESOURCE", resetsAt: null })), null);
  assert.equal(quotaResetsAt(quota({ purpose: "GENERATE_RESOURCE", resetsAt: "" })), null);
  assert.equal(quotaResetsAt(quota({ purpose: "GENERATE_RESOURCE", resetsAt: "not a date" })), null);
  assert.equal(quotaResetsAt(quota({ purpose: "GENERATE_RESOURCE", resetsAt: 1765092600000 })), null);
  assert.equal(quotaResetsAt(quota({ purpose: "GENERATE_RESOURCE", resetsAt: "2026-12-07T07:30:00.000Z" }))?.toISOString(), "2026-12-07T07:30:00.000Z");
});

test("the clock reads HH:mm dd/MM in 24-hour time, in the given time zone", () => {
  const at = new Date("2026-12-07T07:30:00.000Z");
  assert.equal(resetClock(at, "UTC"), "07:30 07/12");
  assert.equal(resetClock(at, "Asia/Ho_Chi_Minh"), "14:30 07/12");
  assert.equal(resetClock(new Date("2026-12-31T17:05:00.000Z"), "Asia/Ho_Chi_Minh"), "00:05 01/01");
});

test("quotaResetText gives the Vietnamese sentence with the reset time, and null so callers keep their fallback", () => {
  assert.equal(
    quotaResetText(quota({ purpose: "PROMPT_QA", resetsAt: "2026-12-07T07:30:00.000Z" }), "Asia/Ho_Chi_Minh"),
    "Hết lượt hôm nay. Có lượt mới lúc 14:30 07/12.",
  );
  assert.equal(quotaResetText(quota({ purpose: "PROMPT_QA", resetsAt: null })), null);
  assert.equal(quotaResetText({ code: "THREAD_FULL" }), null);
  assert.equal(quotaResetText(null), null);
});
