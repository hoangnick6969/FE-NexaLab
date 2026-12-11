import { useCallback, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { idempotencyKey, isApiError } from "../../lib/api";
import { defineText, getLocale } from "../../i18n";
import { quotaResetText } from "../ai-usage/quota-reset";
import {
  archivePrompt,
  askThreadQuestion,
  cancelThreadQuestion,
  createPrompt,
  createRunJob,
  createThread,
  deleteAllThreads,
  deletePrompt,
  deleteThread,
  duplicatePrompt,
  estimateRunCredits,
  estimateThreadQuestion,
  fetchCreditBalance,
  getPrompt,
  getThread,
  listActiveClasses,
  listClassLessons,
  listPrompts,
  listPromptTemplates,
  listPromptVersions,
  listThreads,
  recordPromptRun,
  renameThread,
  resolvePromptOnServer,
  restorePromptVersion,
  unarchivePrompt,
  updatePrompt,
  type AskQuestionAnswer,
  type ResolvePromptInput,
} from "./workspace-api";
import {
  appendMessages,
  attemptFingerprint,
  replaceMessage,
  shouldPollThread,
  threadPollInterval,
  type ThreadDetail,
  type ThreadMessage,
  type ThreadSummary,
} from "./chat-view";
import {
  cleanDefaults,
  parseTabRun,
  STARTER_BODY,
  STARTER_DEFAULTS,
  tabRunStorageKey,
  toPromptRecord,
  toTemplateRecord,
  toVersionRecord,
  type PromptDefaults,
  type PromptPurpose,
  type PromptRecord,
  type PromptsFilter,
  type RunBody,
  type TabRun,
  type WorkspaceClass,
  type WorkspaceLesson,
} from "./workspace-body";

export type {
  AssessmentType,
  Difficulty,
  EditorTab,
  PromptDefaults,
  PromptPurpose,
  PromptRecord,
  PromptVersionRecord,
  TabRun,
  TargetKind,
  WorkspaceClass,
  WorkspaceLesson,
} from "./workspace-body";

/** Real TanStack Query hooks of the prompt workspace: TAI-08 P1 prompts and runs, P2 Q&A threads. */
const text = defineText({
  vi: {
    systemTitle: (purpose: string) => `Mẫu hệ thống: ${purpose}`,
    purposes: { GENERATE_RESOURCE: "Tạo học liệu", GENERATE_ASSESSMENT: "Tạo đề kiểm tra", DRAFT_LAB_CHALLENGE: "Thử thách phòng lab" } as Record<PromptPurpose, string>,
    copySuffix: "bản sao",
    titleTaken: "Bạn đã có prompt khác cùng tên. Hãy đặt tên khác.",
    personalData: "Prompt có thông tin cá nhân (email hoặc số điện thoại). Hãy xoá trước khi lưu.",
    limitReached: "Đã đạt tối đa 200 prompt chưa lưu trữ. Hãy lưu trữ hoặc xoá bớt prompt cũ.",
    versionGone: "Phiên bản này không còn được lưu. Hãy chọn phiên bản khác.",
    notFound: "Không tìm thấy prompt. Có thể prompt đã bị xoá.",
    conflict: "Prompt đã được sửa ở nơi khác.",
    threadNotFound: "Không tìm thấy cuộc hỏi đáp. Có thể cuộc này đã bị xoá.",
    threadLimit: "Đã có tối đa 100 cuộc hỏi đáp. Hãy xoá bớt cuộc cũ.",
    threadFull: "Cuộc hỏi đáp đã đủ 200 tin nhắn. Hãy mở cuộc hỏi đáp mới.",
    personalQuestion: "Câu hỏi có thông tin cá nhân (email hoặc số điện thoại). Hãy xoá trước khi gửi.",
    personalDraft: "Prompt đính kèm có thông tin cá nhân (email hoặc số điện thoại). Hãy xoá hoặc bỏ đính kèm trước khi gửi.",
    studentQuestion: "Câu hỏi có tên hoặc tên đăng nhập của học sinh trong lớp. Hãy xoá trước khi gửi.",
    studentDraft: "Prompt đính kèm có tên hoặc tên đăng nhập của học sinh trong lớp. Hãy xoá hoặc bỏ đính kèm trước khi gửi.",
    providerOff: "Trợ lý AI chưa sẵn sàng. Thầy cô thử lại sau.",
    quotaExceeded: "Đã hết lượt hỏi đáp AI hoặc đang có một câu trả lời chưa xong. Xem hạn mức ở thẻ “Tín dụng”.",
    estimateChanged: "Mức tín dụng ước tính đã đổi. Thầy cô kiểm tra rồi xác nhận lại.",
    creditsShort: (required: number, available: number) => `Không đủ tín dụng: cần ${required}, còn ${available}.`,
    keyReused: "Câu hỏi đã được gửi với nội dung khác. Thầy cô bấm Gửi lại.",
    classArchived: "Lớp của cuộc hỏi đáp đã lưu trữ. Hãy chọn lớp khác và mở cuộc hỏi đáp mới.",
    lessonNotAvailable: "Bài học không còn dùng được cho lớp này. Hãy chọn bài học khác.",
    notCancellable: "Câu trả lời đã xong nên không huỷ được nữa.",
  },
  en: {
    systemTitle: (purpose: string) => `System template: ${purpose}`,
    purposes: { GENERATE_RESOURCE: "Learning resources", GENERATE_ASSESSMENT: "Assessments", DRAFT_LAB_CHALLENGE: "Lab challenges" } as Record<PromptPurpose, string>,
    copySuffix: "copy",
    titleTaken: "You already have another prompt with this name. Choose a different name.",
    personalData: "The prompt contains personal data (an email or phone number). Remove it before saving.",
    limitReached: "You have reached 200 active prompts. Archive or delete older prompts first.",
    versionGone: "This version is no longer kept. Choose another version.",
    notFound: "Prompt not found. It may have been deleted.",
    conflict: "Prompt was modified elsewhere.",
    threadNotFound: "Conversation not found. It may have been deleted.",
    threadLimit: "You have reached 100 conversations. Delete older ones first.",
    threadFull: "This conversation has reached 200 messages. Start a new conversation.",
    personalQuestion: "The question contains personal data (an email or phone number). Remove it before sending.",
    personalDraft: "The attached prompt contains personal data (an email or phone number). Remove it or untick the attachment before sending.",
    studentQuestion: "The question contains the name or username of a student in the class. Remove it before sending.",
    studentDraft: "The attached prompt contains the name or username of a student in the class. Remove it or untick the attachment before sending.",
    providerOff: "The AI assistant is not available yet. Please try again later.",
    quotaExceeded: "You have no AI Q&A requests left, or an answer is still in progress. See the limits in the “Credits” tab.",
    estimateChanged: "The estimated credits changed. Check them and confirm again.",
    creditsShort: (required: number, available: number) => `Not enough credits: ${required} needed, ${available} left.`,
    keyReused: "This question was already sent with different content. Press Send again.",
    classArchived: "The class of this conversation is archived. Choose another class and start a new conversation.",
    lessonNotAvailable: "The lesson is no longer available for this class. Choose another lesson.",
    notCancellable: "The answer has already finished, so it can no longer be cancelled.",
  },
});

export const KEYS = {
  prompts: (filter?: PromptsFilter) => ["aiw", "prompts", filter ?? {}] as const,
  prompt: (id: string | null | undefined) => ["aiw", "prompt", id ?? null] as const,
  versions: (id: string | null | undefined) => ["aiw", "versions", id ?? null] as const,
  templates: ["aiw", "templates"] as const,
  classes: ["classes", "ACTIVE"] as const,
  lessons: (classId: string | null | undefined) => ["class-resource-lessons", classId ?? null] as const,
  /** Threads of one prompt; `null` = threads bound to no prompt (system template or no tab open). */
  threads: (promptId: string | null | undefined) => ["aiw", "threads", promptId ?? null] as const,
  thread: (id: string | null | undefined) => ["aiw", "thread", id ?? null] as const,
};

/** A prompt error as the editor shows it: own copy for the P1 codes, never the text the teacher typed. */
export type PromptErrorInfo = { code: string; message: string; range?: { start: number; end: number } };
export function describePromptError(error: unknown): PromptErrorInfo | null {
  if (!error) return null;
  const t = text();
  if (isApiError(error)) {
    switch (error.code) {
      case "PROMPT_TITLE_TAKEN":
        return { code: error.code, message: t.titleTaken };
      case "PROMPT_CONTAINS_PERSONAL_DATA": {
        const details = error.details as { start?: number; end?: number } | undefined;
        const range = typeof details?.start === "number" && typeof details?.end === "number" ? { start: details.start, end: details.end } : undefined;
        return { code: error.code, message: t.personalData, range };
      }
      case "PROMPT_LIMIT_REACHED":
        return { code: error.code, message: t.limitReached };
      case "PROMPT_VERSION_NOT_FOUND":
        return { code: error.code, message: t.versionGone };
      case "PROMPT_NOT_FOUND":
        return { code: error.code, message: t.notFound };
      case "PROMPT_VERSION_CONFLICT":
        return { code: error.code, message: t.conflict };
      default:
        return { code: error.code, message: error.message };
    }
  }
  return { code: "UNKNOWN", message: error instanceof Error ? error.message : String(error) };
}
export const isVersionConflict = (error: unknown) => isApiError(error, "PROMPT_VERSION_CONFLICT");

function invalidatePrompt(qc: ReturnType<typeof useQueryClient>, id?: string) {
  void qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
  if (id) {
    void qc.invalidateQueries({ queryKey: KEYS.prompt(id) });
    void qc.invalidateQueries({ queryKey: KEYS.versions(id) });
  }
}

// ---------- prompts ----------

/** GET /me/prompts. Without `archived` it loads both the active and the archived list (the library shows both). */
export function usePrompts(filter?: PromptsFilter) {
  return useQuery({
    queryKey: KEYS.prompts(filter),
    queryFn: async () => {
      const query = { purpose: filter?.purpose, q: filter?.search };
      const lists = filter?.archived === undefined
        ? await Promise.all([listPrompts({ ...query, archived: false }), listPrompts({ ...query, archived: true })])
        : [await listPrompts({ ...query, archived: filter.archived })];
      return lists.flatMap((list) => list.prompts.map(toPromptRecord));
    },
  });
}

/** GET /me/prompts/:id (full body). */
export function usePrompt(id: string | null | undefined) {
  return useQuery({
    queryKey: KEYS.prompt(id),
    enabled: Boolean(id),
    queryFn: async () => toPromptRecord(await getPrompt(id!)),
  });
}

/** Loads the latest full prompt (list items only carry a 160-character preview). */
export function usePromptLoader() {
  const qc = useQueryClient();
  return useCallback(
    (id: string) => qc.fetchQuery({ queryKey: KEYS.prompt(id), queryFn: async () => toPromptRecord(await getPrompt(id)), staleTime: 0 }),
    [qc],
  );
}

/** GET /ai/prompt-templates as read-only "Mẫu hệ thống" library items (summaries only). */
export function usePromptTemplates() {
  const locale = getLocale() === "en" ? "en" : "vi";
  return useQuery({
    queryKey: [...KEYS.templates, locale],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const t = text();
      const { templates } = await listPromptTemplates();
      return templates.map((view) => toTemplateRecord(view, t.systemTitle(t.purposes[view.purpose]), locale));
    },
  });
}

