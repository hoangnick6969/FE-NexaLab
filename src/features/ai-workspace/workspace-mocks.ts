import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getLocale } from "../../i18n";

export type PromptPurpose = "GENERATE_RESOURCE" | "GENERATE_ASSESSMENT" | "DRAFT_LAB_CHALLENGE";
export type TargetKind = "DECK" | "STUDY_QUIZ" | "TEST";
export type Difficulty = "FOUNDATION" | "STANDARD" | "ADVANCED";
export type AssessmentType = "REGULAR_15M" | "MIDTERM_45M";

export interface PromptDefaults {
  targetKind?: TargetKind;
  itemCount?: number;
  difficulty?: Difficulty | null;
  assessmentType?: AssessmentType;
  sections?: { mcqCount: number; writtenCount: number; lab: unknown | null };
  proposalCount?: number;
}

export interface PromptRecord {
  id: string;
  title: string;
  purpose: PromptPurpose;
  body: string;
  defaults: PromptDefaults;
  version: number;
  pinned: boolean;
  archived: boolean;
  isSystem?: boolean;
  updatedAt: string;
}

export interface PromptVersionRecord {
  id: string;
  promptId: string;
  version: number;
  body: string;
  defaults: PromptDefaults;
  note: string;
  createdAt: string;
}

export type ThreadMessageStatus = "DONE" | "PENDING" | "FAILED";

export interface ThreadMessage {
  id: string;
  threadId: string;
  role: "TEACHER" | "ASSISTANT";
  content: string;
  status: ThreadMessageStatus;
  suggestedPrompt?: string;
  errorMessage?: string;
  attachedPrompt?: string;
  createdAt: string;
}

export interface PromptThread {
  id: string;
  promptId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ThreadMessage[];
}

export interface MockClass {
  id: string;
  name: string;
}

export interface MockLesson {
  id: string;
  title: string;
  grade: number;
  subject: { name: string };
}

export interface RunResultItem {
  id: string;
  title: string;
  detail: string;
  badge: string;
}

export interface RunResult {
  jobId: string;
  promptId: string;
  tabId: string;
  status: "SUCCEEDED";
  ranAt: string;
  lessonTitle: string;
  purpose: PromptPurpose;
  items: RunResultItem[];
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
}

export interface PromptsFilter {
  purpose?: PromptPurpose;
  search?: string;
  archived?: boolean;
}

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
  while (i < m) {
    result.push({ type: "removed", text: a[i++] });
  }
  while (j < n) {
    result.push({ type: "added", text: b[j++] });
  }
  return result;
}

export const MOCK_CLASSES: MockClass[] = [
  { id: "class-8a", name: "8A" },
];

export const MOCK_LESSONS: MockLesson[] = [
  { id: "lesson-ohm", title: "Định luật Ohm", grade: 8, subject: { name: "Khoa học tự nhiên" } },
  { id: "lesson-series", title: "Mạch điện nối tiếp", grade: 8, subject: { name: "Khoa học tự nhiên" } },
];

export const DEFAULT_PREVIEW_ITEMS: RunResultItem[] = [
  {
    id: "preview-1",
    title: "Câu 1 · Nhận biết biểu thức định luật Ohm",
    detail: "Khi hiệu điện thế giữa hai đầu dây dẫn tăng 2 lần thì cường độ dòng điện qua dây dẫn thay đổi thế nào?",
    badge: "Cơ bản",
  },
  {
    id: "preview-2",
    title: "Câu 2 · Vận dụng tính điện trở R",
    detail: "Đặt hiệu điện thế U = 12V vào hai đầu dây dẫn có dòng điện I = 0,4A chạy qua. Tính điện trở của dây dẫn.",
    badge: "Vừa",
  },
  {
    id: "preview-3",
    title: "Câu 3 · Phân tích đồ thị I - U",
    detail: "So sánh điện trở hai dây dẫn R1 và R2 dựa trên độ dốc đường đặc trưng Vôn - Ampe của bài Định luật Ohm.",
    badge: "Nâng cao",
  },
];

