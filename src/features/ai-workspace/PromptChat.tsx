import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  GitCompareArrows,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Modal } from "../../components/ui";
import { defineText, formatTime } from "../../i18n";
import {
  computeLineDiff,
  useAskQuestion,
  useCancelQuestion,
  useCreateThread,
  useThread,
  useThreads,
  type ThreadMessage,
} from "./workspace-mocks";

const PENDING_TIMEOUT_MS = 6 * 60 * 1000;
const MAX_CHAT_CHARS = 2000;

const text = defineText({
  vi: {
    title: "Hỏi đáp AI",
    threadSelectLabel: "Chọn cuộc trò chuyện",
    newThread: "Cuộc trò chuyện mới",
    emptyMessages: "Đặt câu hỏi để nhờ AI góp ý cải thiện prompt hiện tại.",
    teacherLabel: "Thầy cô",
    aiLabel: "Trợ lý AI",
    pendingText: "Đang tạo câu trả lời…",
    cancelPending: "Huỷ",
    expiredPendingError: "Yêu cầu chờ quá 6 phút không phản hồi. Vui lòng thử lại.",
    defaultFailedError: "Không nhận được phản hồi từ AI.",
    retry: "Hỏi lại",
    viewDiff: "Xem khác biệt",
    insertToPrompt: "Chèn vào prompt",
    suggestedPreviewLabel: "Đề xuất prompt mới",
    attachPrompt: "Đính kèm prompt hiện tại",
    composerPlaceholder: "Hỏi AI cách chỉnh sửa prompt… (Enter để gửi, Shift+Enter xuống dòng)",
    charCount: (n: number) => `${n}/2000`,
    send: "Gửi",
    sending: "Đang gửi…",
    diffModalTitle: "So sánh thay đổi",
    diffBeforeLabel: "Prompt hiện tại",
    diffAfterLabel: "Đề xuất từ AI",
    diffNote: "Chèn sẽ thay nội dung trong khung soạn và đánh dấu chưa lưu (không tự động lưu).",
    cancel: "Hủy",
    confirmInsert: "Xác nhận chèn vào prompt",
    readOnlyHint: "Mẫu hệ thống chỉ đọc. Nhân bản prompt trước khi chèn gợi ý.",
  },
  en: {
    title: "AI Q&A",
    threadSelectLabel: "Select conversation",
    newThread: "New conversation",
    emptyMessages: "Ask AI how to refine or strengthen the current prompt.",
    teacherLabel: "Teacher",
    aiLabel: "AI Assistant",
    pendingText: "Generating answer…",
    cancelPending: "Cancel",
    expiredPendingError: "Request timed out after 6 minutes. Please retry.",
    defaultFailedError: "Failed to get a response from AI.",
    retry: "Ask again",
    viewDiff: "View diff",
    insertToPrompt: "Insert into prompt",
    suggestedPreviewLabel: "Suggested prompt",
    attachPrompt: "Attach current prompt",
    composerPlaceholder: "Ask AI how to improve this prompt… (Enter to send, Shift+Enter for newline)",
    charCount: (n: number) => `${n}/2000`,
    send: "Send",
    sending: "Sending…",
    diffModalTitle: "Compare changes",
    diffBeforeLabel: "Current prompt",
    diffAfterLabel: "AI suggestion",
    diffNote: "Inserting replaces the editor text and marks the tab unsaved without saving automatically.",
    cancel: "Cancel",
    confirmInsert: "Confirm insert into prompt",
    readOnlyHint: "System template is read-only. Duplicate it first to apply suggestions.",
  },
});

/** Render safe inline bold (`**text**`) and code (`` `code` ``) without raw HTML. */
function renderInline(segment: string): React.ReactNode[] {
  const tokens = segment.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code key={i} className="aiw-inline-code">
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

/** Render plain text with simple bullet/numbered lists and bold/code formatting. */
function PlainFormattedText({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];
  let listOrdered = false;

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    const Tag = listOrdered ? "ol" : "ul";
    blocks.push(
      <Tag key={`list-${keyBase}`} className="aiw-msg-list">
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item.text)}</li>
        ))}
      </Tag>,
    );
    listItems = [];
  };

  lines.forEach((line, idx) => {
    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
    const orderedMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList(idx);
      listOrdered = false;
      listItems.push({ ordered: false, text: bulletMatch[1] });
    } else if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) flushList(idx);
      listOrdered = true;
      listItems.push({ ordered: true, text: orderedMatch[1] });
    } else {
      flushList(idx);
      if (line.trim()) {
        blocks.push(
          <p key={`p-${idx}`} className="aiw-msg-para">
            {renderInline(line)}
          </p>,
        );
      }
    }
  });
  flushList(lines.length);

  return <div className="aiw-msg-content">{blocks}</div>;
}

