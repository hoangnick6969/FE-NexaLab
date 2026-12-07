import { api, isApiError, mutate } from "../../lib/api";
import type { PromptPurpose, RunBody } from "./workspace-body";
import type { ThreadDetail, ThreadMessage, ThreadSummary, ThreadView } from "./chat-view";

/**
 * TAI-08 P1 prompt library client, mirroring BE `ai/interface/prompts.controller.ts` and
 * `ai/application/prompts-contract.ts` (the code wins where it differs from implementation-contract.md). Teacher only;
 * a prompt that is not the caller's answers 404 PROMPT_NOT_FOUND, so hiding UI is never the authorization.
 */
export type PromptView = {
  id: string;
  purpose: PromptPurpose;
  title: string;
  body: string;
  defaults: Record<string, unknown>;
  pinned: boolean;
  archivedAt: string | null;
  version: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};
/** The Prompt without `body`, plus `bodyPreview` (first 160 characters). */
export type PromptSummaryView = Omit<PromptView, "body"> & { bodyPreview: string };
export type PromptVersionView = { version: number; title: string; body: string; defaults: Record<string, unknown>; createdAt: string };
export type PromptTemplateView = { purpose: PromptPurpose; promptVersion: string; summaryVi: string; summaryEn: string };
export type PromptLintFindingView = { code: string; level: "error" | "warning"; start: number; end: number; messageVi: string; messageEn: string };
export type PromptResolveView = { text: string; length: number; lint: PromptLintFindingView[] };

export type ListPromptsQuery = { purpose?: PromptPurpose; q?: string; archived?: boolean };
export type CreatePromptInput = { purpose: PromptPurpose; title: string; body: string; defaults?: Record<string, unknown> };
export type UpdatePromptInput = { expectedVersion: number; title?: string; body?: string; defaults?: Record<string, unknown>; pinned?: boolean };
/** Resolve settings: only the keys of the prompt's purpose are accepted (anything else is 400 VALIDATION_FAILED). */
export type ResolvePromptInput = { classId: string; lessonId: string } & Record<string, unknown>;

/** `api()` parses every answer as JSON, so a 204 surfaces as the synthetic INVALID_RESPONSE; for these routes that is success. */
async function noContent(request: Promise<unknown>): Promise<void> {
  try {
    await request;
  } catch (error) {
    if (isApiError(error, "INVALID_RESPONSE")) return;
    throw error;
  }
}

const enc = encodeURIComponent;

// ---------- P1 — prompts (13 routes) ----------

export function listPrompts(query: ListPromptsQuery = {}) {
  const params = new URLSearchParams();
  if (query.purpose) params.set("purpose", query.purpose);
  if (query.q?.trim()) params.set("q", query.q.trim());
  params.set("archived", query.archived ? "true" : "false");
  return api<{ prompts: PromptSummaryView[] }>(`/me/prompts?${params}`);
}
export const createPrompt = (input: CreatePromptInput) => api<PromptView>("/me/prompts", "POST", input);
export const getPrompt = (id: string) => api<PromptView>(`/me/prompts/${enc(id)}`);
/** 409 PROMPT_VERSION_CONFLICT (details.currentVersion) when expectedVersion is stale; a title/body/defaults change writes version + 1. */
export const updatePrompt = (id: string, input: UpdatePromptInput) => api<PromptView>(`/me/prompts/${enc(id)}`, "PATCH", input);
export const duplicatePrompt = (id: string) => api<PromptView>(`/me/prompts/${enc(id)}/duplicate`, "POST", {});
export const archivePrompt = (id: string) => api<PromptView>(`/me/prompts/${enc(id)}/archive`, "POST", {});
export const unarchivePrompt = (id: string) => api<PromptView>(`/me/prompts/${enc(id)}/unarchive`, "POST", {});
export const deletePrompt = (id: string) => noContent(api(`/me/prompts/${enc(id)}`, "DELETE"));
export const listPromptVersions = (id: string) => api<{ versions: PromptVersionView[] }>(`/me/prompts/${enc(id)}/versions`);
export const restorePromptVersion = (id: string, version: number, expectedVersion: number) =>
  api<PromptView>(`/me/prompts/${enc(id)}/versions/${version}/restore`, "POST", { expectedVersion });
export const resolvePromptOnServer = (id: string, input: ResolvePromptInput) => api<PromptResolveView>(`/me/prompts/${enc(id)}/resolve`, "POST", input);
export const recordPromptRun = (id: string, aiJobId: string) => noContent(api(`/me/prompts/${enc(id)}/runs`, "POST", { aiJobId }));
export const listPromptTemplates = () => api<{ templates: PromptTemplateView[] }>("/ai/prompt-templates");