export const MOCK_SYSTEM_TEMPLATES: PromptRecord[] = [
  {
    id: "sys-resource",
    title: "Mẫu chuẩn: Tạo bộ câu hỏi ôn tập",
    purpose: "GENERATE_RESOURCE",
    body: "Soạn {so_muc} {loai} cho bài {bai_hoc} (môn {mon}, khối {khoi}) ở mức độ {muc_do}. Ưu tiên tình huống thực tế và giải thích rõ từng đáp án.",
    defaults: { targetKind: "STUDY_QUIZ", itemCount: 8, difficulty: "STANDARD" },
    version: 1,
    pinned: false,
    archived: false,
    isSystem: true,
    updatedAt: "2026-11-10T08:00:00.000Z",
  },
  {
    id: "sys-assessment",
    title: "Mẫu chuẩn: Đề kiểm tra theo ma trận",
    purpose: "GENERATE_ASSESSMENT",
    body: "Xây dựng đề kiểm tra cho bài {bai_hoc} ({mon} khối {khoi}) bám sát chuẩn kiến thức, phân bổ hợp lý giữa nhận biết, thông hiểu và vận dụng.",
    defaults: { assessmentType: "REGULAR_15M", sections: { mcqCount: 6, writtenCount: 2, lab: null } },
    version: 1,
    pinned: false,
    archived: false,
    isSystem: true,
    updatedAt: "2026-11-10T08:00:00.000Z",
  },
  {
    id: "sys-lab",
    title: "Mẫu chuẩn: Thử thách thực hành phòng lab",
    purpose: "DRAFT_LAB_CHALLENGE",
    body: "Đề xuất nhiệm vụ thí nghiệm khám phá cho bài {bai_hoc} ({mon} khối {khoi}), nêu rõ mục tiêu đo đạc và câu hỏi rút ra quy luật.",
    defaults: { proposalCount: 2 },
    version: 1,
    pinned: false,
    archived: false,
    isSystem: true,
    updatedAt: "2026-11-10T08:00:00.000Z",
  },
];

const initialPrompts: PromptRecord[] = [
  {
    id: "prompt-res-1",
    title: "Quiz vận dụng Định luật Ohm",
    purpose: "GENERATE_RESOURCE",
    body: "Tạo {so_muc} {loai} cho bài {bai_hoc} ({mon} khối {khoi}), mức độ {muc_do}.\nTập trung vào bài tập tính U, I, R và phân tích sai số thí nghiệm; tránh câu hỏi học thuộc lòng định nghĩa.",
    defaults: { targetKind: "STUDY_QUIZ", itemCount: 6, difficulty: "STANDARD" },
    version: 2,
    pinned: true,
    archived: false,
    updatedAt: "2026-12-06T09:30:00.000Z",
  },
  {
    id: "prompt-res-2",
    title: "Thẻ ghi nhớ công thức mạch điện",
    purpose: "GENERATE_RESOURCE",
    body: "Soạn {so_muc} {loai} cho bài {bai_hoc} thuộc môn {mon} khối {khoi}, mức độ {muc_do}. Mỗi thẻ nêu ngắn gọn đại lượng, đơn vị đo và ví dụ minh họa.",
    defaults: { targetKind: "DECK", itemCount: 10, difficulty: "FOUNDATION" },
    version: 2,
    pinned: false,
    archived: false,
    updatedAt: "2026-12-05T14:20:00.000Z",
  },
  {
    id: "prompt-asm-1",
    title: "Đề 15 phút kiểm tra nhanh",
    purpose: "GENERATE_ASSESSMENT",
    body: "Soạn đề kiểm tra cho bài {bai_hoc} (môn {mon} khối {khoi}). Yêu cầu đáp án rõ ràng, có thang điểm chi tiết cho phần tự luận tính toán.",
    defaults: { assessmentType: "REGULAR_15M", sections: { mcqCount: 6, writtenCount: 2, lab: null } },
    version: 2,
    pinned: false,
    archived: false,
    updatedAt: "2026-12-04T16:10:00.000Z",
  },
  {
    id: "prompt-asm-2",
    title: "Đề 45 phút tổng hợp chương Điện",
    purpose: "GENERATE_ASSESSMENT",
    body: "Lập đề kiểm tra định kỳ cho bài {bai_hoc} ({mon} khối {khoi}). Đảm bảo phân hóa học sinh khá giỏi ở câu vận dụng thực tế.",
    defaults: { assessmentType: "MIDTERM_45M", sections: { mcqCount: 12, writtenCount: 3, lab: null } },
    version: 2,
    pinned: false,
    archived: false,
    updatedAt: "2026-12-03T11:00:00.000Z",
  },
  {
    id: "prompt-lab-1",
    title: "Thử thách đo U-I tìm điện trở",
    purpose: "DRAFT_LAB_CHALLENGE",
    body: "Đề xuất thử thách thí nghiệm cho bài {bai_hoc} ({mon} khối {khoi}) giúp học sinh tự thay đổi biến trở để tìm điện trở chưa biết.",
    defaults: { proposalCount: 3 },
    version: 2,
    pinned: false,
    archived: false,
    updatedAt: "2026-12-02T10:15:00.000Z",
  },
  {
    id: "prompt-lab-2",
    title: "Nhiệm vụ kiểm chứng mạch nối tiếp (cũ)",
    purpose: "DRAFT_LAB_CHALLENGE",
    body: "Thiết kế nhiệm vụ thực hành bài {bai_hoc} ({mon} khối {khoi}) yêu cầu học sinh đo cường độ dòng điện tại 3 điểm trên mạch nối tiếp.",
    defaults: { proposalCount: 2 },
    version: 2,
    pinned: false,
    archived: true,
    updatedAt: "2026-11-28T08:45:00.000Z",
  },
];