/**
 * PATCH /me/prompts/:id with `expectedVersion`. `overwrite` ("Ghi đè thành phiên bản mới" after a 409) reads the
 * current version first and writes this content on top of it as a new version.
 */
export function useSavePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      purpose: PromptPurpose;
      title?: string;
      body?: string;
      defaults?: PromptDefaults;
      expectedVersion: number;
      overwrite?: boolean;
    }) => {
      const expectedVersion = input.overwrite ? (await getPrompt(input.id)).version : input.expectedVersion;
      const view = await updatePrompt(input.id, {
        expectedVersion,
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.defaults !== undefined ? { defaults: cleanDefaults(input.purpose, input.defaults) as Record<string, unknown> } : {}),
      });
      return toPromptRecord(view);
    },
    onSuccess: (updated) => {
      qc.setQueryData(KEYS.prompt(updated.id), updated);
      invalidatePrompt(qc, updated.id);
    },
    onError: (error, input) => {
      if (isVersionConflict(error)) invalidatePrompt(qc, input.id);
    },
  });
}

/** Pin / unpin: PATCH with `pinned` only (writes no version). */
export function useTogglePinPrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; pinned: boolean; expectedVersion: number }) =>
      toPromptRecord(await updatePrompt(input.id, { expectedVersion: input.expectedVersion, pinned: input.pinned })),
    onSettled: (_data, _error, input) => invalidatePrompt(qc, input.id),
  });
}

