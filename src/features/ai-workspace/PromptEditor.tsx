import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  History,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { Modal } from "../../components/ui";
import { defineText, formatDateTime, getLocale } from "../../i18n";
import { resolvePrompt } from "./prompt-variables";
import { lintPrompt } from "./prompt-lint";
import {
  ASSESSMENT_DEFAULTS,
  computeLineDiff,
  effectiveSettings,
  MAX_MCQ,
  MAX_PROPOSALS_PER_JOB,
  MAX_WRITTEN,
  maxItemsFor,
  resolveContext,
  type AssessmentSections,
  type PromptPurpose,
} from "./workspace-body";
import {
  usePromptVersions,
  type AssessmentType,
  type Difficulty,
  type EditorTab,
  type PromptDefaults,
  type PromptVersionRecord,
  type TargetKind,
  type WorkspaceLesson,
} from "./workspace-hooks";
import type { PromptErrorInfo } from "./workspace-hooks";

export type LintFinding = ReturnType<typeof lintPrompt>[number];

export const MAX_EDITOR_TABS = 8;

const text = defineText({
  vi: {
    noTabTitle: "Chưa mở prompt nào",
    noTabDesc: "Chọn một prompt từ Thư viện prompt bên trái hoặc tạo prompt mới để bắt đầu.",
    createPrompt: "Tạo prompt mới",
    newTabTooltip: "Tạo prompt mới",
    maxTabsNotice: "Đã đạt tối đa 8 thẻ đang mở. Hãy đóng bớt thẻ trước khi mở thêm.",
    closeTab: (title: string) => `Đóng thẻ ${title}`,
    unsavedDot: "Có thay đổi chưa lưu",
    systemBanner: "Mẫu hệ thống chỉ đọc. Nhân bản để tạo bản chỉnh sửa riêng của thầy cô.",
    duplicateToEdit: "Nhân bản để chỉnh sửa",
    titlePlaceholder: "Tên prompt…",
    save: "Lưu",
    saving: "Đang lưu…",
    saved: "Đã lưu",
    preview: "Xem trước",
    history: "Lịch sử phiên bản",
    run: "Chạy",
    running: "Đang chạy…",
    runDisabledError: "Sửa các lỗi kiểm tra nội dung trước khi chạy.",
    purposes: {
      GENERATE_RESOURCE: "Tạo học liệu",
      GENERATE_ASSESSMENT: "Tạo đề kiểm tra",
      DRAFT_LAB_CHALLENGE: "Thử thách phòng lab",
    },
    runSettingsLabel: "Thiết lập chạy",
    kindLabel: "Loại",
    kinds: {
      DECK: "Thẻ ghi nhớ",
      STUDY_QUIZ: "Quiz",
      TEST: "Bài kiểm tra",
    } as Record<TargetKind, string>,
    itemCountLabel: "Số mục",
    difficultyLabel: "Mức độ",
    anyDifficulty: "Không chỉ định",
    difficulties: {
      FOUNDATION: "Cơ bản",
      STANDARD: "Vừa",
      ADVANCED: "Nâng cao",
    } as Record<Difficulty, string>,
    assessmentTypeLabel: "Dạng đề",
    assessmentTypes: {
      REGULAR_15M: "Đề 15 phút",
      MIDTERM_45M: "Đề 45 phút",
    } as Record<AssessmentType, string>,
    mcqCountLabel: "Trắc nghiệm",
    writtenCountLabel: "Tự luận",
    proposalCountLabel: "Số đề xuất",
    variablesLabel: "Thông tin tự điền",
    chips: [
      { key: "{bai_hoc}", label: "+ Tên bài học", hint: "Tên bài học đang chọn" },
      { key: "{khoi}", label: "+ Khối", hint: "Khối lớp của bài học" },
      { key: "{mon}", label: "+ Môn", hint: "Tên môn học" },
      { key: "{so_muc}", label: "+ Số mục", hint: "Số câu hoặc số thẻ" },
      { key: "{muc_do}", label: "+ Mức độ", hint: "Cơ bản / Vừa / Nâng cao" },
      { key: "{loai}", label: "+ Loại", hint: "Quiz / Thẻ ghi nhớ / Bài kiểm tra" },
    ],
    editorPlaceholder: "Nhập chỉ dẫn prompt tại đây. Gõ { hoặc bấm các thẻ Thông tin tự điền ở trên để chèn biến…",
    resolvedCounter: (n: number) => `${n}/1000 ký tự sau khi điền`,
    previewBanner: "Đang xem trước nội dung đã điền thông tin bài học",
    lintTitle: "Kiểm tra nội dung",
    lintAllGood: "Nội dung hợp lệ, sẵn sàng chạy.",
    lintJumpHint: "Bấm để nhảy tới vị trí",
    closeConfirmTitle: "Thay đổi chưa lưu",
    closeConfirmDesc: (title: string) => `Prompt “${title}” có thay đổi chưa được lưu. Thầy cô muốn xử lý thế nào?`,
    discardAndClose: "Bỏ thay đổi",
    saveAndClose: "Lưu và đóng",
    cancel: "Hủy",
    historyTitle: "Lịch sử phiên bản",
    closeHistory: "Đóng lịch sử",
    compareChanges: "So sánh thay đổi",
    restoreVersion: "Dùng lại phiên bản này",
    restoring: "Đang khôi phục…",
    currentVersionTag: "Hiện tại",
    noVersions: "Chưa có lịch sử phiên bản.",
    systemRunHint: "Mẫu hệ thống không chạy trực tiếp. Nhân bản để tạo prompt riêng rồi chạy.",
    jumpToProblem: "Đến chỗ cần sửa",
    conflictNotice: "Prompt đã được sửa ở nơi khác.",
    conflictReload: "Tải lại bản mới",
    conflictOverwrite: "Ghi đè thành phiên bản mới",
  },
  en: {
    noTabTitle: "No prompt open",
    noTabDesc: "Choose a prompt from the Prompt library on the left or create a new one.",
    createPrompt: "Create new prompt",
    newTabTooltip: "Create new prompt",
    maxTabsNotice: "Maximum 8 open tabs reached. Close a tab before opening another.",
    closeTab: (title: string) => `Close tab ${title}`,
    unsavedDot: "Unsaved changes",
    systemBanner: "Read-only system template. Duplicate it to create your own editable copy.",
    duplicateToEdit: "Duplicate to edit",
    titlePlaceholder: "Prompt name…",
    save: "Save",
    saving: "Saving…",
    saved: "Saved",
    preview: "Preview",
    history: "Version history",
    run: "Run",
    running: "Running…",
    runDisabledError: "Fix content check errors before running.",
    purposes: {
      GENERATE_RESOURCE: "Learning resources",
      GENERATE_ASSESSMENT: "Assessments",
      DRAFT_LAB_CHALLENGE: "Lab challenges",
    },
    runSettingsLabel: "Run settings",
    kindLabel: "Type",
    kinds: {
      DECK: "Flashcards",
      STUDY_QUIZ: "Quiz",
      TEST: "Test",
    } as Record<TargetKind, string>,
    itemCountLabel: "Items",
    difficultyLabel: "Difficulty",
    anyDifficulty: "Not specified",
    difficulties: {
      FOUNDATION: "Foundation",
      STANDARD: "Standard",
      ADVANCED: "Advanced",
    } as Record<Difficulty, string>,
    assessmentTypeLabel: "Assessment type",
    assessmentTypes: {
      REGULAR_15M: "15-min quiz",
      MIDTERM_45M: "45-min test",
    } as Record<AssessmentType, string>,
    mcqCountLabel: "MCQ",
    writtenCountLabel: "Written",
    proposalCountLabel: "Proposals",
    variablesLabel: "Auto-fill info",
    chips: [
      { key: "{bai_hoc}", label: "+ Lesson name", hint: "Selected lesson title" },
      { key: "{khoi}", label: "+ Grade", hint: "Lesson grade level" },
      { key: "{mon}", label: "+ Subject", hint: "Subject name" },
      { key: "{so_muc}", label: "+ Item count", hint: "Number of items" },
      { key: "{muc_do}", label: "+ Difficulty", hint: "Foundation / Standard / Advanced" },
      { key: "{loai}", label: "+ Type", hint: "Quiz / Flashcards / Test" },
    ],
    editorPlaceholder: "Write prompt instructions here. Type { or click an Auto-fill chip above to insert…",
    resolvedCounter: (n: number) => `${n}/1000 resolved chars`,
    previewBanner: "Previewing resolved text with lesson details filled in",
    lintTitle: "Content check",
    lintAllGood: "Content looks good and is ready to run.",
    lintJumpHint: "Click to jump to range",
    closeConfirmTitle: "Unsaved changes",
    closeConfirmDesc: (title: string) => `“${title}” has unsaved changes. How would you like to proceed?`,
    discardAndClose: "Discard changes",
    saveAndClose: "Save & close",
    cancel: "Cancel",
    historyTitle: "Version history",
    closeHistory: "Close history",
    compareChanges: "Compare changes",
    restoreVersion: "Reuse this version",
    restoring: "Restoring…",
    currentVersionTag: "Current",
    noVersions: "No version history yet.",
    systemRunHint: "System templates do not run directly. Duplicate it into your own prompt, then run.",
    jumpToProblem: "Go to the problem",
    conflictNotice: "Prompt was modified elsewhere.",
    conflictReload: "Reload latest",
    conflictOverwrite: "Overwrite as new version",
  },
});

