/**
 * Pure helpers of the prompt workspace (no React, no fetch, no runtime imports): UI record shapes, mapping of the P1
 * views, the strict per-purpose `defaults`, and the AiJob create body built from the "Thiết lập chạy" strip and the
 * resolved prompt text. Node-testable (`workspace-body.test.ts`). Limits mirror the BE create schemas
 * (`ai-job-contract.ts`, `assessment-blueprint.ts`, `lab-challenge-contract.ts`); keep them in sync.
 */
import type { PromptSummaryView, PromptTemplateView, PromptVersionView, PromptView } from "./workspace-api";

export type PromptPurpose = "GENERATE_RESOURCE" | "GENERATE_ASSESSMENT" | "DRAFT_LAB_CHALLENGE";
export type TargetKind = "DECK" | "STUDY_QUIZ" | "TEST";
export type Difficulty = "FOUNDATION" | "STANDARD" | "ADVANCED";
export type AssessmentType = "REGULAR_15M" | "MIDTERM_45M";
export type CognitiveLevel = "RECALL" | "UNDERSTAND" | "APPLY";
export type AssessmentLab = { labId: string; releaseId: string; challengeId: string };
export type AssessmentSections = { mcqCount: number; writtenCount: number; lab: AssessmentLab | null };

export interface PromptDefaults {
  targetKind?: TargetKind;
  itemCount?: number;
  /** `null` is the UI's "Không chỉ định"; it is never sent (the BE schema has no null difficulty). */
  difficulty?: Difficulty | null;
  assessmentType?: AssessmentType;
  matrix?: Record<CognitiveLevel, number>;
  sections?: AssessmentSections;
  proposalCount?: number;
}

export interface PromptRecord {
  id: string;
  title: string;
  purpose: PromptPurpose;
  /** Full body for a prompt loaded with GET /me/prompts/:id; the 160-character preview for a list item. */
  body: string;
  /** False for list items: open the prompt with GET /me/prompts/:id before editing. */
  bodyComplete: boolean;
  defaults: PromptDefaults;
  version: number;
  pinned: boolean;
  archived: boolean;
  /** "Mẫu hệ thống": a summary of the code-owned system prompt, never its text. */
  isSystem?: boolean;
  summary?: string;
  promptVersion?: string;
  lastRunAt?: string | null;
  updatedAt: string;
}

export interface PromptVersionRecord {
  id: string;
  promptId: string;
  version: number;
  title: string;
  body: string;
  defaults: PromptDefaults;
  note: string;
  createdAt: string;
}

export interface EditorTab {
  tabId: string;
  promptId: string;
  title: string;
  savedTitle: string;
  purpose: PromptPurpose;
  body: string;
  savedBody: string;
  defaults: PromptDefaults;
  savedDefaults: PromptDefaults;
  version: number;
  isSystem?: boolean;
  summary?: string;
}

export interface PromptsFilter {
  purpose?: PromptPurpose;
  search?: string;
  archived?: boolean;
}

export interface WorkspaceClass {
  id: string;
  name: string;
  grade: number;
}

export interface WorkspaceLesson {
  id: string;
  title: string;
  grade: number;
  subject: { name: string };
}

// ---------- limits and defaults (mirror the BE) ----------

export const MAX_CARDS_PER_JOB = 30;
export const MAX_QUESTIONS_PER_JOB = 20;
export const MAX_MCQ = 20;
export const MAX_WRITTEN = 3;
export const MAX_SLOTS = 24;
export const MAX_PROPOSALS_PER_JOB = 3;
export const MAX_INSTRUCTION_LENGTH = 1000;

export const maxItemsFor = (kind: TargetKind) => (kind === "DECK" ? MAX_CARDS_PER_JOB : MAX_QUESTIONS_PER_JOB);

/** BE `ASSESSMENT_DEFAULTS` (also mirrored by `classes/exam-ai-view.ts`). */
export const ASSESSMENT_DEFAULTS: Record<AssessmentType, { mcqCount: number; writtenCount: number; matrix: Record<CognitiveLevel, number> }> = {
  REGULAR_15M: { mcqCount: 6, writtenCount: 1, matrix: { RECALL: 40, UNDERSTAND: 40, APPLY: 20 } },
  MIDTERM_45M: { mcqCount: 10, writtenCount: 2, matrix: { RECALL: 30, UNDERSTAND: 40, APPLY: 30 } },
};

/** Values shown in the strip when a prompt's defaults leave a setting out (the strip and the run use the same ones). */
export const FALLBACK_ITEM_COUNT = 6;
export const FALLBACK_PROPOSAL_COUNT = 2;