const initialVersions: Record<string, PromptVersionRecord[]> = {
  "prompt-res-1": [
    {
      id: "v-res-1-2",
      promptId: "prompt-res-1",
      version: 2,
      body: initialPrompts[0].body,
      defaults: { ...initialPrompts[0].defaults },
      note: "Bổ sung yêu cầu phân tích sai số thí nghiệm",
      createdAt: "2026-12-06T09:30:00.000Z",
    },
    {
      id: "v-res-1-1",
      promptId: "prompt-res-1",
      version: 1,
      body: "Tạo {so_muc} {loai} cho bài {bai_hoc} ({mon} khối {khoi}), mức độ {muc_do}.\nTập trung vào bài tập tính U, I, R.",
      defaults: { targetKind: "STUDY_QUIZ", itemCount: 5, difficulty: "STANDARD" },
      note: "Phiên bản khởi tạo",
      createdAt: "2026-12-04T08:00:00.000Z",
    },
  ],
  "prompt-res-2": [
    {
      id: "v-res-2-2",
      promptId: "prompt-res-2",
      version: 2,
      body: initialPrompts[1].body,
      defaults: { ...initialPrompts[1].defaults },
      note: "Thêm ví dụ minh họa trên mỗi thẻ",
      createdAt: "2026-12-05T14:20:00.000Z",
    },
    {
      id: "v-res-2-1",
      promptId: "prompt-res-2",
      version: 1,
      body: "Soạn {so_muc} {loai} cho bài {bai_hoc} ({mon} khối {khoi}).",
      defaults: { targetKind: "DECK", itemCount: 8, difficulty: "FOUNDATION" },
      note: "Phiên bản đầu tiên",
      createdAt: "2026-12-01T09:00:00.000Z",
    },
  ],
  "prompt-asm-1": [
    {
      id: "v-asm-1-2",
      promptId: "prompt-asm-1",
      version: 2,
      body: initialPrompts[2].body,
      defaults: { ...initialPrompts[2].defaults },
      note: "Thêm thang điểm chi tiết phần tự luận",
      createdAt: "2026-12-04T16:10:00.000Z",
    },
    {
      id: "v-asm-1-1",
      promptId: "prompt-asm-1",
      version: 1,
      body: "Soạn đề kiểm tra 15 phút cho bài {bai_hoc} ({mon} khối {khoi}).",
      defaults: { assessmentType: "REGULAR_15M", sections: { mcqCount: 5, writtenCount: 1, lab: null } },
      note: "Bản nháp ban đầu",
      createdAt: "2026-12-01T15:00:00.000Z",
    },
  ],
  "prompt-asm-2": [
    {
      id: "v-asm-2-2",
      promptId: "prompt-asm-2",
      version: 2,
      body: initialPrompts[3].body,
      defaults: { ...initialPrompts[3].defaults },
      note: "Tăng độ phân hóa câu vận dụng thực tế",
      createdAt: "2026-12-03T11:00:00.000Z",
    },
    {
      id: "v-asm-2-1",
      promptId: "prompt-asm-2",
      version: 1,
      body: "Lập đề kiểm tra 45 phút cho bài {bai_hoc} ({mon} khối {khoi}).",
      defaults: { assessmentType: "MIDTERM_45M", sections: { mcqCount: 10, writtenCount: 2, lab: null } },
      note: "Khởi tạo đề 45 phút",
      createdAt: "2026-11-29T10:00:00.000Z",
    },
  ],
  "prompt-lab-1": [
    {
      id: "v-lab-1-2",
      promptId: "prompt-lab-1",
      version: 2,
      body: initialPrompts[4].body,
      defaults: { ...initialPrompts[4].defaults },
      note: "Rõ hơn bước chỉnh biến trở",
      createdAt: "2026-12-02T10:15:00.000Z",
    },
    {
      id: "v-lab-1-1",
      promptId: "prompt-lab-1",
      version: 1,
      body: "Đề xuất thử thách thí nghiệm cho bài {bai_hoc} ({mon} khối {khoi}).",
      defaults: { proposalCount: 2 },
      note: "Bản nháp đầu tiên",
      createdAt: "2026-11-30T09:00:00.000Z",
    },
  ],
  "prompt-lab-2": [
    {
      id: "v-lab-2-2",
      promptId: "prompt-lab-2",
      version: 2,
      body: initialPrompts[5].body,
      defaults: { ...initialPrompts[5].defaults },
      note: "Đo tại 3 điểm trên mạch nối tiếp",
      createdAt: "2026-11-28T08:45:00.000Z",
    },
    {
      id: "v-lab-2-1",
      promptId: "prompt-lab-2",
      version: 1,
      body: "Thiết kế nhiệm vụ thực hành bài {bai_hoc}.",
      defaults: { proposalCount: 1 },
      note: "Phiên bản gốc",
      createdAt: "2026-11-25T08:00:00.000Z",
    },
  ],
};

