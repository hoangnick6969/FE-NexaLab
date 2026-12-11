/**
 * Pure helpers of the Q&A chat (TAI-08 P2), no React, no fetch, no runtime imports, so Node can test them
 * (`chat-view.test.ts`). Shapes mirror BE `ai/application/prompt-threads-contract.ts`.
 */

export type ThreadMessageStatus = "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export interface ThreadMessage {
  id: string;
  threadId: string;
  role: "TEACHER" | "AI";
  /** TEACHER: the question. AI: the answer ("" until SUCCEEDED). */
  body: string;
  suggestedPrompt: string | null;
  /** null for TEACHER messages; mirrors the AiJob for AI messages. */
  status: ThreadMessageStatus | null;
  aiJobId: string | null;
  /** The job's failureCode, only on a FAILED AI message. */
  failureCode: string | null;
  createdAt: string;
}

/** GET /me/prompt-threads list entry. */
export interface ThreadSummary {
  id: string;
  title: string;
  promptId: string | null;
  classId: string;
  lessonId: string;
  updatedAt: string;
  lastMessagePreview: string | null;
}

/** POST / PATCH answer and the head of GET /me/prompt-threads/:id. */
export interface ThreadView {
  id: string;
  title: string;
  promptId: string | null;
  classId: string;
  lessonId: string;
  createdAt: string;
  updatedAt: string;
}

export type ThreadDetail = ThreadView & { messages: ThreadMessage[] };

export const QUESTION_MAX = 2000;
export const PROMPT_DRAFT_MAX = 1000;
export const THREAD_TITLE_MAX = 120;
export const THREAD_POLL_MS = 1500;
/** Client-side guard: an answer still PENDING/RUNNING after this is shown as failed and no longer polled. */
export const STUCK_AFTER_MS = 6 * 60 * 1000;

export const isActiveStatus = (status: ThreadMessageStatus | null) => status === "PENDING" || status === "RUNNING";

/** An AI answer still PENDING/RUNNING more than 6 minutes after it was created (the server watchdog is late). */
export function isStuck(msg: Pick<ThreadMessage, "role" | "status" | "createdAt">, nowMs: number): boolean {
  if (msg.role !== "AI" || !isActiveStatus(msg.status)) return false;
  const created = Date.parse(msg.createdAt);
  if (Number.isNaN(created)) return false;
  return nowMs - created > STUCK_AFTER_MS;
}

/** Poll GET /me/prompt-threads/:id while any AI answer is PENDING/RUNNING and not yet stuck. */
export function shouldPollThread(messages: readonly ThreadMessage[] | undefined, nowMs: number): boolean {
  return !!messages?.some((m) => m.role === "AI" && isActiveStatus(m.status) && !isStuck(m, nowMs));
}

export const threadPollInterval = (messages: readonly ThreadMessage[] | undefined, nowMs: number): number | false =>
  shouldPollThread(messages, nowMs) ? THREAD_POLL_MS : false;

export type MessageDisplay = "question" | "pending" | "answer" | "failed" | "stuck" | "cancelled";

/** How one bubble renders. A stuck answer renders as failed (with "Hỏi lại"), never as an endless spinner. */
export function messageDisplay(msg: ThreadMessage, nowMs: number): MessageDisplay {
  if (msg.role === "TEACHER") return "question";
  if (isStuck(msg, nowMs)) return "stuck";
  switch (msg.status) {
    case "PENDING":
    case "RUNNING":
      return "pending";
    case "FAILED":
      return "failed";
    case "CANCELLED":
      return "cancelled";
    default:
      return "answer";
  }
}

/** The teacher question an AI answer replies to (the nearest TEACHER message before it), for "Hỏi lại". */
export function questionBefore(messages: readonly ThreadMessage[], index: number): string {
  for (let i = index - 1; i >= 0; i--) if (messages[i].role === "TEACHER") return messages[i].body;
  return "";
}