/** POST /me/prompts (version 1). Body and defaults fall back to the starter ones of the purpose. */
export function useCreatePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; purpose: PromptPurpose; body?: string; defaults?: PromptDefaults }) =>
      toPromptRecord(
        await createPrompt({
          purpose: input.purpose,
          title: input.title.trim(),
          body: input.body ?? STARTER_BODY[input.purpose],
          defaults: cleanDefaults(input.purpose, input.defaults ?? STARTER_DEFAULTS[input.purpose]) as Record<string, unknown>,
        }),
      ),
    onSuccess: (created) => {
      qc.setQueryData(KEYS.prompt(created.id), created);
      invalidatePrompt(qc);
    },
  });
}

/** POST /me/prompts/:id/duplicate ("<title> (bản sao)"). */
export function useDuplicatePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string }) => toPromptRecord(await duplicatePrompt(input.id)),
    onSuccess: (created) => {
      qc.setQueryData(KEYS.prompt(created.id), created);
      invalidatePrompt(qc);
    },
  });
}

/** "Nhân bản" of a system template: a new own prompt of that purpose with the starter body and defaults. */
export function useCopyTemplate() {
  const create = useCreatePrompt();
  return {
    ...create,
    copy: (template: PromptRecord) => create.mutateAsync({ title: `${template.title} (${text().copySuffix})`, purpose: template.purpose }),
  };
}

