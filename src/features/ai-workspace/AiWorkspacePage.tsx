import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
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
import { defineText } from "../../i18n";
import { PromptChat } from "./PromptChat";
import { MAX_EDITOR_TABS, PromptEditor, buildResolveCtx, isTabDirty, type LintFinding } from "./PromptEditor";
import { PromptLibrary } from "./PromptLibrary";
import { ResultPanel, type ResultPanelTab } from "./ResultPanel";
import { resolvePrompt } from "./prompt-variables";
import {
  MOCK_CLASSES,
  MOCK_LESSONS,
  MOCK_SYSTEM_TEMPLATES,
  readStoredTabRun,
  useArchivePrompt,
  useCreatePrompt,
  useDeletePrompt,
  useDuplicatePrompt,
  usePrompts,
  useRestoreVersion,
  useRunPrompt,
  useSavePrompt,
  useTogglePinPrompt,
  type EditorTab,
  type PromptDefaults,
  type PromptPurpose,
  type PromptRecord,
  type RunResult,
} from "./workspace-mocks";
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
  },
  en: {
    pageTitle: "AI Prompt Workspace",
    classLabel: "Class",
    lessonLabel: "Lesson",
    gradeShort: (g: number) => `Grade ${g}`,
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
  };
}

export default function AiWorkspacePage() {
  const t = text();
  const [searchParams, setSearchParams] = useSearchParams();

  const [classId, setClassId] = useState(() => {
    const param = searchParams.get("class");
    return MOCK_CLASSES.some((c) => c.id === param) ? param! : MOCK_CLASSES[0].id;
  });
  const [lessonId, setLessonId] = useState(() => {
    const param = searchParams.get("lesson");
    return MOCK_LESSONS.some((l) => l.id === param) ? param! : MOCK_LESSONS[0].id;
  });

  const activeLesson = useMemo(
    () => MOCK_LESSONS.find((l) => l.id === lessonId) ?? MOCK_LESSONS[0],
    [lessonId],
  );

  const promptsQuery = usePrompts();
  const prompts = promptsQuery.data ?? [];

  const savePromptMutation = useSavePrompt();
  const createPromptMutation = useCreatePrompt();
  const restoreVersionMutation = useRestoreVersion();
  const archivePromptMutation = useArchivePrompt();
  const togglePinMutation = useTogglePinPrompt();
  const duplicatePromptMutation = useDuplicatePrompt();
  const deletePromptMutation = useDeletePrompt();
  const runPromptMutation = useRunPrompt();

  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [tabLimitNotice, setTabLimitNotice] = useState(false);
  const [saveConflict, setSaveConflict] = useState(false);

  const [librarySearch, setLibrarySearch] = useState("");
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(() => searchParams.get("thread"));

  const [historyOpen, setHistoryOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [resultTab, setResultTab] = useState<ResultPanelTab>("result");
  const [runsByTab, setRunsByTab] = useState<Record<string, RunResult | null>>({});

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

  // Open initial prompt once mock prompts load
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current || prompts.length === 0) return;
    initializedRef.current = true;
    const requestedId = searchParams.get("prompt");
    const target =
      prompts.find((p) => p.id === requestedId) ??
      MOCK_SYSTEM_TEMPLATES.find((s) => s.id === requestedId) ??
      prompts.find((p) => !p.archived) ??
      prompts[0];
    if (target) {
      const initialTab = promptToTab(target);
      setTabs([initialTab]);
      setActiveTabId(initialTab.tabId);
      const cached = readStoredTabRun(initialTab.tabId);
      if (cached) setRunsByTab((prev) => ({ ...prev, [initialTab.tabId]: cached }));
    }
  }, [prompts, searchParams]);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.tabId === activeTabId) ?? null,
    [tabs, activeTabId],
  );

  // Keep URL query params loosely synced for shareable state
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    next.set("class", classId);
    next.set("lesson", lessonId);
    if (activeTab) next.set("prompt", activeTab.promptId);
    if (selectedThreadId) next.set("thread", selectedThreadId);
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, lessonId, activeTab?.promptId, selectedThreadId]);

  const openPromptInTab = useCallback(
    (prompt: PromptRecord) => {
      setSaveConflict(false);
      const existing = tabs.find((tab) => tab.promptId === prompt.id);
      if (existing) {
        setActiveTabId(existing.tabId);
        const cached = readStoredTabRun(existing.tabId);
        if (cached) setRunsByTab((prev) => ({ ...prev, [existing.tabId]: cached }));
        return;
      }
      if (tabs.length >= MAX_EDITOR_TABS) {
        setTabLimitNotice(true);
        window.setTimeout(() => setTabLimitNotice(false), 3500);
        return;
      }
      const nextTab = promptToTab(prompt);
      setTabs((prev) => [...prev, nextTab]);
      setActiveTabId(nextTab.tabId);
      const cached = readStoredTabRun(nextTab.tabId);
      if (cached) setRunsByTab((prev) => ({ ...prev, [nextTab.tabId]: cached }));
    },
    [tabs],
  );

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

  const handleCreatePrompt = async (input: { title: string; purpose: PromptPurpose }) => {
    const created = await createPromptMutation.mutateAsync(input);
    openPromptInTab(created);
  };

  const handleSaveTab = useCallback(
    async (tabId: string, opts?: { overwrite?: boolean }) => {
      const target = tabs.find((item) => item.tabId === tabId);
      if (!target || target.isSystem) return;
      try {
        const updated = await savePromptMutation.mutateAsync({
          id: target.promptId,
          title: target.title,
          body: target.body,
          defaults: target.defaults,
          expectedVersion: target.version,
          overwrite: opts?.overwrite,
        });
        setSaveConflict(false);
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
      } catch {
        setSaveConflict(true);
      }
    },
    [tabs, savePromptMutation],
  );

  const handleReloadTab = (tabId: string) => {
    const target = tabs.find((item) => item.tabId === tabId);
    if (!target) return;
    const latest = prompts.find((p) => p.id === target.promptId);
    if (!latest) return;
    setSaveConflict(false);
    setTabs((prev) =>
      prev.map((item) => (item.tabId === tabId ? promptToTab(latest) : item)),
    );
  };

  const handleRunTab = useCallback(
    async (tabId: string, resolvedText: string) => {
      const target = tabs.find((item) => item.tabId === tabId);
      if (!target) return;
      setResultOpen(true);
      setResultTab("result");
      setMobileTab("result");
      const res = await runPromptMutation.mutateAsync({
        tabId,
        promptId: target.promptId,
        purpose: target.purpose,
        resolvedBody: resolvedText,
        lessonTitle: activeLesson.title,
        defaults: target.defaults,
      });
      setRunsByTab((prev) => ({ ...prev, [tabId]: res }));
    },
    [tabs, activeLesson.title, runPromptMutation],
  );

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
      if (key === "enter" && activeTab && !runPromptMutation.isPending) {
        e.preventDefault();
        const resolved = resolvePrompt(
          activeTab.body,
          activeTab.purpose,
          buildResolveCtx(activeLesson, activeTab.defaults),
        );
        const hasErr = lintSummary.findings.some((f) => f.level === "error");
        if (!hasErr && activeTab.body.trim()) {
          void handleRunTab(activeTab.tabId, resolved.text);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab,
    activeLesson,
    lintSummary.findings,
    savePromptMutation.isPending,
    runPromptMutation.isPending,
    handleSaveTab,
    handleRunTab,
  ]);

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
          if (activeTab && activeTab.body.trim()) {
            const hasErr = lintSummary.findings.some((f) => f.level === "error");
            if (!hasErr) {
              const resolved = resolvePrompt(
                activeTab.body,
                activeTab.purpose,
                buildResolveCtx(activeLesson, activeTab.defaults),
              );
              void handleRunTab(activeTab.tabId, resolved.text);
            }
          }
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
    [t.commands, activeTab, activeLesson, lintSummary.findings, handleSaveTab, handleRunTab],
  );

  const filteredCommands = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return paletteCommands;
    return paletteCommands.filter((c) => c.label.toLowerCase().includes(q));
  }, [paletteCommands, paletteQuery]);

  const palettePromptOptions = useMemo(() => {
    const all = [...prompts.filter((p) => !p.archived), ...MOCK_SYSTEM_TEMPLATES];
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((p) => p.title.toLowerCase().includes(q));
  }, [prompts, paletteQuery]);

  const paletteLessonOptions = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return MOCK_LESSONS;
    return MOCK_LESSONS.filter((l) => l.title.toLowerCase().includes(q));
  }, [paletteQuery]);

  // Horizontal splitters (>= 1400px)
  const leftDragRef = useRef<{ x: number; w: number } | null>(null);
  const rightDragRef = useRef<{ x: number; w: number } | null>(null);

  const libraryElement = (
    <PromptLibrary
      prompts={prompts}
      systemTemplates={MOCK_SYSTEM_TEMPLATES}
      activePromptId={activeTab?.promptId ?? null}
      search={librarySearch}
      onSearchChange={setLibrarySearch}
      onSelectPrompt={(p) => {
        openPromptInTab(p);
        setMobileTab("prompt");
      }}
      onCreatePrompt={handleCreatePrompt}
      onRenamePrompt={async (id, title) => {
        const target = prompts.find((p) => p.id === id);
        if (!target) return;
        const updated = await savePromptMutation.mutateAsync({
          id,
          title,
          expectedVersion: target.version,
          overwrite: true,
        });
        setTabs((prev) =>
          prev.map((tab) =>
            tab.promptId === id
              ? { ...tab, title: updated.title, savedTitle: updated.title, version: updated.version }
              : tab,
          ),
        );
      }}
      onTogglePin={(id, pinned) => togglePinMutation.mutate({ id, pinned })}
      onDuplicatePrompt={async (id) => {
        const copy = await duplicatePromptMutation.mutateAsync({ id });
        openPromptInTab(copy);
      }}
      onArchivePrompt={(id, archived) => {
        archivePromptMutation.mutate({ id, archived });
        if (archived) {
          const openTab = tabs.find((tab) => tab.promptId === id);
          if (openTab) handleCloseTab(openTab.tabId);
        }
      }}
      onDeletePrompt={(id) => {
        deletePromptMutation.mutate({ id });
        const openTab = tabs.find((tab) => tab.promptId === id);
        if (openTab) handleCloseTab(openTab.tabId);
      }}
      searchInputRef={searchInputRef}
      createTriggerRef={createTriggerRef}
      onCloseDrawer={() => setLibraryDrawerOpen(false)}
    />
  );

  const activeRunResult = activeTab ? runsByTab[activeTab.tabId] ?? null : null;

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
              >
                {MOCK_CLASSES.map((c) => (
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
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                aria-label={t.lessonLabel}
              >
                {MOCK_LESSONS.map((l) => (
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
              isRunning={runPromptMutation.isPending}
              saveConflict={saveConflict}
              tabLimitNotice={tabLimitNotice}
              onSelectTab={(id) => {
                setSaveConflict(false);
                setActiveTabId(id);
              }}
              onCloseTab={handleCloseTab}
              onNewPrompt={() => createTriggerRef.current?.()}
              onChangeTitle={(tabId, title) =>
                setTabs((prev) => prev.map((item) => (item.tabId === tabId ? { ...item, title } : item)))
              }
              onChangeBody={(tabId, body) =>
                setTabs((prev) => prev.map((item) => (item.tabId === tabId ? { ...item, body } : item)))
              }
              onChangeDefaults={(tabId, defaults: PromptDefaults) =>
                setTabs((prev) => prev.map((item) => (item.tabId === tabId ? { ...item, defaults } : item)))
              }
              onSaveTab={handleSaveTab}
              onReloadTab={handleReloadTab}
              onRunTab={handleRunTab}
              onDuplicateTemplate={async (promptId) => {
                const copy = await duplicatePromptMutation.mutateAsync({ id: promptId });
                openPromptInTab(copy);
              }}
              onToggleHistory={setHistoryOpen}
              onRestoreVersion={async (promptId, versionId) => {
                const updated = await restoreVersionMutation.mutateAsync({ promptId, versionId });
                setTabs((prev) =>
                  prev.map((item) =>
                    item.promptId === promptId
                      ? {
                          ...item,
                          body: updated.body,
                          savedBody: updated.body,
                          defaults: { ...updated.defaults },
                          savedDefaults: { ...updated.defaults },
                          version: updated.version,
                        }
                      : item,
                  ),
                );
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
            runResult={activeRunResult}
            isRunning={runPromptMutation.isPending}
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
                      openPromptInTab(p);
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
                        openPromptInTab(p);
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
    </div>
  );
}