const nowMs = Date.now();

const initialThreads: PromptThread[] = [
  {
    id: "thread-1",
    promptId: "prompt-res-1",
    title: "Tinh chỉnh câu hỏi bài Định luật Ohm",
    createdAt: new Date(nowMs - 18 * 60_000).toISOString(),
    updatedAt: new Date(nowMs - 12_000).toISOString(),
    messages: [
      {
        id: "msg-1",
        threadId: "thread-1",
        role: "TEACHER",
        content: "Nhờ gợi ý giúp mình cách sửa prompt để học sinh lớp 8A không chỉ thay số máy móc mà hiểu ý nghĩa đồ thị I–U.",
        status: "DONE",
        createdAt: new Date(nowMs - 15 * 60_000).toISOString(),
      },
      {
        id: "msg-2",
        threadId: "thread-1",
        role: "ASSISTANT",
        content:
          "Thầy cô có thể bổ sung yêu cầu phân tích đồ thị và lỗi thường gặp khi đọc ampe kế:\n- Giữ lại nhóm câu tính toán cơ bản U, I, R\n- Thêm **1–2 câu đọc đồ thị I–U** so sánh độ lớn điện trở\n- Yêu cầu giải thích vì sao **không lấy số đo khi dây dẫn quá nóng**",
        status: "DONE",
        suggestedPrompt:
          "Tạo {so_muc} {loai} cho bài {bai_hoc} ({mon} khối {khoi}), mức độ {muc_do}.\nChia tỉ lệ hợp lý:\n- 50% bài tập tính U, I, R gắn tình huống mạch thực tế.\n- 30% câu đọc và so sánh đồ thị I–U của hai điện trở.\n- 20% câu nhận diện sai số khi đọc ampe kế hoặc vôn kế; tránh hỏi định nghĩa suông.",
        createdAt: new Date(nowMs - 14 * 60_000).toISOString(),
      },
      {
        id: "msg-3",
        threadId: "thread-1",
        role: "TEACHER",
        content: "Hãy thêm gợi ý phân biệt mạch hở và ngắn mạch trong câu hỏi tình huống nhé.",
        status: "DONE",
        createdAt: new Date(nowMs - 20_000).toISOString(),
      },
      {
        id: "msg-4",
        threadId: "thread-1",
        role: "ASSISTANT",
        content: "",
        status: "PENDING",
        createdAt: new Date(nowMs - 12_000).toISOString(),
      },
    ],
  },
  {
    id: "thread-2",
    promptId: "prompt-asm-1",
    title: "Cân đối độ khó đề 15 phút",
    createdAt: new Date(nowMs - 30 * 60_000).toISOString(),
    updatedAt: new Date(nowMs - 25 * 60_000).toISOString(),
    messages: [
      {
        id: "msg-5",
        threadId: "thread-2",
        role: "TEACHER",
        content: "Kiểm tra giúp mình xem 6 câu trắc nghiệm + 2 câu tự luận có vừa sức trong 15 phút không?",
        status: "DONE",
        createdAt: new Date(nowMs - 26 * 60_000).toISOString(),
      },
      {
        id: "msg-6",
        threadId: "thread-2",
        role: "ASSISTANT",
        content: "",
        status: "FAILED",
        errorMessage: "Kết nối AI tạm thời gián đoạn. Thầy cô bấm “Hỏi lại” để gửi lại câu hỏi này.",
        createdAt: new Date(nowMs - 25 * 60_000).toISOString(),
      },
    ],
  },
];