/** GET /me/prompts/:id/versions, newest first. */
export function usePromptVersions(id: string | null | undefined, purpose: PromptPurpose | undefined) {
  return useQuery({
    queryKey: KEYS.versions(id),
    enabled: Boolean(id && purpose),
    queryFn: async () => (await listPromptVersions(id!)).versions.map((view) => toVersionRecord(id!, purpose!, view)),
  });
}

/** POST /me/prompts/:id/versions/:version/restore: a new version whose content equals the chosen one. */
export function useRestoreVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { promptId: string; version: number; expectedVersion: number }) =>
      toPromptRecord(await restorePromptVersion(input.promptId, input.version, input.expectedVersion)),
    onSuccess: (updated) => {
      qc.setQueryData(KEYS.prompt(updated.id), updated);
      invalidatePrompt(qc, updated.id);
    },
    onError: (_error, input) => invalidatePrompt(qc, input.promptId),
  });
}

/** POST archive / unarchive (no version). Unarchive can answer 409 PROMPT_TITLE_TAKEN or PROMPT_LIMIT_REACHED. */
export function useArchivePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; archived: boolean }) =>
      toPromptRecord(await (input.archived ? archivePrompt(input.id) : unarchivePrompt(input.id))),
    onSettled: (_data, _error, input) => invalidatePrompt(qc, input.id),
  });
}

/** DELETE /me/prompts/:id (204; versions cascade). */
export function useDeletePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string }) => {
      await deletePrompt(input.id);
      return { id: input.id };
    },
    onSuccess: ({ id }) => {
      qc.removeQueries({ queryKey: KEYS.prompt(id) });
      qc.removeQueries({ queryKey: KEYS.versions(id) });
      invalidatePrompt(qc);
    },
  });
}

/** POST /me/prompts/:id/resolve: the server's resolution of the SAVED body (tests, Studio picker). */
export function useResolvePrompt() {
  return useMutation({ mutationFn: (input: { id: string } & ResolvePromptInput) => {
    const { id, ...body } = input;
    return resolvePromptOnServer(id, body);
  } });
}

// ---------- context bar ----------

export function useTeacherClasses() {
  return useQuery({
    queryKey: KEYS.classes,
    queryFn: listActiveClasses,
    select: (list): WorkspaceClass[] => list.map((c) => ({ id: c.id, name: c.name, grade: c.grade })),
  });
}