/** Defaults and body of a new prompt per purpose. */
export const STARTER_DEFAULTS: Record<PromptPurpose, PromptDefaults> = {
  GENERATE_RESOURCE: { targetKind: "STUDY_QUIZ", itemCount: 5, difficulty: "STANDARD" },
  GENERATE_ASSESSMENT: {
    assessmentType: "REGULAR_15M",
    matrix: { ...ASSESSMENT_DEFAULTS.REGULAR_15M.matrix },
    sections: { mcqCount: ASSESSMENT_DEFAULTS.REGULAR_15M.mcqCount, writtenCount: ASSESSMENT_DEFAULTS.REGULAR_15M.writtenCount, lab: null },
  },
  DRAFT_LAB_CHALLENGE: { proposalCount: FALLBACK_PROPOSAL_COUNT },
};
export const STARTER_BODY: Record<PromptPurpose, string> = {
  GENERATE_RESOURCE: "Soạn {so_muc} {loai} cho bài {bai_hoc} ({mon} khối {khoi}) ở mức độ {muc_do}.",
  GENERATE_ASSESSMENT: "Soạn đề kiểm tra cho bài {bai_hoc} (môn {mon} khối {khoi}).",
  DRAFT_LAB_CHALLENGE: "Đề xuất thử thách thí nghiệm cho bài {bai_hoc} ({mon} khối {khoi}).",
};

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.max(min, Math.min(max, n));
};
const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T => typeof value === "string" && (options as readonly string[]).includes(value);
const TARGET_KINDS = ["DECK", "STUDY_QUIZ", "TEST"] as const;
const DIFFICULTIES = ["FOUNDATION", "STANDARD", "ADVANCED"] as const;
const ASSESSMENT_TYPES = ["REGULAR_15M", "MIDTERM_45M"] as const;
const LEVELS = ["RECALL", "UNDERSTAND", "APPLY"] as const;

const isLab = (value: unknown): value is AssessmentLab =>
  !!value && typeof value === "object" &&
  ["labId", "releaseId", "challengeId"].every((key) => typeof (value as Record<string, unknown>)[key] === "string" && ((value as Record<string, string>)[key]).trim().length > 0);

const readMatrix = (value: unknown): Record<CognitiveLevel, number> | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  if (!LEVELS.every((level) => typeof raw[level] === "number" && Number.isInteger(raw[level]) && (raw[level] as number) >= 0 && (raw[level] as number) <= 100)) return undefined;
  return { RECALL: raw.RECALL as number, UNDERSTAND: raw.UNDERSTAND as number, APPLY: raw.APPLY as number };
};

const readSections = (value: unknown): AssessmentSections | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  if (typeof raw.mcqCount !== "number" || typeof raw.writtenCount !== "number") return undefined;
  return {
    mcqCount: clampInt(raw.mcqCount, 0, MAX_MCQ, 0),
    writtenCount: clampInt(raw.writtenCount, 0, MAX_WRITTEN, 0),
    lab: isLab(raw.lab) ? { labId: raw.lab.labId, releaseId: raw.lab.releaseId, challengeId: raw.lab.challengeId } : null,
  };
};

/**
 * Strict `defaults` for a purpose, as `PROMPT_DEFAULTS` in prompts-contract.ts accepts them: only that purpose's keys,
 * values in range, and no null (an unset difficulty is left out). Used both to read server defaults into the UI and to
 * send them back, so a round trip never produces 400 VALIDATION_FAILED.
 */
export function cleanDefaults(purpose: PromptPurpose, input: Record<string, unknown> | PromptDefaults | null | undefined): PromptDefaults {
  const raw = (input ?? {}) as Record<string, unknown>;
  const out: PromptDefaults = {};
  if (purpose === "GENERATE_RESOURCE") {
    if (isOneOf(raw.targetKind, TARGET_KINDS)) out.targetKind = raw.targetKind;
    if (typeof raw.itemCount === "number") out.itemCount = clampInt(raw.itemCount, 1, MAX_CARDS_PER_JOB, 1);
    if (isOneOf(raw.difficulty, DIFFICULTIES)) out.difficulty = raw.difficulty;
  } else if (purpose === "GENERATE_ASSESSMENT") {
    if (isOneOf(raw.assessmentType, ASSESSMENT_TYPES)) out.assessmentType = raw.assessmentType;
    const matrix = readMatrix(raw.matrix);
    if (matrix) out.matrix = matrix;
    const sections = readSections(raw.sections);
    if (sections) out.sections = sections;
  } else {
    if (typeof raw.proposalCount === "number") out.proposalCount = clampInt(raw.proposalCount, 1, MAX_PROPOSALS_PER_JOB, 1);
  }
  return out;
}

