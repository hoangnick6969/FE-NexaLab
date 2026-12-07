import { useRef } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { defineText, formatDateTime, getLocale } from "../../i18n";
import type { LintFinding } from "./PromptEditor";
import {
  DEFAULT_PREVIEW_ITEMS,
  type PromptPurpose,
  type RunResult,
} from "./workspace-mocks";

export type ResultPanelTab = "result" | "checks" | "credits";

const text = defineText({
  vi: {
    regionLabel: "Kết quả",
    tabs: {
      result: "Kết quả",
      checks: "Kiểm tra",
      credits: "Tín dụng",
    } as Record<ResultPanelTab, string>,
    expand: "Mở bảng kết quả",
    collapse: "Thu gọn bảng kết quả",
    resizeHandle: "Thay đổi chiều cao bảng kết quả (dùng mũi tên lên/xuống)",
    placeholderText: "Kết quả của lần chạy gần nhất sẽ hiện ở đây",
    runningText: "Đang chạy prompt với bài học đã chọn…",
    lastRunMeta: (lesson: string, at: string) => `Lần chạy gần nhất · ${lesson} · ${at}`,
    previewSampleLabel: "Danh sách mẫu minh họa (3 mục)",
    generatedListLabel: "Kết quả AI vừa tạo (3 mục)",
    checksSummaryTitle: "Tổng hợp kiểm tra nội dung",
    resolvedLengthLabel: "Độ dài sau khi điền",
    unknownVarsLabel: "Biến chưa hỗ trợ",
    emptyVarsLabel: "Biến chưa có giá trị",
    checksPassed: "Tất cả kiểm tra đều đạt.",
    creditsTitle: "Hạn mức & tín dụng AI (mô phỏng)",
    purposes: {
      GENERATE_RESOURCE: "Tạo học liệu",
      GENERATE_ASSESSMENT: "Tạo đề kiểm tra",
      DRAFT_LAB_CHALLENGE: "Thử thách phòng lab",
    } as Record<PromptPurpose, string>,
    quotaPurposeLabel: (purpose: string) => `Hạn mức ngày · ${purpose}`,
    quotaPurposeValue: "6 / 20 lượt",
    quotaQaLabel: "Hỏi đáp AI trong ngày",
    quotaQaValue: "12 / 50 câu hỏi",
    balanceLabel: "Số dư tín dụng AI",
    balanceValue: "42 tín dụng",
    estimateNote: "Ước tính mỗi lần chạy: 2 tín dụng · Mỗi câu hỏi đáp: 1 tín dụng",
  },
  en: {
    regionLabel: "Kết quả",
    tabs: {
      result: "Results",
      checks: "Checks",
      credits: "Credits",
    } as Record<ResultPanelTab, string>,
    expand: "Expand results panel",
    collapse: "Collapse results panel",
    resizeHandle: "Resize results panel height (use up/down arrow keys)",
    placeholderText: "The latest run output will appear here",
    runningText: "Running prompt with the selected lesson…",
    lastRunMeta: (lesson: string, at: string) => `Latest run · ${lesson} · ${at}`,
    previewSampleLabel: "Sample preview list (3 items)",
    generatedListLabel: "Generated output (3 items)",
    checksSummaryTitle: "Content check summary",
    resolvedLengthLabel: "Resolved length",
    unknownVarsLabel: "Unknown variables",
    emptyVarsLabel: "Empty variables",
    checksPassed: "All checks passed.",
    creditsTitle: "AI quota & credits (mock)",
    purposes: {
      GENERATE_RESOURCE: "Learning resources",
      GENERATE_ASSESSMENT: "Assessments",
      DRAFT_LAB_CHALLENGE: "Lab challenges",
    } as Record<PromptPurpose, string>,
    quotaPurposeLabel: (purpose: string) => `Daily quota · ${purpose}`,
    quotaPurposeValue: "6 / 20 runs",
    quotaQaLabel: "Daily AI Q&A",
    quotaQaValue: "12 / 50 questions",
    balanceLabel: "AI credits balance",
    balanceValue: "42 credits",
    estimateNote: "Estimated cost: 2 credits / run · 1 credit / Q&A question",
  },
});

export interface ResultPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  height: number;
  onHeightChange: (nextHeight: number) => void;
  activeTab: ResultPanelTab;
  onTabChange: (tab: ResultPanelTab) => void;
  runResult: RunResult | null;
  isRunning: boolean;
  lintFindings: LintFinding[];
  resolvedLength: number;
  unknownCount: number;
  emptyCount: number;
  purpose: PromptPurpose;
  isMobileTabView?: boolean;
}