export function useClassLessons(classId: string | null | undefined) {
  return useQuery({
    queryKey: KEYS.lessons(classId),
    enabled: Boolean(classId),
    queryFn: () => listClassLessons(classId!),
    select: (data): WorkspaceLesson[] =>
      (data.lessons ?? []).map((l) => ({ id: l.id, title: l.title, grade: l.grade, subject: { name: l.subject?.name ?? "" } })),
  });
}

// ---------- run ----------

const memoryRuns = new Map<string, TabRun>();

export function readStoredTabRun(tabId: string | null): TabRun | null {
  if (!tabId) return null;
  const mem = memoryRuns.get(tabId);
  if (mem) return mem;
  try {
    return parseTabRun(sessionStorage.getItem(tabRunStorageKey(tabId)));
  } catch {
    return null;
  }
}

function storeTabRun(tabId: string, run: TabRun) {
  memoryRuns.set(tabId, run);
  try {
    sessionStorage.setItem(tabRunStorageKey(tabId), JSON.stringify(run));
  } catch {
    // Storage is optional
  }
}

/** Credit estimate for a run body (`enabled: false` = credits off: no confirm for credits, no confirmedCredits). */
export const estimateRun = (classId: string, body: RunBody) => estimateRunCredits(classId, body);

/**
 * "Chạy": POST classes/:id/ai-jobs with a fresh Idempotency-Key per attempt, then POST /me/prompts/:id/runs. The job id
 * is kept per editor tab (memory + sessionStorage), never in the `?aiJob=` URL param.
 */
export function useRunPrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      tabId: string;
      promptId: string;
      classId: string;
      body: RunBody;
      confirmedCredits?: number;
    }): Promise<TabRun> => {
      const job = await createRunJob(
        input.classId,
        { ...input.body, ...(input.confirmedCredits !== undefined ? { confirmedCredits: input.confirmedCredits } : {}) },
        idempotencyKey(),
      );
      const run: TabRun = { jobId: job.id, classId: input.classId, lessonId: input.body.lessonId, promptId: input.promptId, purpose: input.body.purpose, ranAt: new Date().toISOString() };
      storeTabRun(input.tabId, run);
      // lastRunAt is only used for "recently run" sorting: a failure here must not hide the job that was created.
      try {
        await recordPromptRun(input.promptId, job.id);
      } catch {
        // ignored on purpose
      }
      return run;
    },
    onSuccess: (run) => {
      void qc.invalidateQueries({ queryKey: ["my-credits"] });
      void qc.invalidateQueries({ queryKey: ["ai-quota"] });
      void qc.invalidateQueries({ queryKey: ["ai-jobs", run.classId] });
      void qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
    },
    onError: (error) => {
      if (isApiError(error, "AI_QUOTA_EXCEEDED")) void qc.invalidateQueries({ queryKey: ["ai-quota"] });
    },
  });
}

/** Balance for the "Tín dụng" tab; under the "my-credits" prefix, so runs and job updates refresh it. */
export function useMyCreditsSummary() {
  return useQuery({ queryKey: ["my-credits", "aiw-balance"], queryFn: fetchCreditBalance });
}

// ---------- P2 — Q&A threads ----------

/** A chat error as the chat pane shows it: own copy per code, never the text the teacher typed. */
export type ChatErrorInfo = {
  code: string;
  message: string;
  /** PROMPT_CONTAINS_PERSONAL_DATA: which field and where (offsets in the trimmed text that was sent). */
  field?: "question" | "promptDraft";
  range?: { start: number; end: number };
  /** AI_ESTIMATE_CHANGED: the server's new estimate. */
  credits?: number;
  /** AI_CREDITS_INSUFFICIENT: the shortfall, shown with the shared notice (link to /credits). */
  short?: { required: number; available: number };
};