// In-memory store for step 1 mock workspace
const store = {
  prompts: initialPrompts.map((p) => ({ ...p, defaults: { ...p.defaults } })),
  versions: Object.fromEntries(
    Object.entries(initialVersions).map(([k, list]) => [k, list.map((v) => ({ ...v, defaults: { ...v.defaults } }))]),
  ) as Record<string, PromptVersionRecord[]>,
  threads: initialThreads.map((t) => ({
    ...t,
    messages: t.messages.map((m) => ({ ...m })),
  })),
  runsByTab: new Map<string, RunResult>(),
};

const delay = (ms = 400) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function findPromptOrTemplate(id: string | null | undefined): PromptRecord | undefined {
  if (!id) return undefined;
  return store.prompts.find((p) => p.id === id) ?? MOCK_SYSTEM_TEMPLATES.find((s) => s.id === id);
}

const KEYS = {
  prompts: (filter?: PromptsFilter) => ["aiw", "prompts", filter ?? {}] as const,
  prompt: (id: string | null | undefined) => ["aiw", "prompt", id ?? null] as const,
  versions: (id: string | null | undefined) => ["aiw", "versions", id ?? null] as const,
  threads: (promptId: string | null | undefined) => ["aiw", "threads", promptId ?? null] as const,
  thread: (threadId: string | null | undefined) => ["aiw", "thread", threadId ?? null] as const,
};

export function usePrompts(filter?: PromptsFilter) {
  return useQuery({
    queryKey: KEYS.prompts(filter),
    queryFn: async () => {
      await delay();
      const q = (filter?.search ?? "").trim().toLowerCase();
      return store.prompts
        .filter((p) => {
          if (filter?.archived !== undefined && p.archived !== filter.archived) return false;
          if (filter?.purpose && p.purpose !== filter.purpose) return false;
          if (q && !p.title.toLowerCase().includes(q) && !p.body.toLowerCase().includes(q)) return false;
          return true;
        })
        .map((p) => ({ ...p, defaults: { ...p.defaults } }));
    },
  });
}

export function usePrompt(id: string | null | undefined) {
  return useQuery({
    queryKey: KEYS.prompt(id),
    enabled: Boolean(id),
    queryFn: async () => {
      await delay();
      const found = findPromptOrTemplate(id);
      if (!found) throw new Error(getLocale() === "en" ? "Prompt not found" : "Không tìm thấy prompt");
      return { ...found, defaults: { ...found.defaults } };
    },
  });
}

export function useSavePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      title?: string;
      body?: string;
      defaults?: PromptDefaults;
      expectedVersion: number;
      overwrite?: boolean;
      note?: string;
    }) => {
      await delay();
      const idx = store.prompts.findIndex((p) => p.id === input.id);
      if (idx < 0) throw new Error(getLocale() === "en" ? "Prompt not found" : "Không tìm thấy prompt");
      const current = store.prompts[idx];
      if (!input.overwrite && input.expectedVersion !== current.version) {
        throw new Error(getLocale() === "en" ? "Prompt was modified elsewhere" : "Prompt đã được sửa ở nơi khác");
      }
      const nextVersion = current.version + 1;
      const now = new Date().toISOString();
      const updated: PromptRecord = {
        ...current,
        title: input.title !== undefined ? input.title.trim() || current.title : current.title,
        body: input.body !== undefined ? input.body : current.body,
        defaults: input.defaults !== undefined ? { ...input.defaults } : current.defaults,
        version: nextVersion,
        updatedAt: now,
      };
      store.prompts[idx] = updated;
      const versionRecord: PromptVersionRecord = {
        id: `v-${input.id}-${nextVersion}-${Date.now()}`,
        promptId: input.id,
        version: nextVersion,
        body: updated.body,
        defaults: { ...updated.defaults },
        note: input.note ?? (getLocale() === "en" ? `Saved version ${nextVersion}` : `Lưu phiên bản ${nextVersion}`),
        createdAt: now,
      };
      store.versions[input.id] = [versionRecord, ...(store.versions[input.id] ?? [])];
      return { ...updated, defaults: { ...updated.defaults } };
    },
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
      qc.invalidateQueries({ queryKey: KEYS.prompt(updated.id) });
      qc.invalidateQueries({ queryKey: KEYS.versions(updated.id) });
    },
  });
}