/** The settings a run uses (and the strip shows): the prompt's defaults with the documented fallbacks filled in. */
export function effectiveSettings(purpose: PromptPurpose, defaults: PromptDefaults) {
  if (purpose === "GENERATE_RESOURCE") {
    const targetKind: TargetKind = defaults.targetKind ?? "STUDY_QUIZ";
    return {
      targetKind,
      itemCount: clampInt(defaults.itemCount, 1, maxItemsFor(targetKind), FALLBACK_ITEM_COUNT),
      difficulty: defaults.difficulty ?? null,
    };
  }
  if (purpose === "GENERATE_ASSESSMENT") {
    const assessmentType: AssessmentType = defaults.assessmentType ?? "REGULAR_15M";
    const base = ASSESSMENT_DEFAULTS[assessmentType];
    return {
      assessmentType,
      matrix: defaults.matrix ?? { ...base.matrix },
      sections: defaults.sections ?? { mcqCount: base.mcqCount, writtenCount: base.writtenCount, lab: null },
    };
  }
  return { proposalCount: clampInt(defaults.proposalCount, 1, MAX_PROPOSALS_PER_JOB, FALLBACK_PROPOSAL_COUNT) };
}

/** Context for `resolvePrompt`: lesson metadata from the context bar plus the effective run settings. */
export function resolveContext(purpose: PromptPurpose, lesson: WorkspaceLesson | null, defaults: PromptDefaults) {
  const settings = effectiveSettings(purpose, defaults) as Partial<{
    targetKind: TargetKind; itemCount: number; difficulty: Difficulty | null; assessmentType: AssessmentType; sections: AssessmentSections; proposalCount: number;
  }>;
  return {
    lessonTitle: lesson?.title,
    grade: lesson?.grade,
    subject: lesson?.subject.name,
    itemCount: settings.itemCount,
    difficulty: settings.difficulty ?? null,
    targetKind: settings.targetKind,
    assessmentType: settings.assessmentType,
    sections: settings.sections,
    proposalCount: settings.proposalCount,
  };
}

// ---------- run body ----------

export type RunBody =
  | { purpose: "GENERATE_RESOURCE"; targetKind: TargetKind; lessonId: string; itemCount: number; difficulty?: Difficulty; instruction?: string }
  | { purpose: "GENERATE_ASSESSMENT"; lessonId: string; assessmentType: AssessmentType; matrix: Record<CognitiveLevel, number>; sections: AssessmentSections; instruction?: string }
  | { purpose: "DRAFT_LAB_CHALLENGE"; lessonId: string; proposalCount: number; instruction?: string };

/**
 * The `POST classes/:id/ai-jobs` body (and the estimate body) for a prompt: the strip settings of its purpose plus the
 * resolved text as `instruction` (trimmed, omitted when empty, exactly what the preview shows). `confirmedCredits` is
 * added separately, only while credits are on.
 */
export function buildRunBody(purpose: PromptPurpose, lessonId: string, defaults: PromptDefaults, resolvedText: string): RunBody {
  const instruction = resolvedText.trim();
  const extra = instruction ? { instruction } : {};
  if (purpose === "GENERATE_RESOURCE") {
    const s = effectiveSettings(purpose, defaults) as { targetKind: TargetKind; itemCount: number; difficulty: Difficulty | null };
    return { purpose, targetKind: s.targetKind, lessonId, itemCount: s.itemCount, ...(s.difficulty ? { difficulty: s.difficulty } : {}), ...extra };
  }
  if (purpose === "GENERATE_ASSESSMENT") {
    const s = effectiveSettings(purpose, defaults) as { assessmentType: AssessmentType; matrix: Record<CognitiveLevel, number>; sections: AssessmentSections };
    return {
      purpose,
      lessonId,
      assessmentType: s.assessmentType,
      matrix: { RECALL: s.matrix.RECALL, UNDERSTAND: s.matrix.UNDERSTAND, APPLY: s.matrix.APPLY },
      sections: { mcqCount: s.sections.mcqCount, writtenCount: s.sections.writtenCount, lab: s.sections.lab },
      ...extra,
    };
  }
  const s = effectiveSettings(purpose, defaults) as { proposalCount: number };
  return { purpose, lessonId, proposalCount: s.proposalCount, ...extra };
}

export type RunProblem = "NO_CLASS" | "NO_LESSON" | "EMPTY_PROMPT" | "INSTRUCTION_TOO_LONG" | "MATRIX_NOT_100" | "SECTIONS_TOO_FEW" | "TOO_MANY_SLOTS";