export function describeChatError(error: unknown): ChatErrorInfo | null {
  if (!error) return null;
  const t = text();
  if (!isApiError(error)) return { code: "UNKNOWN", message: error instanceof Error ? error.message : String(error) };
  const details = (error.details ?? {}) as Record<string, unknown>;
  const num = (value: unknown) => (typeof value === "number" ? value : undefined);
  switch (error.code) {
    case "THREAD_NOT_FOUND":
      return { code: error.code, message: t.threadNotFound };
    case "THREAD_LIMIT_REACHED":
      return { code: error.code, message: t.threadLimit };
    case "THREAD_FULL":
      return { code: error.code, message: t.threadFull };
    case "PROMPT_CONTAINS_PERSONAL_DATA": {
      const field = details.field === "promptDraft" ? "promptDraft" : "question";
      const student = details.rule === "PL-08";
      const message = field === "promptDraft" ? (student ? t.studentDraft : t.personalDraft) : student ? t.studentQuestion : t.personalQuestion;
      const start = num(details.start);
      const end = num(details.end);
      return { code: error.code, message, field, range: start !== undefined && end !== undefined ? { start, end } : undefined };
    }
    case "AI_PROVIDER_NOT_CONFIGURED":
      return { code: error.code, message: t.providerOff };
    case "AI_QUOTA_EXCEEDED":
      return { code: error.code, message: quotaResetText(error) ?? t.quotaExceeded };
    case "AI_ESTIMATE_CHANGED":
      return { code: error.code, message: t.estimateChanged, credits: num(details.credits) };
    case "AI_CREDITS_INSUFFICIENT": {
      const short = { required: num(details.required) ?? 0, available: num(details.available) ?? 0 };
      return { code: error.code, message: t.creditsShort(short.required, short.available), short };
    }
    case "IDEMPOTENCY_KEY_REUSED":
      return { code: error.code, message: t.keyReused };
    case "CLASS_ARCHIVED":
      return { code: error.code, message: t.classArchived };
    case "LESSON_NOT_AVAILABLE":
      return { code: error.code, message: t.lessonNotAvailable };
    case "AI_JOB_NOT_CANCELLABLE":
      return { code: error.code, message: t.notCancellable };
    case "PROMPT_NOT_FOUND":
      return { code: error.code, message: t.notFound };
    default:
      return { code: error.code, message: error.message };
  }
}

function invalidateUsage(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ["ai-quota"] });
  void qc.invalidateQueries({ queryKey: ["my-credits"] });
}

/**
 * GET /me/prompt-threads?promptId= (dropdown). `promptId = null` (system template or no prompt open) lists the threads
 * bound to no prompt: the route has no filter for that, so the full list is filtered here.
 */
export function useThreads(promptId: string | null) {
  return useQuery({
    queryKey: KEYS.threads(promptId),
    queryFn: async () => {
      const { threads } = await listThreads(promptId ?? undefined);
      return promptId ? threads : threads.filter((thread) => thread.promptId === null);
    },
  });
}

/**
 * GET /me/prompt-threads/:id, polled every 1.5 s while an AI answer is PENDING/RUNNING; polling stops when none is
 * active, or when the only active ones are older than 6 minutes (shown as failed locally). When the last answer ends,
 * the quota, the credits and the thread list (title, preview) are refreshed.
 */
export function useThread(threadId: string | null) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: KEYS.thread(threadId),
    enabled: Boolean(threadId),
    queryFn: () => getThread(threadId!),
    refetchInterval: (q) => threadPollInterval(q.state.data?.messages, Date.now()),
    retry: (count, error) => !isApiError(error, "THREAD_NOT_FOUND") && count < 2,
  });
  const active = shouldPollThread(query.data?.messages, Date.now());
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active) {
      invalidateUsage(qc);
      void qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
    }
    wasActive.current = active;
  }, [active, qc]);
  return query;
}

/** POST /me/prompt-threads bound to the context bar's class + lesson and the active prompt (none for a system template). */
export function useCreateThread(binding: { classId: string; lessonId: string; promptId: string | null }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title?: string } = {}) =>
      createThread({
        classId: binding.classId,
        lessonId: binding.lessonId,
        ...(binding.promptId ? { promptId: binding.promptId } : {}),
        ...(input.title?.trim() ? { title: input.title.trim() } : {}),
      }),
    onSuccess: (thread) => {
      qc.setQueryData<ThreadDetail>(KEYS.thread(thread.id), { ...thread, messages: [] });
      // Put it in the dropdown at once so the new thread stays selected until the list refetch lands.
      const summary: ThreadSummary = {
        id: thread.id, title: thread.title, promptId: thread.promptId, classId: thread.classId, lessonId: thread.lessonId,
        updatedAt: thread.updatedAt, lastMessagePreview: null,
      };
      qc.setQueryData<ThreadSummary[]>(KEYS.threads(thread.promptId), (prev) =>
        prev ? [summary, ...prev.filter((item) => item.id !== thread.id)] : prev,
      );
      void qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
    },
  });
}