// ---------- context bar and run (existing routes) ----------

export type ClassListItem = { id: string; name: string; grade: number; status: "ACTIVE" | "ARCHIVED" };
export type AssignableLesson = { id: string; title: string; grade: number; subject: { name: string } };
/** Same request and cache key as the class lists (TeacherClasses, LabChallengePanel). */
export const listActiveClasses = () => api<ClassListItem[]>("/classes?status=ACTIVE");
/** Same request and cache key as ClassDetail / ClassSpaceResources ("class-resource-lessons"). */
export const listClassLessons = (classId: string) => api<{ lessons: AssignableLesson[] }>(`/classes/${enc(classId)}/assignable-content`);

/**
 * Credits (TAI-05) for the run confirm sheet and the "Tín dụng" tab. Same routes as `credits/credits-api.ts`; called
 * from here so the credit modules keep their on-demand loaders (credits-view.test.ts). This chunk is teacher-only and
 * lazy-loaded, so the routes never reach the entry or student bundles (check-credits-bundle.mjs).
 */
export type RunCreditEstimate = { enabled: boolean; credits: number; pricingVersion: number | null; available: number };
export const estimateRunCredits = (classId: string, body: RunBody) =>
  api<RunCreditEstimate>(`/classes/${enc(classId)}/ai-jobs/estimate`, "POST", body);
export type CreditBalance = { enabled: boolean; available: number; reserved: number };
export const fetchCreditBalance = () => api<CreditBalance>("/me/credits?limit=1");

/** AiJob purpose of a Q&A answer; the "Tín dụng" tab reads GET /me/ai-quota?purpose= with it (via `useAiQuota`). */
export const PROMPT_ASSIST_PURPOSE = "TEACHER_PROMPT_ASSIST";

// ---------- P2 — Q&A threads (BE `ai/interface/prompt-threads.controller.ts`) ----------

export type CreateThreadInput = { classId: string; lessonId: string; promptId?: string; title?: string };
export type AskQuestionBody = { question: string; promptDraft: string; confirmedCredits?: number };
export type AskQuestionAnswer = { teacherMessage: ThreadMessage; aiMessage: ThreadMessage };

/** `promptId` filters to one prompt's threads; without it every own thread is listed (newest activity first). */
export const listThreads = (promptId?: string) =>
  api<{ threads: ThreadSummary[] }>(`/me/prompt-threads${promptId ? `?promptId=${enc(promptId)}` : ""}`);
/** 201; 403 CLASS_ACCESS_DENIED, 409 CLASS_ARCHIVED, 400 LESSON_NOT_AVAILABLE, 404 PROMPT_NOT_FOUND, 409 THREAD_LIMIT_REACHED. */
export const createThread = (input: CreateThreadInput) => api<ThreadView>("/me/prompt-threads", "POST", input);
export const getThread = (id: string) => api<ThreadDetail>(`/me/prompt-threads/${enc(id)}`);
export const renameThread = (id: string, title: string) => api<ThreadView>(`/me/prompt-threads/${enc(id)}`, "PATCH", { title });
export const deleteThread = (id: string) => noContent(api(`/me/prompt-threads/${enc(id)}`, "DELETE"));
export const deleteAllThreads = () => noContent(api("/me/prompt-threads", "DELETE"));
/** Credit estimate of one answer; same shape as the run estimate (`enabled: false` = credits off). */
export const estimateThreadQuestion = (id: string) => api<RunCreditEstimate>(`/me/prompt-threads/${enc(id)}/estimate`, "POST", {});
/** 202 with the AI message PENDING. `key` is fresh per attempt and reused only when the same attempt is sent again. */
export const askThreadQuestion = (id: string, body: AskQuestionBody, key: string) =>
  mutate<AskQuestionAnswer>(`/me/prompt-threads/${enc(id)}/messages`, "POST", body, key);
/** The AI message with status CANCELLED; 409 AI_JOB_NOT_CANCELLABLE once it already ended. */
export const cancelThreadQuestion = (id: string, messageId: string) =>
  api<ThreadMessage>(`/me/prompt-threads/${enc(id)}/messages/${enc(messageId)}/cancel`, "POST", {});

/** Minimal job view the workspace needs before it knows the purpose-specific shape. */
export type CreatedAiJob = { id: string; status: string; purpose?: string };
/** The existing create route; `key` must be fresh per attempt (the server replays a reused key). */
export const createRunJob = (classId: string, body: RunBody & { confirmedCredits?: number }, key: string) =>
  mutate<CreatedAiJob>(`/classes/${enc(classId)}/ai-jobs`, "POST", body, key);