export function isTabDirty(tab: EditorTab): boolean {
  if (tab.isSystem) return false;
  return (
    tab.body !== tab.savedBody ||
    tab.title !== tab.savedTitle ||
    JSON.stringify(tab.defaults) !== JSON.stringify(tab.savedDefaults)
  );
}

/** Lesson metadata from the context bar plus the run settings the strip shows (preview = what is sent). */
export function buildResolveCtx(lesson: WorkspaceLesson | null, defaults: PromptDefaults, purpose: PromptPurpose) {
  return resolveContext(purpose, lesson, defaults);
}

const resourceSettings = (tab: EditorTab) =>
  effectiveSettings("GENERATE_RESOURCE", tab.defaults) as { targetKind: TargetKind; itemCount: number; difficulty: Difficulty | null };
const assessmentSettings = (tab: EditorTab) =>
  effectiveSettings("GENERATE_ASSESSMENT", tab.defaults) as { assessmentType: AssessmentType; matrix: NonNullable<PromptDefaults["matrix"]>; sections: AssessmentSections };
const labSettings = (tab: EditorTab) => effectiveSettings("DRAFT_LAB_CHALLENGE", tab.defaults) as { proposalCount: number };

export interface PromptEditorProps {
  tabs: EditorTab[];
  activeTab: EditorTab | null;
  /** Selected lesson of the context bar; null while classes/lessons load or when the class has none. */
  lesson: WorkspaceLesson | null;
  historyOpen: boolean;
  isSaving: boolean;
  isRunning: boolean;
  saveConflict: boolean;
  /** Inline save problem (title taken, personal data, …) in own copy, never echoing the typed text. */
  saveError?: PromptErrorInfo | null;
  tabLimitNotice: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewPrompt: () => void;
  onChangeTitle: (tabId: string, title: string) => void;
  onChangeBody: (tabId: string, body: string) => void;
  onChangeDefaults: (tabId: string, defaults: PromptDefaults) => void;
  /** Resolves false when the save did not happen (conflict or error), so "Lưu và đóng" keeps the tab open. */
  onSaveTab: (tabId: string, opts?: { overwrite?: boolean }) => Promise<boolean | void> | void;
  onReloadTab: (tabId: string) => void;
  onRunTab: (tabId: string, resolvedText: string) => void;
  onDuplicateTemplate: (promptId: string) => void;
  onToggleHistory: (open: boolean) => void;
  onRestoreVersion: (promptId: string, version: number) => void;
  isRestoringVersion?: boolean;
  onLintUpdate?: (findings: LintFinding[], resolvedLength: number, unknownCount: number, emptyCount: number) => void;
}

