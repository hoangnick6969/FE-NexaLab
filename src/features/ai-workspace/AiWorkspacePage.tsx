import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  Command,
  FolderOpen,
  History,
  MessageSquare,
  Play,
  Plus,
  Save,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Modal } from "../../components/ui";
import { isApiError } from "../../lib/api";
import { defineText, getLocale } from "../../i18n";
import { quotaResetText } from "../ai-usage/quota-reset";
import { CreditShortNotice } from "../classes/TeacherAiPanel";
import { PromptChat } from "./PromptChat";
import { MAX_EDITOR_TABS, PromptEditor, buildResolveCtx, isTabDirty, type LintFinding } from "./PromptEditor";
import { PromptLibrary } from "./PromptLibrary";
import { ResultPanel, type ResultPanelTab } from "./ResultPanel";
import { resolvePrompt } from "./prompt-variables";
import type { RunCreditEstimate as CreditEstimate } from "./workspace-api";
import { buildRunBody, isSystemPromptId, runProblems, type RunBody, type RunProblem } from "./workspace-body";
import {
  describePromptError,
  estimateRun,
  isVersionConflict,
  readStoredTabRun,
  useArchivePrompt,
  useClassLessons,
  useCopyTemplate,
  useCreatePrompt,
  useDeletePrompt,
  useDuplicatePrompt,
  usePromptLoader,
  usePromptTemplates,
  usePrompts,
  useRestoreVersion,
  useRunPrompt,
  useSavePrompt,
  useTeacherClasses,
  useTogglePinPrompt,
  type EditorTab,
  type PromptDefaults,
  type PromptErrorInfo,
  type PromptPurpose,
  type PromptRecord,
  type TabRun,
} from "./workspace-hooks";
import "./ai-workspace.css";

const LS_LAYOUT_KEY = "nexalab:aiw:layout:v1";

interface SavedLayout {
  leftWidth: number;
  rightWidth: number;
  bottomHeight: number;
}