/** "Đính kèm prompt hiện tại": the editor text cut to the 1000-character limit, else "". */
export const promptDraftFor = (attach: boolean, editorText: string) => (attach ? editorText.slice(0, PROMPT_DRAFT_MAX) : "");

/**
 * Default selection: the thread the teacher picked if it is in the list, else the newest thread bound to the current
 * class and lesson, else none (the first question then creates one).
 */
export function pickActiveThread(
  threads: readonly Pick<ThreadSummary, "id" | "classId" | "lessonId">[],
  selectedId: string | null,
  classId: string,
  lessonId: string,
): string | null {
  if (selectedId && threads.some((th) => th.id === selectedId)) return selectedId;
  return threads.find((th) => th.classId === classId && th.lessonId === lessonId)?.id ?? null;
}

/** Same request as the last failed attempt (thread, question, draft and confirmed credits), so its key can be reused. */
export function attemptFingerprint(input: { threadId: string; question: string; promptDraft: string; confirmedCredits?: number }): string {
  return JSON.stringify([input.threadId, input.question, input.promptDraft, input.confirmedCredits ?? null]);
}

/** Merge the 202 answer into a cached thread (dedupe by id, keep oldest first). */
export function appendMessages(detail: ThreadDetail, added: readonly ThreadMessage[]): ThreadDetail {
  const known = new Set(added.map((m) => m.id));
  return { ...detail, messages: [...detail.messages.filter((m) => !known.has(m.id)), ...added] };
}

/** Replace one message in a cached thread (cancel answer). */
export function replaceMessage(detail: ThreadDetail, next: ThreadMessage): ThreadDetail {
  return { ...detail, messages: detail.messages.map((m) => (m.id === next.id ? next : m)) };
}

// ---------- failure text ----------

type FailureKey = "runnerUnavailable" | "policyRejected" | "lessonUnavailable" | "retry";

const FAILURE_TEXT: Record<"vi" | "en", Record<FailureKey | "stuck" | "cancelled", string>> = {
  vi: {
    runnerUnavailable: "Trợ lý AI đang tạm dừng, thầy cô thử lại sau.",
    policyRejected: "Câu hỏi có thông tin cá nhân nên không được gửi. Thầy cô xoá thông tin đó hoặc mở cuộc hỏi đáp mới.",
    lessonUnavailable: "Bài học của cuộc hỏi đáp này không còn dùng được.",
    retry: "AI chưa trả lời được, thử lại nhé.",
    stuck: "AI chưa trả lời sau 6 phút. Thầy cô bấm “Hỏi lại” nhé.",
    cancelled: "Thầy cô đã huỷ câu hỏi này.",
  },
  en: {
    runnerUnavailable: "The AI assistant is paused right now. Please try again later.",
    policyRejected: "The question contains personal data, so it was not sent. Remove it or start a new conversation.",
    lessonUnavailable: "The lesson of this conversation is no longer available.",
    retry: "The AI could not answer. Please try again.",
    stuck: "The AI has not answered after 6 minutes. Press “Ask again”.",
    cancelled: "You cancelled this question.",
  },
};

export function failureKey(code: string | null): FailureKey {
  switch (code) {
    case "RUNNER_UNAVAILABLE":
      return "runnerUnavailable";
    case "INPUT_POLICY_REJECTED":
    case "PRIVACY_GUARD_REJECTED":
      return "policyRejected";
    case "LESSON_UNAVAILABLE":
      return "lessonUnavailable";
    default:
      // INTERNAL_ERROR, PROVIDER_*, OUTPUT_* and anything unknown.
      return "retry";
  }
}

/** Teacher-friendly text for a FAILED / stuck / CANCELLED answer; never the raw code. */
export function failureText(display: "failed" | "stuck" | "cancelled", code: string | null, locale: "vi" | "en"): string {
  const table = FAILURE_TEXT[locale] ?? FAILURE_TEXT.vi;
  if (display === "stuck") return table.stuck;
  if (display === "cancelled") return table.cancelled;
  return table[failureKey(code)];
}