export function isPendingExpired(msg: ThreadMessage, nowMs = Date.now()): boolean {
  if (msg.status !== "PENDING") return false;
  const created = Date.parse(msg.createdAt);
  if (Number.isNaN(created)) return false;
  return nowMs - created > PENDING_TIMEOUT_MS;
}

export interface PromptChatProps {
  promptId: string | null;
  selectedThreadId: string | null;
  onSelectThread: (threadId: string | null) => void;
  currentPromptBody: string;
  readOnly?: boolean;
  onApplySuggestedPrompt: (suggested: string) => void;
}

export function PromptChat({
  promptId,
  selectedThreadId,
  onSelectThread,
  currentPromptBody,
  readOnly = false,
  onApplySuggestedPrompt,
}: PromptChatProps) {
  const t = text();
  const threadsQuery = useThreads(promptId);
  const threads = threadsQuery.data ?? [];

  const activeThreadId = useMemo(() => {
    if (selectedThreadId && threads.some((th) => th.id === selectedThreadId)) {
      return selectedThreadId;
    }
    return threads[0]?.id ?? null;
  }, [selectedThreadId, threads]);

  const threadQuery = useThread(activeThreadId);
  const askMutation = useAskQuestion(activeThreadId);
  const cancelMutation = useCancelQuestion(activeThreadId);
  const createThreadMutation = useCreateThread();

  const [draft, setDraft] = useState("");
  const [attachPrompt, setAttachPrompt] = useState(true);
  const [diffPrompt, setDiffPrompt] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const listRef = useRef<HTMLDivElement>(null);

  // Periodically check pending expiry (every 15s)
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const messages = threadQuery.data?.messages ?? [];

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, activeThreadId]);

  const findPreviousTeacherQuestion = (msgIndex: number): string => {
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i].role === "TEACHER") return messages[i].content;
    }
    return "";
  };

  const handleSend = () => {
    const content = draft.trim();
    if (!content || askMutation.isPending || !activeThreadId) return;
    setDraft("");
    askMutation.mutate({
      content,
      attachPrompt,
      promptDraft: attachPrompt ? currentPromptBody : undefined,
    });
  };

  const diffLines = useMemo(() => {
    if (diffPrompt === null) return [];
    return computeLineDiff(currentPromptBody, diffPrompt);
  }, [currentPromptBody, diffPrompt]);

  return (
    <aside className="aiw-chat" aria-label={t.title}>
      <div className="aiw-chat-header">
        <div className="aiw-chat-title-row">
          <Sparkles size={15} className="aiw-brand-icon" aria-hidden="true" />
          <h2 className="aiw-pane-title">{t.title}</h2>
        </div>
        <div className="aiw-chat-thread-bar">
          <select
            className="aiw-thread-select"
            aria-label={t.threadSelectLabel}
            value={activeThreadId ?? ""}
            onChange={(e) => onSelectThread(e.target.value || null)}
          >
            {threads.map((th) => (
              <option key={th.id} value={th.id}>
                {th.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="aiw-icon-btn"
            title={t.newThread}
            aria-label={t.newThread}
            disabled={!promptId || createThreadMutation.isPending}
            onClick={async () => {
              if (!promptId) return;
              const created = await createThreadMutation.mutateAsync({ promptId });
              onSelectThread(created.id);
            }}
          >
            <MessageSquarePlus size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={listRef} className="aiw-chat-messages" aria-live="polite" aria-relevant="additions text">
        {messages.length === 0 ? (
          <div className="aiw-chat-empty">{t.emptyMessages}</div>
        ) : (
          messages.map((msg, idx) => {
            const isTeacher = msg.role === "TEACHER";
            const expired = isPendingExpired(msg, nowTick);
            const effectiveStatus = expired ? "FAILED" : msg.status;

            return (
              <div
                key={msg.id}
                className={`aiw-msg-row ${isTeacher ? "is-teacher" : "is-ai"}`}
              >
                <div className={`aiw-msg-bubble ${isTeacher ? "is-teacher" : "is-ai"}`}>
                  <div className="aiw-msg-meta">
                    <span className="aiw-msg-author">{isTeacher ? t.teacherLabel : t.aiLabel}</span>
                    <span className="aiw-msg-time">{formatTime(msg.createdAt)}</span>
                  </div>

                  {effectiveStatus === "PENDING" && (
                    <div className="aiw-msg-pending">
                      <RefreshCw size={14} className="spin" aria-hidden="true" />
                      <span>{t.pendingText}</span>
                      <button
                        type="button"
                        className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate({ messageId: msg.id })}
                      >
                        <X size={13} aria-hidden="true" />
                        <span>{t.cancelPending}</span>
                      </button>
                    </div>
                  )}

                  {effectiveStatus === "FAILED" && (
                    <div className="aiw-msg-failed">
                      <div className="aiw-msg-failed-text">
                        <AlertCircle size={15} aria-hidden="true" />
                        <span>
                          {expired ? t.expiredPendingError : msg.errorMessage || t.defaultFailedError}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                        disabled={askMutation.isPending}
                        onClick={() => {
                          const prevQuestion = findPreviousTeacherQuestion(idx);
                          askMutation.mutate({
                            content: prevQuestion || t.retry,
                            attachPrompt,
                            promptDraft: attachPrompt ? currentPromptBody : undefined,
                            retryMessageId: msg.id,
                          });
                        }}
                      >
                        <RefreshCw size={13} aria-hidden="true" />
                        <span>{t.retry}</span>
                      </button>
                    </div>
                  )}

                  {effectiveStatus === "DONE" && (
                    <>
                      <PlainFormattedText content={msg.content} />
                      {msg.suggestedPrompt && (
                        <div className="aiw-suggestion-box">
                          <div className="aiw-suggestion-label">{t.suggestedPreviewLabel}</div>
                          <pre className="aiw-suggestion-pre">{msg.suggestedPrompt}</pre>
                          <div className="aiw-suggestion-actions">
                            <button
                              type="button"
                              className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                              onClick={() => setDiffPrompt(msg.suggestedPrompt ?? null)}
                            >
                              <GitCompareArrows size={14} aria-hidden="true" />
                              <span>{t.viewDiff}</span>
                            </button>
                            <button
                              type="button"
                              className="aiw-btn aiw-btn-primary aiw-btn-sm"
                              onClick={() => setDiffPrompt(msg.suggestedPrompt ?? null)}
                            >
                              <ArrowRight size={14} aria-hidden="true" />
                              <span>{t.insertToPrompt}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="aiw-chat-composer">
        <label className="aiw-attach-check">
          <input
            type="checkbox"
            checked={attachPrompt}
            onChange={(e) => setAttachPrompt(e.target.checked)}
          />
          <span>{t.attachPrompt}</span>
        </label>
        <textarea
          className="aiw-chat-input"
          rows={3}
          maxLength={MAX_CHAT_CHARS}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.composerPlaceholder}
          aria-label={t.composerPlaceholder}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        <div className="aiw-chat-composer-foot">
          <span className="aiw-char-counter">{t.charCount(draft.length)}</span>
          <button
            type="button"
            className="aiw-btn aiw-btn-primary aiw-btn-sm"
            disabled={!draft.trim() || askMutation.isPending || !activeThreadId}
            onClick={handleSend}
          >
            <Send size={14} aria-hidden="true" />
            <span>{askMutation.isPending ? t.sending : t.send}</span>
          </button>
        </div>
      </div>

      {diffPrompt !== null && (
        <Modal title={t.diffModalTitle} onClose={() => setDiffPrompt(null)}>
          <div className="aiw-modal-form">
            <p className="aiw-modal-desc">
              {readOnly ? t.readOnlyHint : t.diffNote}
            </p>
            <div className="aiw-diff-legend">
              <span className="aiw-diff-tag is-removed">− {t.diffBeforeLabel}</span>
              <span className="aiw-diff-tag is-added">+ {t.diffAfterLabel}</span>
            </div>
            <div className="aiw-diff-box" role="region" aria-label={t.diffModalTitle}>
              {diffLines.map((line, i) => (
                <div key={i} className={`aiw-diff-line is-${line.type}`}>
                  <span className="aiw-diff-sign">
                    {line.type === "added" ? "+" : line.type === "removed" ? "−" : " "}
                  </span>
                  <span className="aiw-diff-text">{line.text || " "}</span>
                </div>
              ))}
            </div>
            <div className="aiw-modal-actions">
              <button
                type="button"
                className="aiw-btn aiw-btn-secondary"
                onClick={() => setDiffPrompt(null)}
              >
                {t.cancel}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-primary"
                disabled={readOnly}
                onClick={() => {
                  onApplySuggestedPrompt(diffPrompt);
                  setDiffPrompt(null);
                }}
              >
                {t.confirmInsert}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </aside>
  );
}