export function useCreatePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      title: string;
      purpose: PromptPurpose;
      body?: string;
      defaults?: PromptDefaults;
    }) => {
      await delay();
      const now = new Date().toISOString();
      const id = `prompt-${Date.now()}`;
      const defaultSettings: PromptDefaults =
        input.defaults ??
        (input.purpose === "GENERATE_RESOURCE"
          ? { targetKind: "STUDY_QUIZ", itemCount: 5, difficulty: "STANDARD" }
          : input.purpose === "GENERATE_ASSESSMENT"
            ? { assessmentType: "REGULAR_15M", sections: { mcqCount: 6, writtenCount: 2, lab: null } }
            : { proposalCount: 2 });
      const body =
        input.body ??
        (input.purpose === "GENERATE_RESOURCE"
          ? "Soạn {so_muc} {loai} cho bài {bai_hoc} ({mon} khối {khoi}) ở mức độ {muc_do}."
          : input.purpose === "GENERATE_ASSESSMENT"
            ? "Soạn đề kiểm tra cho bài {bai_hoc} (môn {mon} khối {khoi})."
            : "Đề xuất thử thách thí nghiệm cho bài {bai_hoc} ({mon} khối {khoi}).");
      const created: PromptRecord = {
        id,
        title: input.title.trim() || (getLocale() === "en" ? "Untitled prompt" : "Prompt chưa đặt tên"),
        purpose: input.purpose,
        body,
        defaults: defaultSettings,
        version: 1,
        pinned: false,
        archived: false,
        updatedAt: now,
      };
      store.prompts.unshift(created);
      store.versions[id] = [
        {
          id: `v-${id}-1`,
          promptId: id,
          version: 1,
          body: created.body,
          defaults: { ...created.defaults },
          note: getLocale() === "en" ? "Initial version" : "Phiên bản khởi tạo",
          createdAt: now,
        },
      ];
      return { ...created, defaults: { ...created.defaults } };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
    },
  });
}

export function usePromptVersions(id: string | null | undefined) {
  return useQuery({
    queryKey: KEYS.versions(id),
    enabled: Boolean(id),
    queryFn: async () => {
      await delay();
      if (!id) return [];
      const sys = MOCK_SYSTEM_TEMPLATES.find((s) => s.id === id);
      if (sys) {
        return [
          {
            id: `v-${sys.id}-1`,
            promptId: sys.id,
            version: 1,
            body: sys.body,
            defaults: { ...sys.defaults },
            note: getLocale() === "en" ? "System template" : "Mẫu hệ thống",
            createdAt: sys.updatedAt,
          },
        ] as PromptVersionRecord[];
      }
      return (store.versions[id] ?? []).map((v) => ({ ...v, defaults: { ...v.defaults } }));
    },
  });
}

export function useRestoreVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { promptId: string; versionId: string }) => {
      await delay();
      const idx = store.prompts.findIndex((p) => p.id === input.promptId);
      if (idx < 0) throw new Error(getLocale() === "en" ? "Prompt not found" : "Không tìm thấy prompt");
      const target = (store.versions[input.promptId] ?? []).find((v) => v.id === input.versionId);
      if (!target) throw new Error(getLocale() === "en" ? "Version not found" : "Không tìm thấy phiên bản");
      const current = store.prompts[idx];
      const nextVersion = current.version + 1;
      const now = new Date().toISOString();
      const updated: PromptRecord = {
        ...current,
        body: target.body,
        defaults: { ...target.defaults },
        version: nextVersion,
        updatedAt: now,
      };
      store.prompts[idx] = updated;
      store.versions[input.promptId] = [
        {
          id: `v-${input.promptId}-${nextVersion}-${Date.now()}`,
          promptId: input.promptId,
          version: nextVersion,
          body: target.body,
          defaults: { ...target.defaults },
          note: getLocale() === "en" ? `Restored from v${target.version}` : `Khôi phục từ phiên bản ${target.version}`,
          createdAt: now,
        },
        ...(store.versions[input.promptId] ?? []),
      ];
      return { ...updated, defaults: { ...updated.defaults } };
    },
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
      qc.invalidateQueries({ queryKey: KEYS.prompt(updated.id) });
      qc.invalidateQueries({ queryKey: KEYS.versions(updated.id) });
    },
  });
}