/** Client-side checks the create schema would reject (the server stays the authority). */
export function runProblems(classId: string | null | undefined, body: RunBody): RunProblem[] {
  const problems: RunProblem[] = [];
  if (!classId) problems.push("NO_CLASS");
  if (!body.lessonId) problems.push("NO_LESSON");
  if (!body.instruction) problems.push("EMPTY_PROMPT");
  if ((body.instruction?.length ?? 0) > MAX_INSTRUCTION_LENGTH) problems.push("INSTRUCTION_TOO_LONG");
  if (body.purpose === "GENERATE_ASSESSMENT") {
    const { RECALL, UNDERSTAND, APPLY } = body.matrix;
    if (RECALL + UNDERSTAND + APPLY !== 100) problems.push("MATRIX_NOT_100");
    const { mcqCount, writtenCount, lab } = body.sections;
    if ([mcqCount > 0, writtenCount > 0, lab !== null].filter(Boolean).length < 2) problems.push("SECTIONS_TOO_FEW");
    if (mcqCount + writtenCount + (lab ? 1 : 0) > MAX_SLOTS) problems.push("TOO_MANY_SLOTS");
  }
  return problems;
}

// ---------- mapping of the P1 views ----------

export function toPromptRecord(view: PromptView | PromptSummaryView): PromptRecord {
  const full = "body" in view;
  return {
    id: view.id,
    title: view.title,
    purpose: view.purpose,
    body: full ? view.body : view.bodyPreview,
    bodyComplete: full,
    defaults: cleanDefaults(view.purpose, view.defaults),
    version: view.version,
    pinned: view.pinned,
    archived: view.archivedAt !== null,
    lastRunAt: view.lastRunAt,
    updatedAt: view.updatedAt,
  };
}

export function toVersionRecord(promptId: string, purpose: PromptPurpose, view: PromptVersionView): PromptVersionRecord {
  return {
    id: `v${view.version}`,
    promptId,
    version: view.version,
    title: view.title,
    body: view.body,
    defaults: cleanDefaults(purpose, view.defaults),
    note: view.title,
    createdAt: view.createdAt,
  };
}

export const SYSTEM_PROMPT_PREFIX = "system:";
export const systemPromptId = (purpose: PromptPurpose) => `${SYSTEM_PROMPT_PREFIX}${purpose}`;
export const isSystemPromptId = (id: string) => id.startsWith(SYSTEM_PROMPT_PREFIX);

/** A system template as a read-only library item: its summary in the UI language, never the system prompt text. */
export function toTemplateRecord(view: PromptTemplateView, title: string, locale: "vi" | "en"): PromptRecord {
  return {
    id: systemPromptId(view.purpose),
    title,
    purpose: view.purpose,
    body: "",
    bodyComplete: true,
    defaults: { ...STARTER_DEFAULTS[view.purpose] },
    version: 1,
    pinned: false,
    archived: false,
    isSystem: true,
    summary: locale === "en" ? view.summaryEn : view.summaryVi,
    promptVersion: view.promptVersion,
    updatedAt: "",
  };
}

// ---------- run kept per editor tab (sessionStorage) ----------

export interface TabRun {
  jobId: string;
  classId: string;
  lessonId: string;
  promptId: string;
  purpose: PromptPurpose;
  ranAt: string;
}

export const tabRunStorageKey = (tabId: string) => `nexalab:aiw:tab-run:v1:${tabId}`;

/** Parses a stored run; anything malformed reads as "no run" (storage is a convenience, never trusted). */
export function parseTabRun(raw: string | null): TabRun | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<TabRun>;
    const purposes: PromptPurpose[] = ["GENERATE_RESOURCE", "GENERATE_ASSESSMENT", "DRAFT_LAB_CHALLENGE"];
    if (
      typeof value.jobId === "string" && value.jobId &&
      typeof value.classId === "string" && value.classId &&
      typeof value.lessonId === "string" &&
      typeof value.promptId === "string" &&
      typeof value.ranAt === "string" &&
      purposes.includes(value.purpose as PromptPurpose)
    ) {
      return { jobId: value.jobId, classId: value.classId, lessonId: value.lessonId, promptId: value.promptId, purpose: value.purpose as PromptPurpose, ranAt: value.ranAt };
    }
  } catch {
    // fall through
  }
  return null;
}

// ---------- line diff ("So sánh thay đổi") ----------

export interface DiffLine {
  type: "same" | "added" | "removed";
  text: string;
}

export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "removed", text: a[i] });
      i++;
    } else {
      result.push({ type: "added", text: b[j] });
      j++;
    }
  }
  while (i < m) result.push({ type: "removed", text: a[i++] });
  while (j < n) result.push({ type: "added", text: b[j++] });
  return result;
}