/** POST /me/prompt-threads/:id/estimate (`enabled: false` = credits off: send without confirmedCredits). */
export const estimateQuestion = (threadId: string) => estimateThreadQuestion(threadId);

export type AskQuestionInput = { threadId: string; question: string; promptDraft: string; confirmedCredits?: number };

/**
 * POST /me/prompt-threads/:id/messages. Each attempt gets a fresh Idempotency-Key; when an attempt fails and the very
 * same request (thread, question, draft, confirmed credits) is sent again, the key is reused so a request that did reach
 * the server replays instead of asking twice. A success clears it, so asking the same question again is a new attempt.
 */
export function useAskQuestion() {
  const qc = useQueryClient();
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  return useMutation({
    mutationFn: async (input: AskQuestionInput): Promise<AskQuestionAnswer> => {
      const fingerprint = attemptFingerprint(input);
      const key = attempt.current?.fingerprint === fingerprint ? attempt.current.key : idempotencyKey();
      attempt.current = { fingerprint, key };
      try {
        const answer = await askThreadQuestion(
          input.threadId,
          {
            question: input.question,
            promptDraft: input.promptDraft,
            ...(input.confirmedCredits !== undefined ? { confirmedCredits: input.confirmedCredits } : {}),
          },
          key,
        );
        attempt.current = null;
        return answer;
      } catch (error) {
        if (isApiError(error, "IDEMPOTENCY_KEY_REUSED")) attempt.current = null;
        throw error;
      }
    },
    onSuccess: (answer, input) => {
      qc.setQueryData<ThreadDetail>(KEYS.thread(input.threadId), (prev) =>
        prev ? appendMessages(prev, [answer.teacherMessage, answer.aiMessage]) : prev,
      );
      void qc.invalidateQueries({ queryKey: KEYS.thread(input.threadId) });
      void qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
      invalidateUsage(qc);
    },
    onError: (error, input) => {
      if (isApiError(error, "AI_QUOTA_EXCEEDED")) void qc.invalidateQueries({ queryKey: ["ai-quota"] });
      if (isApiError(error, "THREAD_NOT_FOUND")) {
        void qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
        qc.removeQueries({ queryKey: KEYS.thread(input.threadId) });
      }
    },
  });
}

/** POST /me/prompt-threads/:id/messages/:messageId/cancel (refund included). */
export function useCancelQuestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { threadId: string; messageId: string }) => cancelThreadQuestion(input.threadId, input.messageId),
    onSuccess: (message: ThreadMessage, input) => {
      qc.setQueryData<ThreadDetail>(KEYS.thread(input.threadId), (prev) => (prev ? replaceMessage(prev, message) : prev));
      invalidateUsage(qc);
    },
    onError: (error, input) => {
      // Already ended (or gone): show the real state.
      if (isApiError(error, "AI_JOB_NOT_CANCELLABLE") || isApiError(error, "NOT_FOUND")) {
        void qc.invalidateQueries({ queryKey: KEYS.thread(input.threadId) });
      }
    },
  });
}

/** PATCH /me/prompt-threads/:id { title }. */
export function useRenameThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; title: string }) => renameThread(input.id, input.title.trim()),
    onSuccess: (thread) => {
      qc.setQueryData<ThreadDetail>(KEYS.thread(thread.id), (prev) => (prev ? { ...prev, ...thread } : prev));
      void qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
    },
  });
}

/** DELETE /me/prompt-threads/:id (204; an active answer is cancelled and refunded). */
export function useDeleteThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string }) => {
      await deleteThread(input.id);
      return input;
    },
    onSuccess: ({ id }) => {
      qc.removeQueries({ queryKey: KEYS.thread(id) });
      void qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
      invalidateUsage(qc);
    },
  });
}

/** DELETE /me/prompt-threads (204): every thread of the teacher, across all prompts. */
export function useDeleteAllThreads() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => deleteAllThreads(),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["aiw", "thread"] });
      void qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
      invalidateUsage(qc);
    },
  });
}