export function useArchivePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; archived: boolean }) => {
      await delay();
      const idx = store.prompts.findIndex((p) => p.id === input.id);
      if (idx < 0) throw new Error(getLocale() === "en" ? "Prompt not found" : "Không tìm thấy prompt");
      store.prompts[idx] = {
        ...store.prompts[idx],
        archived: input.archived,
        updatedAt: new Date().toISOString(),
      };
      return { ...store.prompts[idx] };
    },
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
      qc.invalidateQueries({ queryKey: KEYS.prompt(updated.id) });
    },
  });
}

export function useTogglePinPrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; pinned: boolean }) => {
      await delay();
      const idx = store.prompts.findIndex((p) => p.id === input.id);
      if (idx < 0) throw new Error(getLocale() === "en" ? "Prompt not found" : "Không tìm thấy prompt");
      store.prompts[idx] = { ...store.prompts[idx], pinned: input.pinned };
      return { ...store.prompts[idx] };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
    },
  });
}

export function useDuplicatePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string }) => {
      await delay();
      const source = findPromptOrTemplate(input.id);
      if (!source) throw new Error(getLocale() === "en" ? "Prompt not found" : "Không tìm thấy prompt");
      const now = new Date().toISOString();
      const newId = `prompt-${Date.now()}`;
      const copyTitle =
        getLocale() === "en" ? `${source.title} (copy)` : `${source.title} (bản sao)`;
      const created: PromptRecord = {
        id: newId,
        title: copyTitle,
        purpose: source.purpose,
        body: source.body,
        defaults: { ...source.defaults },
        version: 1,
        pinned: false,
        archived: false,
        updatedAt: now,
      };
      store.prompts.unshift(created);
      store.versions[newId] = [
        {
          id: `v-${newId}-1`,
          promptId: newId,
          version: 1,
          body: created.body,
          defaults: { ...created.defaults },
          note: getLocale() === "en" ? "Duplicated" : "Nhân bản",
          createdAt: now,
        },
      ];
      return { ...created, defaults: { ...created.defaults } };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
    },
  });
}

export function useDeletePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string }) => {
      await delay();
      store.prompts = store.prompts.filter((p) => p.id !== input.id);
      delete store.versions[input.id];
      return { id: input.id };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["aiw", "prompts"] });
    },
  });
}

export function useThreads(promptId: string | null | undefined) {
  return useQuery({
    queryKey: KEYS.threads(promptId),
    enabled: Boolean(promptId),
    queryFn: async () => {
      await delay();
      const matching = store.threads.filter((t) => t.promptId === promptId);
      return (matching.length > 0 ? matching : store.threads).map((t) => ({
        ...t,
        messages: t.messages.map((m) => ({ ...m })),
      }));
    },
  });
}

export function useThread(threadId: string | null | undefined) {
  return useQuery({
    queryKey: KEYS.thread(threadId),
    enabled: Boolean(threadId),
    queryFn: async () => {
      await delay();
      const found = store.threads.find((t) => t.id === threadId);
      if (!found) return null;
      return {
        ...found,
        messages: found.messages.map((m) => ({ ...m })),
      };
    },
  });
}

export function useCreateThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { promptId: string; title?: string }) => {
      await delay();
      const now = new Date().toISOString();
      const created: PromptThread = {
        id: `thread-${Date.now()}`,
        promptId: input.promptId,
        title: input.title ?? (getLocale() === "en" ? "New conversation" : "Cuộc trò chuyện mới"),
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      store.threads.unshift(created);
      return { ...created, messages: [] };
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: KEYS.threads(created.promptId) });
    },
  });
}