export function PromptEditor({
  tabs,
  activeTab,
  lesson,
  historyOpen,
  isSaving,
  isRunning,
  saveConflict,
  saveError = null,
  tabLimitNotice,
  onSelectTab,
  onCloseTab,
  onNewPrompt,
  onChangeTitle,
  onChangeBody,
  onChangeDefaults,
  onSaveTab,
  onReloadTab,
  onRunTab,
  onDuplicateTemplate,
  onToggleHistory,
  onRestoreVersion,
  isRestoringVersion = false,
  onLintUpdate,
}: PromptEditorProps) {
  const t = text();
  const locale = getLocale();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);

  const [previewMode, setPreviewMode] = useState(false);
  const [closeConfirmTab, setCloseConfirmTab] = useState<EditorTab | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  // `{` variable autocomplete state
  const [autoTrigger, setAutoTrigger] = useState<{ start: number; end: number; query: string } | null>(null);
  const [autoIndex, setAutoIndex] = useState(0);

  const versionsQuery = usePromptVersions(historyOpen && activeTab && !activeTab.isSystem ? activeTab.promptId : null, activeTab?.purpose);

  const resolved = useMemo(() => {
    if (!activeTab) return { text: "", unknown: [], empty: [] };
    return resolvePrompt(activeTab.body, activeTab.purpose, buildResolveCtx(lesson, activeTab.defaults, activeTab.purpose));
  }, [activeTab, lesson]);

  const findings = useMemo(() => {
    if (!activeTab) return [];
    return lintPrompt(activeTab.body, {
      unknownVariables: resolved.unknown,
      emptyVariables: resolved.empty,
      resolvedLength: resolved.text.length,
    });
  }, [activeTab, resolved]);

  useEffect(() => {
    onLintUpdate?.(findings, resolved.text.length, resolved.unknown.length, resolved.empty.length);
  }, [findings, resolved.text.length, resolved.unknown.length, resolved.empty.length, onLintUpdate]);

  const hasError = findings.some((f) => f.level === "error");

  const filteredChips = useMemo(() => {
    if (!autoTrigger) return [];
    const q = autoTrigger.query.toLowerCase();
    return t.chips.filter(
      (c) => !q || c.key.toLowerCase().includes(q) || c.label.toLowerCase().includes(q),
    );
  }, [autoTrigger, t.chips]);

  useEffect(() => {
    setAutoIndex(0);
  }, [autoTrigger?.query]);

  // Escape closes the version history sheet (keyboard users had no way out without reaching the close button).
  useEffect(() => {
    if (!historyOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onToggleHistory(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [historyOpen, onToggleHistory]);

  // Select latest version when history opens
  useEffect(() => {
    if (historyOpen && versionsQuery.data?.length) {
      setSelectedVersionId((prev) =>
        prev && versionsQuery.data?.some((v) => v.id === prev) ? prev : versionsQuery.data![0].id,
      );
    }
  }, [historyOpen, versionsQuery.data]);

  const syncScroll = () => {
    if (textareaRef.current && mirrorRef.current) {
      mirrorRef.current.scrollTop = textareaRef.current.scrollTop;
      mirrorRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  const insertTokenAt = (token: string, replaceRange?: { start: number; end: number }) => {
    if (!activeTab || activeTab.isSystem) return;
    const el = textareaRef.current;
    const start = replaceRange ? replaceRange.start : (el?.selectionStart ?? activeTab.body.length);
    const end = replaceRange ? replaceRange.end : (el?.selectionEnd ?? activeTab.body.length);
    const nextBody = activeTab.body.slice(0, start) + token + activeTab.body.slice(end);
    onChangeBody(activeTab.tabId, nextBody);
    setAutoTrigger(null);
    setPreviewMode(false);
    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      const cursor = start + token.length;
      target.setSelectionRange(cursor, cursor);
    });
  };

  const detectAutocomplete = (value: string, cursor: number) => {
    const before = value.slice(0, cursor);
    const openIdx = before.lastIndexOf("{");
    if (openIdx < 0) {
      setAutoTrigger(null);
      return;
    }
    const between = before.slice(openIdx + 1);
    if (between.includes("}") || /\s/.test(between) || between.length > 24) {
      setAutoTrigger(null);
      return;
    }
    setAutoTrigger({ start: openIdx, end: cursor, query: between });
  };

  const jumpToRange = (start: number, end: number) => {
    setPreviewMode(false);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(start, Math.max(start, end));
    });
  };

  const handleRequestCloseTab = (tab: EditorTab) => {
    if (isTabDirty(tab)) {
      setCloseConfirmTab(tab);
    } else {
      onCloseTab(tab.tabId);
    }
  };

  // The page decides whether a confirm sheet is needed (credits on, or lint warnings) before it runs.
  const handleRunClick = () => {
    if (!activeTab || activeTab.isSystem || hasError || isRunning || !activeTab.body.trim()) return;
    onRunTab(activeTab.tabId, resolved.text);
  };

  const renderHighlightedBody = (body: string, list: LintFinding[]) => {
    if (!list.length) return body + "\n";
    const sorted = [...list]
      .filter((f) => f.end > f.start && f.start >= 0 && f.end <= body.length)
      .sort((a, b) => a.start - b.start);
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i];
      if (item.start < cursor) continue;
      if (item.start > cursor) {
        parts.push(body.slice(cursor, item.start));
      }
      parts.push(
        <mark
          key={`${item.code}-${item.start}-${i}`}
          className={`aiw-lint-mark ${item.level === "error" ? "is-error" : "is-warning"}`}
        >
          {body.slice(item.start, item.end)}
        </mark>,
      );
      cursor = item.end;
    }
    if (cursor < body.length) {
      parts.push(body.slice(cursor));
    }
    return [...parts, "\n"];
  };

  const selectedVersion: PromptVersionRecord | null =
    versionsQuery.data?.find((v) => v.id === selectedVersionId) ?? null;

  const versionDiff = useMemo(() => {
    if (!selectedVersion || !activeTab) return [];
    return computeLineDiff(selectedVersion.body, activeTab.body);
  }, [selectedVersion, activeTab]);

  return (
    <section className="aiw-editor-pane" aria-label="Soạn thảo prompt">
      {/* Tabs bar */}
      <div className="aiw-tabs-bar" role="tablist" aria-label="Prompt tabs">
        <div className="aiw-tabs-scroll">
          {tabs.map((tab) => {
            const isActive = activeTab?.tabId === tab.tabId;
            const dirty = isTabDirty(tab);
            return (
              <div key={tab.tabId} className={`aiw-tab${isActive ? " is-active" : ""}`}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className="aiw-tab-btn"
                  onClick={() => onSelectTab(tab.tabId)}
                  title={tab.title}
                >
                  {dirty && <span className="aiw-dirty-dot" title={t.unsavedDot} aria-label={t.unsavedDot} />}
                  {tab.isSystem && <Lock size={12} aria-hidden="true" />}
                  <span className="aiw-tab-title">{tab.title}</span>
                </button>
                <button
                  type="button"
                  className="aiw-tab-close"
                  aria-label={t.closeTab(tab.title)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRequestCloseTab(tab);
                  }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="aiw-tab-add"
          onClick={onNewPrompt}
          disabled={tabs.length >= MAX_EDITOR_TABS}
          title={tabs.length >= MAX_EDITOR_TABS ? t.maxTabsNotice : t.newTabTooltip}
          aria-label={t.newTabTooltip}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>

      {tabLimitNotice && (
        <div className="aiw-notice is-warning" role="status">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{t.maxTabsNotice}</span>
        </div>
      )}

      {saveError && !saveConflict && (
        <div className="aiw-notice is-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{saveError.message}</span>
          {saveError.range && activeTab && !activeTab.isSystem && (
            <div className="aiw-notice-actions">
              <button
                type="button"
                className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                onClick={() => jumpToRange(saveError.range!.start, saveError.range!.end)}
              >
                {t.jumpToProblem}
              </button>
            </div>
          )}
        </div>
      )}

      {!activeTab ? (
        <div className="aiw-editor-empty">
          <h3>{t.noTabTitle}</h3>
          <p>{t.noTabDesc}</p>
          <button type="button" className="aiw-btn aiw-btn-primary" onClick={onNewPrompt}>
            <Plus size={16} aria-hidden="true" />
            <span>{t.createPrompt}</span>
          </button>
        </div>
      ) : (
        <div className="aiw-editor-body-wrap">
          <div className="aiw-editor-main">
            {/* Toolbar */}
            <div className="aiw-editor-toolbar">
              <div className="aiw-editor-title-group">
                <input
                  type="text"
                  className="aiw-editor-title-input"
                  value={activeTab.title}
                  readOnly={activeTab.isSystem}
                  onChange={(e) => onChangeTitle(activeTab.tabId, e.target.value)}
                  placeholder={t.titlePlaceholder}
                  aria-label={t.titlePlaceholder}
                />
                <span className="aiw-purpose-pill">{t.purposes[activeTab.purpose]}</span>
              </div>

              <div className="aiw-editor-actions">
                <button
                  type="button"
                  className={`aiw-btn aiw-btn-secondary${previewMode ? " is-active" : ""}`}
                  aria-pressed={previewMode}
                  onClick={() => setPreviewMode((p) => !p)}
                >
                  {previewMode ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  <span>{t.preview}</span>
                </button>
                <button
                  type="button"
                  className={`aiw-btn aiw-btn-secondary${historyOpen ? " is-active" : ""}`}
                  aria-pressed={historyOpen}
                  onClick={() => onToggleHistory(!historyOpen)}
                >
                  <History size={15} aria-hidden="true" />
                  <span>{t.history}</span>
                </button>
                {!activeTab.isSystem && (
                  <button
                    type="button"
                    className="aiw-btn aiw-btn-secondary"
                    disabled={!isTabDirty(activeTab) || isSaving}
                    onClick={() => void onSaveTab(activeTab.tabId)}
                    title="Ctrl+S"
                  >
                    <Save size={15} aria-hidden="true" />
                    <span>{isSaving ? t.saving : isTabDirty(activeTab) ? t.save : t.saved}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="aiw-btn aiw-btn-primary"
                  disabled={activeTab.isSystem || hasError || isRunning || !activeTab.body.trim()}
                  onClick={handleRunClick}
                  title={activeTab.isSystem ? t.systemRunHint : hasError ? t.runDisabledError : "Ctrl+Enter"}
                >
                  <Play size={15} aria-hidden="true" />
                  <span>{isRunning ? t.running : t.run}</span>
                </button>
              </div>
            </div>

            {activeTab.isSystem && (
              <div className="aiw-system-banner" role="note">
                <Lock size={15} aria-hidden="true" />
                <span>{t.systemBanner}</span>
                <button
                  type="button"
                  className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                  onClick={() => onDuplicateTemplate(activeTab.promptId)}
                >
                  <Copy size={14} aria-hidden="true" />
                  <span>{t.duplicateToEdit}</span>
                </button>
              </div>
            )}

            {saveConflict && (
              <div className="aiw-notice is-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{t.conflictNotice}</span>
                <div className="aiw-notice-actions">
                  <button
                    type="button"
                    className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                    onClick={() => onReloadTab(activeTab.tabId)}
                  >
                    {t.conflictReload}
                  </button>
                  <button
                    type="button"
                    className="aiw-btn aiw-btn-primary aiw-btn-sm"
                    onClick={() => void onSaveTab(activeTab.tabId, { overwrite: true })}
                  >
                    {t.conflictOverwrite}
                  </button>
                </div>
              </div>
            )}

            {/* Thiết lập chạy */}
            <div className="aiw-run-strip" role="group" aria-label={t.runSettingsLabel}>
              <span className="aiw-strip-label">{t.runSettingsLabel}:</span>

              {activeTab.purpose === "GENERATE_RESOURCE" && (
                <>
                  <label className="aiw-strip-field">
                    <span>{t.kindLabel}</span>
                    <select
                      disabled={activeTab.isSystem}
                      value={resourceSettings(activeTab).targetKind}
                      onChange={(e) => {
                        const kind = e.target.value as TargetKind;
                        const itemCount = Math.min(resourceSettings(activeTab).itemCount, maxItemsFor(kind));
                        onChangeDefaults(activeTab.tabId, { ...activeTab.defaults, targetKind: kind, itemCount });
                      }}
                    >
                      {(["STUDY_QUIZ", "DECK", "TEST"] as TargetKind[]).map((k) => (
                        <option key={k} value={k}>
                          {t.kinds[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="aiw-strip-field">
                    <span>{t.itemCountLabel}</span>
                    <input
                      type="number"
                      min={1}
                      max={maxItemsFor(resourceSettings(activeTab).targetKind)}
                      disabled={activeTab.isSystem}
                      value={resourceSettings(activeTab).itemCount}
                      onChange={(e) => {
                        const max = maxItemsFor(resourceSettings(activeTab).targetKind);
                        const val = Math.max(1, Math.min(max, Number(e.target.value) || 1));
                        onChangeDefaults(activeTab.tabId, { ...activeTab.defaults, itemCount: val });
                      }}
                    />
                  </label>
                  <label className="aiw-strip-field">
                    <span>{t.difficultyLabel}</span>
                    <select
                      disabled={activeTab.isSystem}
                      value={activeTab.defaults.difficulty ?? ""}
                      onChange={(e) =>
                        onChangeDefaults(activeTab.tabId, {
                          ...activeTab.defaults,
                          difficulty: (e.target.value || null) as Difficulty | null,
                        })
                      }
                    >
                      <option value="">{t.anyDifficulty}</option>
                      {(["FOUNDATION", "STANDARD", "ADVANCED"] as Difficulty[]).map((d) => (
                        <option key={d} value={d}>
                          {t.difficulties[d]}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {activeTab.purpose === "GENERATE_ASSESSMENT" && (
                <>
                  <label className="aiw-strip-field">
                    <span>{t.assessmentTypeLabel}</span>
                    <select
                      disabled={activeTab.isSystem}
                      value={assessmentSettings(activeTab).assessmentType}
                      onChange={(e) => {
                        const type = e.target.value as AssessmentType;
                        // A prompt without its own sections/matrix follows the defaults of the new type.
                        const base = ASSESSMENT_DEFAULTS[type];
                        onChangeDefaults(activeTab.tabId, {
                          ...activeTab.defaults,
                          assessmentType: type,
                          matrix: activeTab.defaults.matrix ?? { ...base.matrix },
                          sections: activeTab.defaults.sections ?? { mcqCount: base.mcqCount, writtenCount: base.writtenCount, lab: null },
                        });
                      }}
                    >
                      {(["REGULAR_15M", "MIDTERM_45M"] as AssessmentType[]).map((a) => (
                        <option key={a} value={a}>
                          {t.assessmentTypes[a]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="aiw-strip-field">
                    <span>{t.mcqCountLabel}</span>
                    <input
                      type="number"
                      min={0}
                      max={MAX_MCQ}
                      disabled={activeTab.isSystem}
                      value={assessmentSettings(activeTab).sections.mcqCount}
                      onChange={(e) =>
                        onChangeDefaults(activeTab.tabId, {
                          ...activeTab.defaults,
                          matrix: assessmentSettings(activeTab).matrix,
                          sections: {
                            ...assessmentSettings(activeTab).sections,
                            mcqCount: Math.max(0, Math.min(MAX_MCQ, Number(e.target.value) || 0)),
                          },
                        })
                      }
                    />
                  </label>
                  <label className="aiw-strip-field">
                    <span>{t.writtenCountLabel}</span>
                    <input
                      type="number"
                      min={0}
                      max={MAX_WRITTEN}
                      disabled={activeTab.isSystem}
                      value={assessmentSettings(activeTab).sections.writtenCount}
                      onChange={(e) =>
                        onChangeDefaults(activeTab.tabId, {
                          ...activeTab.defaults,
                          matrix: assessmentSettings(activeTab).matrix,
                          sections: {
                            ...assessmentSettings(activeTab).sections,
                            writtenCount: Math.max(0, Math.min(MAX_WRITTEN, Number(e.target.value) || 0)),
                          },
                        })
                      }
                    />
                  </label>
                </>
              )}

              {activeTab.purpose === "DRAFT_LAB_CHALLENGE" && (
                <label className="aiw-strip-field">
                  <span>{t.proposalCountLabel}</span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_PROPOSALS_PER_JOB}
                    disabled={activeTab.isSystem}
                    value={labSettings(activeTab).proposalCount}
                    onChange={(e) =>
                      onChangeDefaults(activeTab.tabId, {
                        ...activeTab.defaults,
                        proposalCount: Math.max(1, Math.min(MAX_PROPOSALS_PER_JOB, Number(e.target.value) || 1)),
                      })
                    }
                  />
                </label>
              )}
            </div>

            {/* Thông tin tự điền chips */}
            <div className="aiw-chips-bar" role="group" aria-label={t.variablesLabel}>
              <span className="aiw-strip-label">{t.variablesLabel}:</span>
              <div className="aiw-chips-list">
                {t.chips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    className="aiw-var-chip"
                    disabled={activeTab.isSystem}
                    title={`${chip.hint} (${chip.key})`}
                    onClick={() => insertTokenAt(chip.key)}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Editor / Preview area (a system template shows its summary, never the system prompt text) */}
            {activeTab.isSystem ? (
              <div className="aiw-preview-box">
                <div className="aiw-preview-text">{activeTab.summary || "—"}</div>
              </div>
            ) : previewMode ? (
              <div className="aiw-preview-box">
                <div className="aiw-preview-banner">
                  <Eye size={14} aria-hidden="true" />
                  <span>{t.previewBanner}</span>
                </div>
                <div className="aiw-preview-text">{resolved.text || "—"}</div>
              </div>
            ) : (
              <div className="aiw-textarea-wrap">
                <div ref={mirrorRef} className="aiw-textarea-mirror" aria-hidden="true">
                  {renderHighlightedBody(activeTab.body, findings)}
                </div>
                <textarea
                  ref={textareaRef}
                  className="aiw-textarea"
                  value={activeTab.body}
                  readOnly={activeTab.isSystem}
                  placeholder={t.editorPlaceholder}
                  onScroll={syncScroll}
                  onChange={(e) => {
                    const next = e.target.value;
                    onChangeBody(activeTab.tabId, next);
                    detectAutocomplete(next, e.target.selectionStart ?? next.length);
                  }}
                  onClick={(e) => {
                    const el = e.currentTarget;
                    detectAutocomplete(el.value, el.selectionStart ?? el.value.length);
                  }}
                  onKeyDown={(e) => {
                    if (autoTrigger && filteredChips.length > 0) {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setAutoIndex((i) => (i + 1) % filteredChips.length);
                        return;
                      }
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setAutoIndex((i) => (i - 1 + filteredChips.length) % filteredChips.length);
                        return;
                      }
                      if (e.key === "Enter" || e.key === "Tab") {
                        e.preventDefault();
                        const chosen = filteredChips[autoIndex] ?? filteredChips[0];
                        if (chosen) insertTokenAt(chosen.key, autoTrigger);
                        return;
                      }
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setAutoTrigger(null);
                        return;
                      }
                    }
                  }}
                />
                {autoTrigger && filteredChips.length > 0 && !activeTab.isSystem && (
                  <div className="aiw-autocomplete" role="listbox" aria-label={t.variablesLabel}>
                    {filteredChips.map((chip, idx) => (
                      <button
                        key={chip.key}
                        type="button"
                        role="option"
                        aria-selected={idx === autoIndex}
                        className={`aiw-autocomplete-item${idx === autoIndex ? " is-active" : ""}`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          insertTokenAt(chip.key, autoTrigger);
                        }}
                      >
                        <span className="aiw-autocomplete-label">{chip.label}</span>
                        <code className="aiw-autocomplete-key">{chip.key}</code>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!activeTab.isSystem && (
            <div className="aiw-editor-meta-row">
              <span className={`aiw-char-counter${resolved.text.length > 1000 ? " is-over" : ""}`}>
                {t.resolvedCounter(resolved.text.length)}
              </span>
            </div>
            )}

            {/* Kiểm tra nội dung */}
            {!activeTab.isSystem && (
            <div className="aiw-lint-panel" aria-label={t.lintTitle}>
              <div className="aiw-lint-head">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>{t.lintTitle}</span>
              </div>
              {findings.length === 0 ? (
                <div className="aiw-lint-ok">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>{t.lintAllGood}</span>
                </div>
              ) : (
                <ul className="aiw-lint-list">
                  {findings.map((f, idx) => {
                    const msg = locale === "en" ? f.messageEn : f.messageVi;
                    const Icon = f.level === "error" ? AlertCircle : AlertTriangle;
                    return (
                      <li key={`${f.code}-${f.start}-${idx}`}>
                        <button
                          type="button"
                          className={`aiw-lint-item is-${f.level}`}
                          title={t.lintJumpHint}
                          onClick={() => jumpToRange(f.start, f.end)}
                        >
                          <Icon size={14} aria-hidden="true" />
                          <span className="aiw-lint-msg">{msg}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            )}
          </div>

          {/* Lịch sử phiên bản side sheet */}
          {historyOpen && (
            <aside className="aiw-history-sheet" aria-label={t.historyTitle}>
              <div className="aiw-history-head">
                <h3>{t.historyTitle}</h3>
                <button
                  type="button"
                  className="aiw-icon-btn"
                  aria-label={t.closeHistory}
                  onClick={() => onToggleHistory(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="aiw-history-list">
                {!versionsQuery.data?.length ? (
                  <p className="aiw-muted-note">{t.noVersions}</p>
                ) : (
                  versionsQuery.data.map((ver, idx) => {
                    const selected = ver.id === selectedVersionId;
                    return (
                      <button
                        key={ver.id}
                        type="button"
                        className={`aiw-version-card${selected ? " is-selected" : ""}`}
                        onClick={() => setSelectedVersionId(ver.id)}
                      >
                        <div className="aiw-version-top">
                          <strong>v{ver.version}</strong>
                          {idx === 0 && <span className="aiw-version-badge">{t.currentVersionTag}</span>}
                        </div>
                        <span className="aiw-version-note">{ver.note}</span>
                        <small className="aiw-version-date">{formatDateTime(ver.createdAt)}</small>
                      </button>
                    );
                  })
                )}
              </div>

              {selectedVersion && (
                <div className="aiw-history-diff">
                  <div className="aiw-diff-title">{t.compareChanges} (v{selectedVersion.version})</div>
                  <div className="aiw-diff-box" role="region" aria-label={t.compareChanges}>
                    {versionDiff.map((line, i) => (
                      <div key={i} className={`aiw-diff-line is-${line.type}`}>
                        <span className="aiw-diff-sign">
                          {line.type === "added" ? "+" : line.type === "removed" ? "−" : " "}
                        </span>
                        <span className="aiw-diff-text">{line.text || " "}</span>
                      </div>
                    ))}
                  </div>
                  {!activeTab.isSystem && (
                    <button
                      type="button"
                      className="aiw-btn aiw-btn-primary aiw-btn-full"
                      disabled={isRestoringVersion}
                      onClick={() => onRestoreVersion(activeTab.promptId, selectedVersion.version)}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      <span>{isRestoringVersion ? t.restoring : t.restoreVersion}</span>
                    </button>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* Close unsaved tab confirm modal */}
      {closeConfirmTab && (
        <Modal title={t.closeConfirmTitle} onClose={() => setCloseConfirmTab(null)}>
          <div className="aiw-modal-form">
            <p className="aiw-modal-desc">{t.closeConfirmDesc(closeConfirmTab.title)}</p>
            <div className="aiw-modal-actions">
              <button
                type="button"
                className="aiw-btn aiw-btn-secondary"
                onClick={() => setCloseConfirmTab(null)}
              >
                {t.cancel}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-danger"
                onClick={() => {
                  const id = closeConfirmTab.tabId;
                  setCloseConfirmTab(null);
                  onCloseTab(id);
                }}
              >
                {t.discardAndClose}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-primary"
                onClick={async () => {
                  const id = closeConfirmTab.tabId;
                  const saved = await onSaveTab(id);
                  setCloseConfirmTab(null);
                  if (saved !== false) onCloseTab(id);
                }}
              >
                {t.saveAndClose}
              </button>
            </div>
          </div>
        </Modal>
      )}

    </section>
  );
}