function loadLayout(): SavedLayout {
  const defaults: SavedLayout = { leftWidth: 256, rightWidth: 340, bottomHeight: 240 };
  try {
    const raw = localStorage.getItem(LS_LAYOUT_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedLayout>;
    return {
      leftWidth: typeof parsed.leftWidth === "number" ? Math.max(220, Math.min(280, parsed.leftWidth)) : defaults.leftWidth,
      rightWidth: typeof parsed.rightWidth === "number" ? Math.max(300, Math.min(380, parsed.rightWidth)) : defaults.rightWidth,
      bottomHeight: typeof parsed.bottomHeight === "number" ? Math.max(120, Math.min(360, parsed.bottomHeight)) : defaults.bottomHeight,
    };
  } catch {
    return defaults;
  }
}

function saveLayout(layout: SavedLayout) {
  try {
    localStorage.setItem(LS_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Storage is optional
  }
}

const text = defineText({
  vi: {
    pageTitle: "Không gian prompt AI",
    classLabel: "Lớp",
    lessonLabel: "Bài học",
    gradeShort: (g: number) => `Khối ${g}`,
    loadingOption: "Đang tải…",
    noClasses: "Chưa có lớp đang hoạt động",
    noLessons: "Lớp chưa có bài học",
    openLibrary: "Thư viện prompt",
    openChat: "Hỏi đáp",
    commandBtn: "Lệnh (Ctrl+K)",
    mobileTabPrompt: "Prompt",
    mobileTabChat: "Hỏi đáp",
    mobileTabResult: "Kết quả",
    closeDrawer: "Đóng",
    resizeLeftSplitter: "Thay đổi chiều rộng Thư viện prompt (mũi tên trái/phải)",
    resizeRightSplitter: "Thay đổi chiều rộng khung Hỏi đáp (mũi tên trái/phải)",
    paletteTitle: "Bảng lệnh nhanh",
    palettePlaceholder: "Tìm lệnh…",
    palettePromptPlaceholder: "Tìm prompt để mở…",
    paletteLessonPlaceholder: "Chọn bài học…",
    paletteEmpty: "Không tìm thấy lệnh phù hợp.",
    paletteBack: "Quay lại danh sách lệnh",
    commands: {
      openPrompt: "Mở prompt…",
      createPrompt: "Tạo prompt mới",
      save: "Lưu",
      run: "Chạy",
      changeLesson: "Đổi bài học",
      openChat: "Mở Hỏi đáp",
      openResult: "Mở Kết quả",
      viewHistory: "Xem lịch sử phiên bản",
    },
    runProblems: {
      NO_CLASS: "Chọn lớp trước khi chạy.",
      NO_LESSON: "Chọn bài học trước khi chạy.",
      EMPTY_PROMPT: "Prompt chưa có nội dung sau khi điền thông tin.",
      INSTRUCTION_TOO_LONG: "Nội dung sau khi điền dài quá 1000 ký tự.",
      MATRIX_NOT_100: "Tỷ lệ ba mức nhận thức phải cộng đúng 100%.",
      SECTIONS_TOO_FEW: "Đề cần ít nhất hai phần: trắc nghiệm và tự luận.",
      TOO_MANY_SLOTS: "Đề tối đa 24 câu.",
    } as Record<RunProblem, string>,
    confirmRunTitle: "Xác nhận trước khi chạy",
    confirmRunLead: "Có lưu ý khi kiểm tra nội dung. Thầy cô vẫn muốn tiếp tục chạy với bài học đã chọn?",
    confirmRunCreditsLead: "Lần chạy này dùng tín dụng AI. Phần chưa dùng được hoàn lại; yêu cầu thất bại hoặc bị hủy được hoàn lại toàn bộ.",
    confirmRunCredits: (credits: number, available: number) => `Ước tính: ${credits} tín dụng · Số dư hiện tại: ${available} tín dụng`,
    confirmRunChanged: (credits: number) => `Mức tín dụng ước tính đã đổi thành ${credits}. Thầy cô kiểm tra rồi bấm lại để xác nhận.`,
    confirmRunBtn: "Tiếp tục chạy",
    cancel: "Hủy",
  },
  en: {
    pageTitle: "AI Prompt Workspace",
    classLabel: "Class",
    lessonLabel: "Lesson",
    gradeShort: (g: number) => `Grade ${g}`,
    loadingOption: "Loading…",
    noClasses: "No active classes yet",
    noLessons: "This class has no lessons",
    openLibrary: "Prompt library",
    openChat: "Q&A",
    commandBtn: "Commands (Ctrl+K)",
    mobileTabPrompt: "Prompt",
    mobileTabChat: "Q&A",
    mobileTabResult: "Results",
    closeDrawer: "Close",
    resizeLeftSplitter: "Resize Prompt library width (left/right arrow keys)",
    resizeRightSplitter: "Resize Q&A pane width (left/right arrow keys)",
    paletteTitle: "Command palette",
    palettePlaceholder: "Search commands…",
    palettePromptPlaceholder: "Search prompt to open…",
    paletteLessonPlaceholder: "Choose a lesson…",
    paletteEmpty: "No matching command.",
    paletteBack: "Back to commands",
    commands: {
      openPrompt: "Mở prompt…",
      createPrompt: "Tạo prompt mới",
      save: "Lưu",
      run: "Chạy",
      changeLesson: "Đổi bài học",
      openChat: "Mở Hỏi đáp",
      openResult: "Mở Kết quả",
      viewHistory: "Xem lịch sử phiên bản",
    },
    runProblems: {
      NO_CLASS: "Choose a class before running.",
      NO_LESSON: "Choose a lesson before running.",
      EMPTY_PROMPT: "The prompt is empty once the details are filled in.",
      INSTRUCTION_TOO_LONG: "The filled-in text is longer than 1000 characters.",
      MATRIX_NOT_100: "The three cognitive levels must add up to 100%.",
      SECTIONS_TOO_FEW: "The paper needs at least two parts: multiple choice and written.",
      TOO_MANY_SLOTS: "A paper has at most 24 questions.",
    } as Record<RunProblem, string>,
    confirmRunTitle: "Confirm before running",
    confirmRunLead: "There are content check warnings. Continue running with the selected lesson?",
    confirmRunCreditsLead: "This run uses AI credits. The unused part is returned; a failed or cancelled request is refunded in full.",
    confirmRunCredits: (credits: number, available: number) => `Estimate: ${credits} credits · Current balance: ${available} credits`,
    confirmRunChanged: (credits: number) => `The estimated credits changed to ${credits}. Check it and press the button again to confirm.`,
    confirmRunBtn: "Run anyway",
    cancel: "Cancel",
  },
});

function promptToTab(p: PromptRecord): EditorTab {
  return {
    tabId: `tab-${p.id}`,
    promptId: p.id,
    title: p.title,
    savedTitle: p.title,
    purpose: p.purpose,
    body: p.body,
    savedBody: p.body,
    defaults: { ...p.defaults },
    savedDefaults: { ...p.defaults },
    version: p.version,
    isSystem: p.isSystem,
    summary: p.summary,
  };
}

type RunRequest = { tabId: string; promptId: string; classId: string; body: RunBody };
type RunConfirm = RunRequest & { estimate: CreditEstimate; warnings: LintFinding[]; changed: boolean };

export default function AiWorkspacePage() {
  const t = text();
  const locale = getLocale();
  const [searchParams, setSearchParams] = useSearchParams();

  // Context bar: the teacher's active classes and the selected class's lessons (real routes).
  const [classId, setClassId] = useState(() => searchParams.get("class") ?? "");
  const [lessonId, setLessonId] = useState(() => searchParams.get("lesson") ?? "");
  const classesQuery = useTeacherClasses();
  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  useEffect(() => {
    if (!classesQuery.isSuccess) return;
    if (!classes.some((c) => c.id === classId)) setClassId(classes[0]?.id ?? "");
  }, [classesQuery.isSuccess, classes, classId]);
  const lessonsQuery = useClassLessons(classId || null);
  const lessons = useMemo(() => lessonsQuery.data ?? [], [lessonsQuery.data]);
  useEffect(() => {
    if (!lessonsQuery.isSuccess) return;
    if (!lessons.some((l) => l.id === lessonId)) setLessonId(lessons[0]?.id ?? "");
  }, [lessonsQuery.isSuccess, lessons, lessonId]);

  const activeLesson = useMemo(() => lessons.find((l) => l.id === lessonId) ?? null, [lessons, lessonId]);

  const promptsQuery = usePrompts();
  const prompts = useMemo(() => promptsQuery.data ?? [], [promptsQuery.data]);
  const templatesQuery = usePromptTemplates();
  const systemTemplates = useMemo(() => templatesQuery.data ?? [], [templatesQuery.data]);
  const loadPrompt = usePromptLoader();

  const savePromptMutation = useSavePrompt();
  const createPromptMutation = useCreatePrompt();
  const copyTemplate = useCopyTemplate();
  const restoreVersionMutation = useRestoreVersion();
  const archivePromptMutation = useArchivePrompt();
  const togglePinMutation = useTogglePinPrompt();
  const duplicatePromptMutation = useDuplicatePrompt();
  const deletePromptMutation = useDeletePrompt();
  const runPromptMutation = useRunPrompt();

  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const tabsRef = useRef<EditorTab[]>(tabs);
  tabsRef.current = tabs;
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [tabLimitNotice, setTabLimitNotice] = useState(false);
  const [saveConflict, setSaveConflict] = useState(false);
  const [editorNotice, setEditorNotice] = useState<PromptErrorInfo | null>(null);

  const [librarySearch, setLibrarySearch] = useState("");
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(() => searchParams.get("thread"));

  const [historyOpen, setHistoryOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [resultTab, setResultTab] = useState<ResultPanelTab>("result");
  const [runsByTab, setRunsByTab] = useState<Record<string, TabRun | null>>({});
  const [runError, setRunError] = useState<{ tabId: string; error: unknown } | null>(null);
  const [runConfirm, setRunConfirm] = useState<RunConfirm | null>(null);
  const [estimating, setEstimating] = useState(false);

  // Latest lint info from editor for ResultPanel "Kiểm tra" tab
  const [lintSummary, setLintSummary] = useState<{
    findings: LintFinding[];
    resolvedLength: number;
    unknownCount: number;
    emptyCount: number;
  }>({ findings: [], resolvedLength: 0, unknownCount: 0, emptyCount: 0 });

  const handleLintUpdate = useCallback(
    (findings: LintFinding[], resolvedLength: number, unknownCount: number, emptyCount: number) => {
      setLintSummary({ findings, resolvedLength, unknownCount, emptyCount });
    },
    [],
  );

  // Responsive drawers & mobile tabs
  const [libraryDrawerOpen, setLibraryDrawerOpen] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"prompt" | "chat" | "result">("prompt");

  // Layout sizes remembered in localStorage
  const [layout, setLayout] = useState<SavedLayout>(loadLayout);
  const updateLayout = useCallback((patch: Partial<SavedLayout>) => {
    setLayout((prev) => {
      const next = { ...prev, ...patch };
      saveLayout(next);
      return next;
    });
  }, []);

  // Command palette (`Ctrl+K`)
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMode, setPaletteMode] = useState<"commands" | "prompts" | "lessons">("commands");
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteIndex, setPaletteIndex] = useState(0);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const lessonSelectRef = useRef<HTMLSelectElement>(null);
  const createTriggerRef = useRef<(() => void) | null>(null);

  const restoreTabRun = useCallback((tabId: string) => {
    const cached = readStoredTabRun(tabId);
    if (cached) setRunsByTab((prev) => ({ ...prev, [tabId]: cached }));
  }, []);

  /** Opens a prompt in a tab; list items carry only a preview, so the full prompt is loaded first. */
  const openPromptInTab = useCallback(
    async (prompt: PromptRecord) => {
      setSaveConflict(false);
      setEditorNotice(null);
      const tabId = `tab-${prompt.id}`;
      if (tabsRef.current.some((tab) => tab.tabId === tabId)) {
        setActiveTabId(tabId);
        restoreTabRun(tabId);
        return;
      }
      if (tabsRef.current.length >= MAX_EDITOR_TABS) {
        setTabLimitNotice(true);
        window.setTimeout(() => setTabLimitNotice(false), 3500);
        return;
      }
      let full = prompt;
      if (!prompt.isSystem && !prompt.bodyComplete) {
        try {
          full = await loadPrompt(prompt.id);
        } catch (error) {
          setEditorNotice(describePromptError(error));
          return;
        }
      }
      const nextTab = promptToTab(full);
      setTabs((prev) => (prev.some((tab) => tab.tabId === nextTab.tabId) || prev.length >= MAX_EDITOR_TABS ? prev : [...prev, nextTab]));
      setActiveTabId(nextTab.tabId);
      restoreTabRun(nextTab.tabId);
    },
    [loadPrompt, restoreTabRun],
  );

  // Open the requested (?prompt=) or first prompt once the library has loaded. The id is read once at mount: the URL
  // sync below rewrites the params before the library arrives.
  const initializedRef = useRef(false);
  const requestedPromptRef = useRef(searchParams.get("prompt"));
  useEffect(() => {
    if (initializedRef.current || !promptsQuery.isSuccess) return;
    const requestedId = requestedPromptRef.current;
    if (requestedId && isSystemPromptId(requestedId) && !templatesQuery.isFetched) return;
    initializedRef.current = true;
    const target =
      prompts.find((p) => p.id === requestedId) ??
      systemTemplates.find((s) => s.id === requestedId) ??
      prompts.find((p) => !p.archived);
    if (target) void openPromptInTab(target);
  }, [promptsQuery.isSuccess, templatesQuery.isFetched, prompts, systemTemplates, openPromptInTab]);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.tabId === activeTabId) ?? null,
    [tabs, activeTabId],
  );

  // Keep URL query params loosely synced for shareable state (?class=&lesson=&prompt=&thread=)
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    const put = (key: string, value: string | null | undefined) => (value ? next.set(key, value) : next.delete(key));
    put("class", classId);
    put("lesson", lessonId);
    put("prompt", activeTab?.promptId ?? (initializedRef.current ? null : requestedPromptRef.current));
    put("thread", selectedThreadId);
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, lessonId, activeTab?.promptId, selectedThreadId]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const idx = prev.findIndex((tItem) => tItem.tabId === tabId);
        const next = prev.filter((tItem) => tItem.tabId !== tabId);
        if (activeTabId === tabId) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabId(fallback ? fallback.tabId : null);
        }
        return next;
      });
    },
    [activeTabId],
  );

  /** Library "Tạo prompt mới": errors (title taken, limit) reject so the dialog shows them. */
  const handleCreatePrompt = async (input: { title: string; purpose: PromptPurpose }) => {
    const created = await createPromptMutation.mutateAsync(input);
    await openPromptInTab(created);
  };

  const applySavedPrompt = useCallback((tabId: string, updated: PromptRecord) => {
    setTabs((prev) =>
      prev.map((item) =>
        item.tabId === tabId
          ? {
              ...item,
              title: updated.title,
              savedTitle: updated.title,
              body: updated.body,
              savedBody: updated.body,
              defaults: { ...updated.defaults },
              savedDefaults: { ...updated.defaults },
              version: updated.version,
            }
          : item,
      ),
    );
  }, []);

  /** Ctrl+S: PATCH with expectedVersion; 409 PROMPT_VERSION_CONFLICT shows reload / overwrite-as-new-version. */
  const handleSaveTab = useCallback(
    async (tabId: string, opts?: { overwrite?: boolean }): Promise<boolean> => {
      const target = tabsRef.current.find((item) => item.tabId === tabId);
      if (!target || target.isSystem) return false;
      setEditorNotice(null);
      try {
        const updated = await savePromptMutation.mutateAsync({
          id: target.promptId,
          purpose: target.purpose,
          title: target.title,
          body: target.body,
          defaults: target.defaults,
          expectedVersion: target.version,
          overwrite: opts?.overwrite,
        });
        setSaveConflict(false);
        applySavedPrompt(tabId, updated);
        return true;
      } catch (error) {
        if (isVersionConflict(error)) setSaveConflict(true);
        else setEditorNotice(describePromptError(error));
        return false;
      }
    },
    [savePromptMutation, applySavedPrompt],
  );

  /** "Tải lại bản mới": replaces the tab with the latest saved prompt (unsaved edits are dropped). */
  const handleReloadTab = async (tabId: string) => {
    const target = tabsRef.current.find((item) => item.tabId === tabId);
    if (!target) return;
    try {
      const latest = await loadPrompt(target.promptId);
      setSaveConflict(false);
      setEditorNotice(null);
      setTabs((prev) => prev.map((item) => (item.tabId === tabId ? promptToTab(latest) : item)));
    } catch (error) {
      setEditorNotice(describePromptError(error));
    }
  };

  const executeRun = useCallback(
    async (request: RunRequest, confirm?: RunConfirm) => {
      setResultOpen(true);
      setResultTab("result");
      setMobileTab("result");
      // The result region sits under the editor; bring it into view so the teacher sees the run start.
      window.setTimeout(() => {
        try {
          document.querySelector(".aiw-bottom-region")?.scrollIntoView({ behavior: "smooth", block: "end" });
        } catch {
          /* scrolling is a convenience only */
        }
      }, 50);
      setRunError(null);
      try {
        const run = await runPromptMutation.mutateAsync({
          tabId: request.tabId,
          promptId: request.promptId,
          classId: request.classId,
          body: request.body,
          confirmedCredits: confirm?.estimate.enabled ? confirm.estimate.credits : undefined,
        });
        setRunsByTab((prev) => ({ ...prev, [request.tabId]: run }));
        setRunConfirm(null);
      } catch (error) {
        // The server priced the request differently: show its value and let the teacher confirm again.
        if (confirm && isApiError(error, "AI_ESTIMATE_CHANGED")) {
          const credits = (error.details as { credits?: number } | undefined)?.credits;
          if (typeof credits === "number") {
            setRunConfirm({ ...confirm, estimate: { ...confirm.estimate, credits }, changed: true });
            return;
          }
        }
        setRunConfirm(null);
        setRunError({ tabId: request.tabId, error });
      }
    },
    [runPromptMutation],
  );

  /**
   * "Chạy": builds the create body for the prompt's purpose from the strip + resolved text, estimates credits, and asks
   * for confirmation only when credits are on or the content check has warnings.
   */
  const handleRunTab = useCallback(
    async (tabId: string, resolvedText: string) => {
      const target = tabsRef.current.find((item) => item.tabId === tabId);
      if (!target || target.isSystem) return;
      const body = buildRunBody(target.purpose, activeLesson?.id ?? "", target.defaults, resolvedText);
      const problems = runProblems(classId, body);
      setRunError(null);
      if (problems.length > 0) {
        setResultOpen(true);
        setResultTab("result");
        setMobileTab("result");
        setRunError({ tabId, error: new Error(t.runProblems[problems[0]]) });
        return;
      }
      const request: RunRequest = { tabId, promptId: target.promptId, classId, body };
      const warnings = lintSummary.findings.filter((f) => f.level === "warning");
      setEstimating(true);
      let estimate: CreditEstimate;
      try {
        estimate = await estimateRun(classId, body);
      } catch (error) {
        setResultOpen(true);
        setResultTab("result");
        setMobileTab("result");
        setRunError({ tabId, error });
        return;
      } finally {
        setEstimating(false);
      }
      if (estimate.enabled || warnings.length > 0) {
        setRunConfirm({ ...request, estimate, warnings, changed: false });
        return;
      }
      await executeRun(request);
    },
    [activeLesson?.id, classId, lintSummary.findings, executeRun, t.runProblems],
  );

  const isRunning = runPromptMutation.isPending || estimating;
  const runActiveTab = useCallback(() => {
    if (!activeTab || activeTab.isSystem || !activeTab.body.trim() || isRunning) return;
    if (lintSummary.findings.some((f) => f.level === "error")) return;
    const resolved = resolvePrompt(activeTab.body, activeTab.purpose, buildResolveCtx(activeLesson, activeTab.defaults, activeTab.purpose));
    void handleRunTab(activeTab.tabId, resolved.text);
  }, [activeTab, activeLesson, isRunning, lintSummary.findings, handleRunTab]);

  // Global keyboard shortcuts: Ctrl+S, Ctrl+Enter, Ctrl+K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        setPaletteOpen((open) => {
          const next = !open;
          if (next) {
            setPaletteMode("commands");
            setPaletteQuery("");
            setPaletteIndex(0);
          }
          return next;
        });
        return;
      }
      if (key === "s" && activeTab && !activeTab.isSystem) {
        e.preventDefault();
        if (isTabDirty(activeTab) && !savePromptMutation.isPending) {
          void handleSaveTab(activeTab.tabId);
        }
        return;
      }
      if (key === "enter" && activeTab) {
        e.preventDefault();
        runActiveTab();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, savePromptMutation.isPending, handleSaveTab, runActiveTab]);

  // Exactly the 8 commands in the contract
  const paletteCommands = useMemo(
    () => [
      {
        id: "open-prompt",
        label: t.commands.openPrompt,
        icon: Search,
        run: () => {
          setPaletteMode("prompts");
          setPaletteQuery("");
          setPaletteIndex(0);
        },
      },
      {
        id: "create-prompt",
        label: t.commands.createPrompt,
        icon: Plus,
        run: () => {
          setPaletteOpen(false);
          setLibraryDrawerOpen(true);
          window.setTimeout(() => createTriggerRef.current?.(), 30);
        },
      },
      {
        id: "save",
        label: t.commands.save,
        icon: Save,
        run: () => {
          setPaletteOpen(false);
          if (activeTab && !activeTab.isSystem && isTabDirty(activeTab)) {
            void handleSaveTab(activeTab.tabId);
          }
        },
      },
      {
        id: "run",
        label: t.commands.run,
        icon: Play,
        run: () => {
          setPaletteOpen(false);
          runActiveTab();
        },
      },
      {
        id: "change-lesson",
        label: t.commands.changeLesson,
        icon: BookOpen,
        run: () => {
          setPaletteMode("lessons");
          setPaletteQuery("");
          setPaletteIndex(0);
        },
      },
      {
        id: "open-chat",
        label: t.commands.openChat,
        icon: MessageSquare,
        run: () => {
          setPaletteOpen(false);
          setChatDrawerOpen(true);
          setMobileTab("chat");
        },
      },
      {
        id: "open-result",
        label: t.commands.openResult,
        icon: Sparkles,
        run: () => {
          setPaletteOpen(false);
          setResultOpen(true);
          setResultTab("result");
          setMobileTab("result");
        },
      },
      {
        id: "view-history",
        label: t.commands.viewHistory,
        icon: History,
        run: () => {
          setPaletteOpen(false);
          setHistoryOpen(true);
          setMobileTab("prompt");
        },
      },
    ],
    [t.commands, activeTab, handleSaveTab, runActiveTab],
  );

  const filteredCommands = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return paletteCommands;
    return paletteCommands.filter((c) => c.label.toLowerCase().includes(q));
  }, [paletteCommands, paletteQuery]);

  const palettePromptOptions = useMemo(() => {
    const all = [...prompts.filter((p) => !p.archived), ...systemTemplates];
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((p) => p.title.toLowerCase().includes(q));
  }, [prompts, systemTemplates, paletteQuery]);

  const paletteLessonOptions = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter((l) => l.title.toLowerCase().includes(q));
  }, [lessons, paletteQuery]);

  // Horizontal splitters (>= 1400px)
  const leftDragRef = useRef<{ x: number; w: number } | null>(null);
  const rightDragRef = useRef<{ x: number; w: number } | null>(null);

  /** "Nhân bản": an own prompt is duplicated on the server; a system template becomes a new prompt of its purpose. */
  const handleDuplicate = async (id: string) => {
    setEditorNotice(null);
    try {
      const template = systemTemplates.find((s) => s.id === id);
      const copy = template ? await copyTemplate.copy(template) : await duplicatePromptMutation.mutateAsync({ id });
      await openPromptInTab(copy);
    } catch (error) {
      setEditorNotice(describePromptError(error));
    }
  };

  const libraryElement = (
    <PromptLibrary
      prompts={prompts}
      systemTemplates={systemTemplates}
      activePromptId={activeTab?.promptId ?? null}
      search={librarySearch}
      onSearchChange={setLibrarySearch}
      onSelectPrompt={(p) => {
        void openPromptInTab(p);
        setMobileTab("prompt");
      }}
      onCreatePrompt={handleCreatePrompt}
      onRenamePrompt={async (id, title) => {
        const openTab = tabsRef.current.find((tab) => tab.promptId === id);
        const listed = prompts.find((p) => p.id === id);
        const expectedVersion = openTab?.version ?? listed?.version;
        if (!listed || expectedVersion === undefined) return;
        const updated = await savePromptMutation.mutateAsync({ id, purpose: listed.purpose, title, expectedVersion });
        setTabs((prev) =>
          prev.map((tab) =>
            tab.promptId === id
              ? { ...tab, title: updated.title, savedTitle: updated.title, version: updated.version }
              : tab,
          ),
        );
      }}
      onTogglePin={(id, pinned) => {
        const listed = prompts.find((p) => p.id === id);
        if (!listed) return;
        togglePinMutation.mutate(
          { id, pinned, expectedVersion: listed.version },
          { onError: (error) => setEditorNotice(describePromptError(error)) },
        );
      }}
      onDuplicatePrompt={(id) => void handleDuplicate(id)}
      onArchivePrompt={(id, archived) => {
        setEditorNotice(null);
        archivePromptMutation.mutate(
          { id, archived },
          {
            onSuccess: () => {
              if (archived) {
                const openTab = tabsRef.current.find((tab) => tab.promptId === id);
                if (openTab) handleCloseTab(openTab.tabId);
              }
            },
            onError: (error) => setEditorNotice(describePromptError(error)),
          },
        );
      }}
      onDeletePrompt={(id) => {
        setEditorNotice(null);
        deletePromptMutation.mutate(
          { id },
          {
            onSuccess: () => {
              const openTab = tabsRef.current.find((tab) => tab.promptId === id);
              if (openTab) handleCloseTab(openTab.tabId);
            },
            onError: (error) => setEditorNotice(describePromptError(error)),
          },
        );
      }}
      searchInputRef={searchInputRef}
      createTriggerRef={createTriggerRef}
      onCloseDrawer={() => setLibraryDrawerOpen(false)}
    />
  );

  const activeRun = activeTab ? runsByTab[activeTab.tabId] ?? null : null;
  const activeRunErrorRaw = activeTab && runError?.tabId === activeTab.tabId ? runError.error : null;
  // 429 with a reset time reads "Hết lượt hôm nay. Có lượt mới lúc …"; anything else keeps the API message.
  const activeRunError = quotaResetText(activeRunErrorRaw) ?? activeRunErrorRaw;
  const confirmShort = !!runConfirm?.estimate.enabled && runConfirm.estimate.available < runConfirm.estimate.credits;

  return (
    <div className="aiw-page" data-mobile-tab={mobileTab}>
      {/* Top context bar */}
      <header className="aiw-context-bar">
        <div className="aiw-context-left">
          <button
            type="button"
            className="aiw-btn aiw-btn-secondary aiw-drawer-trigger-lib"
            onClick={() => setLibraryDrawerOpen(true)}
            aria-expanded={libraryDrawerOpen}
          >
            <FolderOpen size={16} aria-hidden="true" />
            <span>{t.openLibrary}</span>
          </button>

          <div className="aiw-context-brand">
            <Sparkles size={16} className="aiw-brand-icon" aria-hidden="true" />
            <h1 className="aiw-page-title">{t.pageTitle}</h1>
          </div>

          <div className="aiw-context-selects">
            <label className="aiw-context-field">
              <span>{t.classLabel}</span>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                aria-label={t.classLabel}
                disabled={classes.length === 0}
              >
                {classes.length === 0 && (
                  <option value="">{classesQuery.isPending ? t.loadingOption : t.noClasses}</option>
                )}
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="aiw-context-field">
              <span>{t.lessonLabel}</span>
              <select
                ref={lessonSelectRef}
                value={activeLesson ? lessonId : ""}
                onChange={(e) => setLessonId(e.target.value)}
                aria-label={t.lessonLabel}
                disabled={lessons.length === 0}
              >
                {lessons.length === 0 && (
                  <option value="">{classId && lessonsQuery.isPending ? t.loadingOption : classId ? t.noLessons : t.noClasses}</option>
                )}
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {t.gradeShort(l.grade)} · {l.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="aiw-context-right">
          <button
            type="button"
            className="aiw-btn aiw-btn-secondary aiw-drawer-trigger-chat"
            onClick={() => setChatDrawerOpen(true)}
            aria-expanded={chatDrawerOpen}
          >
            <MessageSquare size={16} aria-hidden="true" />
            <span>{t.openChat}</span>
          </button>
          <button
            type="button"
            className="aiw-btn aiw-btn-secondary"
            onClick={() => {
              setPaletteMode("commands");
              setPaletteQuery("");
              setPaletteIndex(0);
              setPaletteOpen(true);
            }}
          >
            <Command size={15} aria-hidden="true" />
            <span>{t.commandBtn}</span>
          </button>
        </div>
      </header>

      {/* Mobile (<768px) view switcher */}
      <div className="aiw-mobile-tabs" role="tablist" aria-label={t.pageTitle}>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "prompt"}
          className={`aiw-mobile-tab${mobileTab === "prompt" ? " is-active" : ""}`}
          onClick={() => setMobileTab("prompt")}
        >
          {t.mobileTabPrompt}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "chat"}
          className={`aiw-mobile-tab${mobileTab === "chat" ? " is-active" : ""}`}
          onClick={() => setMobileTab("chat")}
        >
          {t.mobileTabChat}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "result"}
          className={`aiw-mobile-tab${mobileTab === "result" ? " is-active" : ""}`}
          onClick={() => setMobileTab("result")}
        >
          {t.mobileTabResult}
        </button>
      </div>

      {/* Main 3-pane workspace + bottom result bar */}
      <div className="aiw-workspace-shell">
        <div
          className="aiw-panes"
          style={
            {
              "--aiw-left-w": `${layout.leftWidth}px`,
              "--aiw-right-w": `${layout.rightWidth}px`,
            } as React.CSSProperties
          }
        >
          {/* Left: Library (desktop >= 1400px inline, else drawer) */}
          <div className="aiw-pane-left">{libraryElement}</div>

          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label={t.resizeLeftSplitter}
            aria-valuemin={220}
            aria-valuemax={280}
            aria-valuenow={layout.leftWidth}
            className="aiw-col-splitter aiw-col-splitter-left"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              leftDragRef.current = { x: e.clientX, w: layout.leftWidth };
            }}
            onPointerMove={(e) => {
              if (!leftDragRef.current) return;
              const delta = e.clientX - leftDragRef.current.x;
              updateLayout({ leftWidth: Math.max(220, Math.min(280, leftDragRef.current.w + delta)) });
            }}
            onPointerUp={(e) => {
              if (!leftDragRef.current) return;
              leftDragRef.current = null;
              try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                updateLayout({ leftWidth: Math.min(280, layout.leftWidth + 16) });
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                updateLayout({ leftWidth: Math.max(220, layout.leftWidth - 16) });
              }
            }}
          />

          {/* Center: Prompt Editor */}
          <div className="aiw-pane-center">
            <PromptEditor
              tabs={tabs}
              activeTab={activeTab}
              lesson={activeLesson}
              historyOpen={historyOpen}
              isSaving={savePromptMutation.isPending}
              isRunning={isRunning}
              saveConflict={saveConflict}
              saveError={editorNotice}
              tabLimitNotice={tabLimitNotice}
              onSelectTab={(id) => {
                setSaveConflict(false);
                setEditorNotice(null);
                setActiveTabId(id);
                restoreTabRun(id);
              }}
              onCloseTab={handleCloseTab}
              onNewPrompt={() => createTriggerRef.current?.()}
              onChangeTitle={(tabId, title) =>
                setTabs((prev) => prev.map((item) => (item.tabId === tabId ? { ...item, title } : item)))
              }
              onChangeBody={(tabId, body) => {
                // A save error describes the old text; editing it makes the notice stale.
                setEditorNotice(null);
                setTabs((prev) => prev.map((item) => (item.tabId === tabId ? { ...item, body } : item)));
              }}
              onChangeDefaults={(tabId, defaults: PromptDefaults) =>
                setTabs((prev) => prev.map((item) => (item.tabId === tabId ? { ...item, defaults } : item)))
              }
              onSaveTab={handleSaveTab}
              onReloadTab={handleReloadTab}
              onRunTab={handleRunTab}
              onDuplicateTemplate={(promptId) => void handleDuplicate(promptId)}
              onToggleHistory={setHistoryOpen}
              onRestoreVersion={async (promptId, version) => {
                const openTab = tabsRef.current.find((item) => item.promptId === promptId);
                const expectedVersion = openTab?.version ?? prompts.find((p) => p.id === promptId)?.version;
                if (expectedVersion === undefined) return;
                setEditorNotice(null);
                try {
                  const updated = await restoreVersionMutation.mutateAsync({ promptId, version, expectedVersion });
                  setSaveConflict(false);
                  if (openTab) applySavedPrompt(openTab.tabId, updated);
                } catch (error) {
                  if (isVersionConflict(error)) setSaveConflict(true);
                  else setEditorNotice(describePromptError(error));
                }
              }}
              isRestoringVersion={restoreVersionMutation.isPending}
              onLintUpdate={handleLintUpdate}
            />
          </div>

          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label={t.resizeRightSplitter}
            aria-valuemin={300}
            aria-valuemax={380}
            aria-valuenow={layout.rightWidth}
            className="aiw-col-splitter aiw-col-splitter-right"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              rightDragRef.current = { x: e.clientX, w: layout.rightWidth };
            }}
            onPointerMove={(e) => {
              if (!rightDragRef.current) return;
              const delta = rightDragRef.current.x - e.clientX;
              updateLayout({ rightWidth: Math.max(300, Math.min(380, rightDragRef.current.w + delta)) });
            }}
            onPointerUp={(e) => {
              if (!rightDragRef.current) return;
              rightDragRef.current = null;
              try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                updateLayout({ rightWidth: Math.min(380, layout.rightWidth + 16) });
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                updateLayout({ rightWidth: Math.max(300, layout.rightWidth - 16) });
              }
            }}
          />

          {/* Right: PromptChat (desktop >= 1024px inline, else drawer/mobile tab) */}
          <div className="aiw-pane-right">
            <PromptChat
              promptId={activeTab?.promptId ?? null}
              classId={classId}
              lessonId={activeLesson?.id ?? ""}
              selectedThreadId={selectedThreadId}
              onSelectThread={setSelectedThreadId}
              currentPromptBody={activeTab?.body ?? ""}
              readOnly={activeTab?.isSystem}
              onApplySuggestedPrompt={(suggested) => {
                if (!activeTab || activeTab.isSystem) return;
                setTabs((prev) =>
                  prev.map((item) => (item.tabId === activeTab.tabId ? { ...item, body: suggested } : item)),
                );
                setMobileTab("prompt");
              }}
            />
          </div>
        </div>

        {/* Bottom collapsible Result Panel (desktop & tablet; full view in mobile Result tab) */}
        <div className="aiw-bottom-region">
          <ResultPanel
            open={resultOpen}
            onToggleOpen={() => setResultOpen((prev) => !prev)}
            height={layout.bottomHeight}
            onHeightChange={(nextHeight) => updateLayout({ bottomHeight: nextHeight })}
            activeTab={resultTab}
            onTabChange={setResultTab}
            run={activeRun}
            isRunning={isRunning}
            runError={activeRunError}
            lessons={lessons}
            lintFindings={lintSummary.findings}
            resolvedLength={lintSummary.resolvedLength}
            unknownCount={lintSummary.unknownCount}
            emptyCount={lintSummary.emptyCount}
            purpose={activeTab?.purpose ?? "GENERATE_RESOURCE"}
            isMobileTabView={mobileTab === "result"}
          />
        </div>
      </div>

      {/* Library drawer (< 1400px) */}
      {libraryDrawerOpen && (
        <div
          className="aiw-drawer-backdrop"
          onClick={() => setLibraryDrawerOpen(false)}
          role="presentation"
        >
          <div
            className="aiw-drawer aiw-drawer-left"
            role="dialog"
            aria-modal="true"
            aria-label={t.openLibrary}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aiw-drawer-top">
              <strong>{t.openLibrary}</strong>
              <button
                type="button"
                className="aiw-icon-btn"
                aria-label={t.closeDrawer}
                onClick={() => setLibraryDrawerOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            {libraryElement}
          </div>
        </div>
      )}

      {/* Chat drawer (768px - 1023px) */}
      {chatDrawerOpen && (
        <div
          className="aiw-drawer-backdrop"
          onClick={() => setChatDrawerOpen(false)}
          role="presentation"
        >
          <div
            className="aiw-drawer aiw-drawer-right"
            role="dialog"
            aria-modal="true"
            aria-label={t.openChat}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aiw-drawer-top">
              <strong>{t.openChat}</strong>
              <button
                type="button"
                className="aiw-icon-btn"
                aria-label={t.closeDrawer}
                onClick={() => setChatDrawerOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <PromptChat
              promptId={activeTab?.promptId ?? null}
              classId={classId}
              lessonId={activeLesson?.id ?? ""}
              selectedThreadId={selectedThreadId}
              onSelectThread={setSelectedThreadId}
              currentPromptBody={activeTab?.body ?? ""}
              readOnly={activeTab?.isSystem}
              onApplySuggestedPrompt={(suggested) => {
                if (!activeTab || activeTab.isSystem) return;
                setTabs((prev) =>
                  prev.map((item) => (item.tabId === activeTab.tabId ? { ...item, body: suggested } : item)),
                );
                setChatDrawerOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Command Palette (Ctrl+K) */}
      {paletteOpen && (
        <Modal title={t.paletteTitle} onClose={() => setPaletteOpen(false)}>
          <div className="aiw-palette">
            {paletteMode !== "commands" && (
              <button
                type="button"
                className="aiw-btn aiw-btn-secondary aiw-btn-sm aiw-palette-back"
                onClick={() => {
                  setPaletteMode("commands");
                  setPaletteQuery("");
                  setPaletteIndex(0);
                }}
              >
                {t.paletteBack}
              </button>
            )}
            <input
              autoFocus
              type="text"
              className="aiw-palette-input"
              value={paletteQuery}
              onChange={(e) => {
                setPaletteQuery(e.target.value);
                setPaletteIndex(0);
              }}
              placeholder={
                paletteMode === "commands"
                  ? t.palettePlaceholder
                  : paletteMode === "prompts"
                    ? t.palettePromptPlaceholder
                    : t.paletteLessonPlaceholder
              }
              onKeyDown={(e) => {
                const count =
                  paletteMode === "commands"
                    ? filteredCommands.length
                    : paletteMode === "prompts"
                      ? palettePromptOptions.length
                      : paletteLessonOptions.length;
                if (count === 0) return;
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setPaletteIndex((i) => (i + 1) % count);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setPaletteIndex((i) => (i - 1 + count) % count);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (paletteMode === "commands") {
                    filteredCommands[paletteIndex]?.run();
                  } else if (paletteMode === "prompts") {
                    const p = palettePromptOptions[paletteIndex];
                    if (p) {
                      void openPromptInTab(p);
                      setPaletteOpen(false);
                    }
                  } else {
                    const l = paletteLessonOptions[paletteIndex];
                    if (l) {
                      setLessonId(l.id);
                      setPaletteOpen(false);
                    }
                  }
                }
              }}
            />

            <div className="aiw-palette-list" role="listbox" aria-label={t.paletteTitle}>
              {paletteMode === "commands" &&
                (filteredCommands.length === 0 ? (
                  <p className="aiw-muted-note">{t.paletteEmpty}</p>
                ) : (
                  filteredCommands.map((cmd, idx) => {
                    const Icon = cmd.icon;
                    return (
                      <button
                        key={cmd.id}
                        type="button"
                        role="option"
                        aria-selected={idx === paletteIndex}
                        className={`aiw-palette-item${idx === paletteIndex ? " is-active" : ""}`}
                        onClick={() => cmd.run()}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{cmd.label}</span>
                      </button>
                    );
                  })
                ))}

              {paletteMode === "prompts" &&
                (palettePromptOptions.length === 0 ? (
                  <p className="aiw-muted-note">{t.paletteEmpty}</p>
                ) : (
                  palettePromptOptions.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      role="option"
                      aria-selected={idx === paletteIndex}
                      className={`aiw-palette-item${idx === paletteIndex ? " is-active" : ""}`}
                      onClick={() => {
                        void openPromptInTab(p);
                        setPaletteOpen(false);
                      }}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      <span>{p.title}</span>
                    </button>
                  ))
                ))}

              {paletteMode === "lessons" &&
                (paletteLessonOptions.length === 0 ? (
                  <p className="aiw-muted-note">{t.paletteEmpty}</p>
                ) : (
                  paletteLessonOptions.map((l, idx) => (
                    <button
                      key={l.id}
                      type="button"
                      role="option"
                      aria-selected={idx === paletteIndex}
                      className={`aiw-palette-item${idx === paletteIndex ? " is-active" : ""}`}
                      onClick={() => {
                        setLessonId(l.id);
                        setPaletteOpen(false);
                      }}
                    >
                      <BookOpen size={15} aria-hidden="true" />
                      <span>
                        {t.gradeShort(l.grade)} · {l.title}
                      </span>
                    </button>
                  ))
                ))}
            </div>
          </div>
        </Modal>
      )}

      {/* Confirm sheet: only when credits are on (estimate + balance) or the content check has warnings */}
      {runConfirm && (
        <Modal title={t.confirmRunTitle} onClose={() => setRunConfirm(null)}>
          <div className="aiw-modal-form">
            {runConfirm.warnings.length > 0 && (
              <>
                <p className="aiw-modal-desc">{t.confirmRunLead}</p>
                <ul className="aiw-lint-list">
                  {runConfirm.warnings.map((w, idx) => (
                    <li key={idx} className="aiw-lint-item is-warning">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>{locale === "en" ? w.messageEn : w.messageVi}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {runConfirm.estimate.enabled && (
              <>
                {runConfirm.warnings.length === 0 && <p className="aiw-modal-desc">{t.confirmRunCreditsLead}</p>}
                <p className="aiw-muted-note" role="status">
                  {t.confirmRunCredits(runConfirm.estimate.credits, runConfirm.estimate.available)}
                </p>
                {confirmShort && (
                  <p className="aiw-notice is-error" role="alert">
                    <Suspense fallback={null}>
                      <CreditShortNotice required={runConfirm.estimate.credits} available={runConfirm.estimate.available} />
                    </Suspense>
                  </p>
                )}
                {runConfirm.changed && (
                  <p className="aiw-notice is-warning" role="alert">
                    {t.confirmRunChanged(runConfirm.estimate.credits)}
                  </p>
                )}
              </>
            )}
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={() => setRunConfirm(null)}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-primary"
                disabled={confirmShort || runPromptMutation.isPending}
                onClick={() => void executeRun(runConfirm, runConfirm)}
              >
                <Play size={15} aria-hidden="true" />
                <span>{t.confirmRunBtn}</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