export function useAskQuestion(threadId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      content: string;
      attachPrompt?: boolean;
      promptDraft?: string;
      retryMessageId?: string;
    }) => {
      await delay();
      if (!threadId) throw new Error(getLocale() === "en" ? "No thread selected" : "Chưa chọn cuộc trò chuyện");
      const thread = store.threads.find((t) => t.id === threadId);
      if (!thread) throw new Error(getLocale() === "en" ? "Thread not found" : "Không tìm thấy cuộc trò chuyện");

      const now = new Date().toISOString();
      if (input.retryMessageId) {
        thread.messages = thread.messages.filter((m) => m.id !== input.retryMessageId);
      } else {
        thread.messages.push({
          id: `msg-${Date.now()}-q`,
          threadId,
          role: "TEACHER",
          content: input.content.trim(),
          status: "DONE",
          attachedPrompt: input.attachPrompt ? input.promptDraft : undefined,
          createdAt: now,
        });
      }

      const baseDraft = (input.promptDraft ?? "").trim();
      const suggestedPrompt = baseDraft
        ? `${baseDraft}\n- Bổ sung 1 câu hỏi liên hệ thực tế an toàn điện và giải thích đáp án ngắn gọn.`
        : "Soạn {so_muc} {loai} cho bài {bai_hoc} ({mon} khối {khoi}) ở mức độ {muc_do}, có câu hỏi vận dụng thực tế.";

      const answer: ThreadMessage = {
        id: `msg-${Date.now()}-a`,
        threadId,
        role: "ASSISTANT",
        content:
          getLocale() === "en"
            ? "Here is a suggested refinement based on your question:\n- Keep the lesson variables intact\n- Add a **practical application** criterion\n- Limit explanation length to 2 concise sentences"
            : "Mình gợi ý điều chỉnh theo yêu cầu của thầy cô:\n- Giữ nguyên các **thông tin tự điền** hiện có\n- Thêm yêu cầu gắn tình huống thực tế và tránh câu hỏi học thuộc lòng\n- Thầy cô có thể xem khác biệt hoặc chèn trực tiếp bản đề xuất bên dưới",
        status: "DONE",
        suggestedPrompt,
        createdAt: new Date().toISOString(),
      };
      thread.messages.push(answer);
      thread.updatedAt = answer.createdAt;
      return { ...answer };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEYS.thread(threadId) });
      qc.invalidateQueries({ queryKey: ["aiw", "threads"] });
    },
  });
}

export function useCancelQuestion(threadId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { messageId: string }) => {
      await delay(200);
      const thread = store.threads.find((t) => t.id === threadId);
      if (!thread) return null;
      thread.messages = thread.messages.map((m) =>
        m.id === input.messageId
          ? {
              ...m,
              status: "FAILED",
              errorMessage: getLocale() === "en" ? "Cancelled by teacher." : "Thầy cô đã hủy yêu cầu này.",
            }
          : m,
      );
      return input.messageId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEYS.thread(threadId) });
    },
  });
}

export function useRunPrompt() {
  return useMutation({
    mutationFn: async (input: {
      tabId: string;
      promptId: string;
      purpose: PromptPurpose;
      resolvedBody: string;
      lessonTitle: string;
      defaults: PromptDefaults;
    }) => {
      await delay();
      const jobId = `job-${Date.now()}`;
      const count =
        input.purpose === "GENERATE_RESOURCE"
          ? input.defaults.itemCount ?? 5
          : input.purpose === "GENERATE_ASSESSMENT"
            ? (input.defaults.sections?.mcqCount ?? 6) + (input.defaults.sections?.writtenCount ?? 2)
            : input.defaults.proposalCount ?? 2;
      const lesson = input.lessonTitle || "Định luật Ohm";
      const result: RunResult = {
        jobId,
        promptId: input.promptId,
        tabId: input.tabId,
        status: "SUCCEEDED",
        ranAt: new Date().toISOString(),
        lessonTitle: lesson,
        purpose: input.purpose,
        items: [
          {
            id: `${jobId}-1`,
            title: `Mục 1 · ${lesson} (Nhận biết)`,
            detail: `Dựa trên chỉ dẫn (${count} mục): xác định mối quan hệ tỉ lệ thuận giữa cường độ dòng điện I và hiệu điện thế U.`,
            badge: "Đạt kiểm tra",
          },
          {
            id: `${jobId}-2`,
            title: `Mục 2 · ${lesson} (Thông hiểu)`,
            detail: "Tính toán giá trị điện trở và giải thích ảnh hưởng của dây dẫn trong mạch thí nghiệm.",
            badge: "Đạt kiểm tra",
          },
          {
            id: `${jobId}-3`,
            title: `Mục 3 · ${lesson} (Vận dụng)`,
            detail: "Phân tích tình huống đo sai số khi đọc vôn kế, ampe kế và rút ra kết luận thực nghiệm.",
            badge: "Đạt kiểm tra",
          },
        ],
      };
      store.runsByTab.set(input.tabId, result);
      try {
        sessionStorage.setItem(`aiw:tab-job:${input.tabId}`, JSON.stringify(result));
      } catch {
        // Storage is optional
      }
      return result;
    },
  });
}

export function readStoredTabRun(tabId: string | null): RunResult | null {
  if (!tabId) return null;
  const mem = store.runsByTab.get(tabId);
  if (mem) return mem;
  try {
    const raw = sessionStorage.getItem(`aiw:tab-job:${tabId}`);
    return raw ? (JSON.parse(raw) as RunResult) : null;
  } catch {
    return null;
  }
}