export function ResultPanel({
  open,
  onToggleOpen,
  height,
  onHeightChange,
  activeTab,
  onTabChange,
  runResult,
  isRunning,
  lintFindings,
  resolvedLength,
  unknownCount,
  emptyCount,
  purpose,
  isMobileTabView = false,
}: ResultPanelProps) {
  const t = text();
  const locale = getLocale();
  const dragStartRef = useRef<{ y: number; h: number } | null>(null);

  const items = runResult?.items ?? DEFAULT_PREVIEW_ITEMS;
  const errorCount = lintFindings.filter((f) => f.level === "error").length;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!open) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { y: e.clientY, h: height };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const delta = dragStartRef.current.y - e.clientY;
    onHeightChange(Math.max(140, Math.min(360, dragStartRef.current.h + delta)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  };

  const handleSplitterKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) onToggleOpen();
      onHeightChange(Math.min(360, height + 16));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onHeightChange(Math.max(120, height - 16));
    }
  };

  const showBody = isMobileTabView || open;

  return (
    <section
      className={`aiw-result-panel${showBody ? " is-open" : " is-collapsed"}${isMobileTabView ? " is-mobile-full" : ""}`}
      aria-label={t.regionLabel}
      style={!isMobileTabView && open ? { height: `${height}px` } : undefined}
    >
      {!isMobileTabView && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label={t.resizeHandle}
          aria-valuemin={120}
          aria-valuemax={360}
          aria-valuenow={open ? height : 40}
          className="aiw-result-splitter"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={handleSplitterKeyDown}
        />
      )}

      <div className="aiw-result-bar">
        <div className="aiw-result-tabs" role="tablist" aria-label={t.regionLabel}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "result"}
            className={`aiw-result-tab${activeTab === "result" ? " is-active" : ""}`}
            onClick={() => {
              onTabChange("result");
              if (!open && !isMobileTabView) onToggleOpen();
            }}
          >
            <FileCheck2 size={14} aria-hidden="true" />
            <span>{t.tabs.result}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "checks"}
            className={`aiw-result-tab${activeTab === "checks" ? " is-active" : ""}`}
            onClick={() => {
              onTabChange("checks");
              if (!open && !isMobileTabView) onToggleOpen();
            }}
          >
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{t.tabs.checks}</span>
            {lintFindings.length > 0 && (
              <span className={`aiw-result-count${errorCount > 0 ? " is-error" : ""}`}>
                {lintFindings.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "credits"}
            className={`aiw-result-tab${activeTab === "credits" ? " is-active" : ""}`}
            onClick={() => {
              onTabChange("credits");
              if (!open && !isMobileTabView) onToggleOpen();
            }}
          >
            <Coins size={14} aria-hidden="true" />
            <span>{t.tabs.credits}</span>
          </button>
        </div>

        {!isMobileTabView && (
          <button
            type="button"
            className="aiw-icon-btn"
            aria-expanded={open}
            aria-label={open ? t.collapse : t.expand}
            title={open ? t.collapse : t.expand}
            onClick={onToggleOpen}
          >
            {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      {showBody && (
        <div className="aiw-result-body">
          {activeTab === "result" && (
            <div className="aiw-result-content">
              <div className="aiw-result-placeholder">
                {isRunning ? (
                  <div className="aiw-result-status">
                    <RefreshCw size={15} className="spin" aria-hidden="true" />
                    <span>{t.runningText}</span>
                  </div>
                ) : runResult ? (
                  <div className="aiw-result-status is-done">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>{t.lastRunMeta(runResult.lessonTitle, formatDateTime(runResult.ranAt))}</span>
                  </div>
                ) : (
                  <div className="aiw-result-status">
                    <Sparkles size={15} aria-hidden="true" />
                    <span>{t.placeholderText}</span>
                  </div>
                )}
              </div>

              <div className="aiw-result-list-label">
                {runResult ? t.generatedListLabel : t.previewSampleLabel}
              </div>
              <div className="aiw-result-items">
                {items.map((item) => (
                  <article key={item.id} className="aiw-result-card">
                    <div className="aiw-result-card-head">
                      <strong>{item.title}</strong>
                      <span className="aiw-result-badge">{item.badge}</span>
                    </div>
                    <p>{item.detail}</p>
                  </article>
                ))}
              </div>
            </div>
          )}

          {activeTab === "checks" && (
            <div className="aiw-result-content">
              <div className="aiw-checks-grid">
                <div className="aiw-check-stat">
                  <small>{t.resolvedLengthLabel}</small>
                  <strong>{resolvedLength}/1000</strong>
                </div>
                <div className="aiw-check-stat">
                  <small>{t.unknownVarsLabel}</small>
                  <strong>{unknownCount}</strong>
                </div>
                <div className="aiw-check-stat">
                  <small>{t.emptyVarsLabel}</small>
                  <strong>{emptyCount}</strong>
                </div>
              </div>
              {lintFindings.length === 0 ? (
                <div className="aiw-lint-ok">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>{t.checksPassed}</span>
                </div>
              ) : (
                <ul className="aiw-lint-list">
                  {lintFindings.map((f, idx) => {
                    const Icon = f.level === "error" ? AlertCircle : AlertTriangle;
                    return (
                      <li key={idx} className={`aiw-lint-item is-${f.level}`}>
                        <Icon size={14} aria-hidden="true" />
                        <span>{locale === "en" ? f.messageEn : f.messageVi}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activeTab === "credits" && (
            <div className="aiw-result-content">
              <div className="aiw-credits-title">{t.creditsTitle}</div>
              <div className="aiw-checks-grid">
                <div className="aiw-check-stat">
                  <small>{t.quotaPurposeLabel(t.purposes[purpose])}</small>
                  <strong>{t.quotaPurposeValue}</strong>
                </div>
                <div className="aiw-check-stat">
                  <small>{t.quotaQaLabel}</small>
                  <strong>{t.quotaQaValue}</strong>
                </div>
                <div className="aiw-check-stat">
                  <small>{t.balanceLabel}</small>
                  <strong>{t.balanceValue}</strong>
                </div>
              </div>
              <p className="aiw-muted-note">{t.estimateNote}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
