import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Coins,
  GitCompareArrows,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { isApiError } from "../../lib/api";
import { Modal } from "../../components/ui";
import { defineText, formatTime, getLocale } from "../../i18n";
import { CreditShortNotice } from "../classes/TeacherAiPanel";
import {
  failureText,
  isActiveStatus,
  messageDisplay,
  pickActiveThread,
  PROMPT_DRAFT_MAX,
  promptDraftFor,
  QUESTION_MAX,
  questionBefore,
  THREAD_TITLE_MAX,
  type ThreadMessage,
} from "./chat-view";
import type { RunCreditEstimate } from "./workspace-api";
import { computeLineDiff, isSystemPromptId } from "./workspace-body";
import {
  describeChatError,
  estimateQuestion,
  useAskQuestion,
  useCancelQuestion,
  useCreateThread,
  useDeleteAllThreads,
  useDeleteThread,
  useRenameThread,
  useThread,
  useThreads,
  type AskQuestionInput,
  type ChatErrorInfo,
} from "./workspace-hooks";

const text = defineText({
  vi: {
    title: "Hỏi đáp AI",
    threadSelectLabel: "Chọn cuộc hỏi đáp",
    newThreadOption: "Cuộc hỏi đáp mới",
    newThread: "Cuộc hỏi đáp mới",
    renameThread: "Đổi tên cuộc hỏi đáp",
    deleteThread: "Xoá cuộc hỏi đáp",
    deleteAll: "Xoá toàn bộ hỏi đáp",
    emptyNew: "Đặt câu hỏi để nhờ AI góp ý prompt. Câu hỏi đầu tiên sẽ mở một cuộc hỏi đáp mới cho lớp và bài học đang chọn.",
    emptyMessages: "Đặt câu hỏi để nhờ AI góp ý cải thiện prompt hiện tại.",
    loadingMessages: "Đang tải cuộc hỏi đáp…",
    needContext: "Chọn lớp và bài học ở thanh trên để bắt đầu hỏi đáp.",
    otherLesson: "Cuộc hỏi đáp này gắn với lớp hoặc bài học khác bài đang chọn; AI trả lời theo bài học lúc mở cuộc hỏi đáp.",
    teacherLabel: "Thầy cô",
    aiLabel: "Trợ lý AI",
    pendingText: "Đang tạo câu trả lời…",
    cancelPending: "Huỷ",
    retry: "Hỏi lại",
    viewDiff: "Xem khác biệt",
    insertToPrompt: "Chèn vào prompt",
    suggestedPreviewLabel: "Đề xuất prompt mới",
    attachPrompt: "Đính kèm prompt hiện tại",
    attachTruncated: `Chỉ ${PROMPT_DRAFT_MAX} ký tự đầu của prompt được gửi kèm.`,
    composerPlaceholder: "Hỏi AI cách chỉnh sửa prompt… (Enter để gửi, Shift+Enter xuống dòng)",
    charCount: (n: number) => `${n}/${QUESTION_MAX}`,
    send: "Gửi",
    sending: "Đang gửi…",
    confirmCredits: (credits: number, available: number) => `Câu hỏi này dùng khoảng ${credits} tín dụng · Số dư: ${available} tín dụng.`,
    confirmChanged: (credits: number) => `Mức tín dụng ước tính đã đổi thành ${credits}. Thầy cô kiểm tra rồi xác nhận lại.`,
    confirmSend: "Xác nhận gửi",
    diffModalTitle: "So sánh thay đổi",
    diffBeforeLabel: "Prompt hiện tại",
    diffAfterLabel: "Đề xuất từ AI",
    diffNote: "Chèn sẽ thay nội dung trong khung soạn và đánh dấu chưa lưu (không tự động lưu).",
    cancel: "Huỷ",
    confirmInsert: "Xác nhận chèn vào prompt",
    readOnlyHint: "Mẫu hệ thống chỉ đọc. Nhân bản prompt trước khi chèn gợi ý.",
    renameLabel: "Tên cuộc hỏi đáp",
    saveName: "Lưu tên",
    deleteTitle: "Xoá cuộc hỏi đáp?",
    deleteDesc: (title: string) =>
      `Xoá “${title}” cùng mọi tin nhắn. Câu trả lời đang chờ (nếu có) sẽ bị huỷ và hoàn tín dụng. Không thể hoàn tác.`,
    deleteConfirm: "Xoá cuộc hỏi đáp",
    deleteAllTitle: "Xoá toàn bộ hỏi đáp?",
    deleteAllDesc:
      "Xoá tất cả cuộc hỏi đáp của thầy cô, ở mọi prompt và mọi bài học. Câu trả lời đang chờ sẽ bị huỷ và hoàn tín dụng. Không thể hoàn tác.",
    deleteAllConfirm: "Xoá toàn bộ",
  },
  en: {
    title: "AI Q&A",
    threadSelectLabel: "Select conversation",
    newThreadOption: "New conversation",
    newThread: "New conversation",
    renameThread: "Rename conversation",
    deleteThread: "Delete conversation",
    deleteAll: "Delete all Q&A",
    emptyNew: "Ask AI for feedback on your prompt. The first question starts a new conversation for the selected class and lesson.",
    emptyMessages: "Ask AI how to refine or strengthen the current prompt.",
    loadingMessages: "Loading conversation…",
    needContext: "Choose a class and a lesson in the bar above to start asking.",
    otherLesson: "This conversation belongs to another class or lesson than the selected one; AI answers for the lesson it was started with.",
    teacherLabel: "Teacher",
    aiLabel: "AI Assistant",
    pendingText: "Generating answer…",
    cancelPending: "Cancel",
    retry: "Ask again",
    viewDiff: "View diff",
    insertToPrompt: "Insert into prompt",
    suggestedPreviewLabel: "Suggested prompt",
    attachPrompt: "Attach current prompt",
    attachTruncated: `Only the first ${PROMPT_DRAFT_MAX} characters of the prompt are attached.`,
    composerPlaceholder: "Ask AI how to improve this prompt… (Enter to send, Shift+Enter for newline)",
    charCount: (n: number) => `${n}/${QUESTION_MAX}`,
    send: "Send",
    sending: "Sending…",
    confirmCredits: (credits: number, available: number) => `This question uses about ${credits} credits · Balance: ${available} credits.`,
    confirmChanged: (credits: number) => `The estimated credits changed to ${credits}. Check them and confirm again.`,
    confirmSend: "Confirm and send",
    diffModalTitle: "Compare changes",
    diffBeforeLabel: "Current prompt",
    diffAfterLabel: "AI suggestion",
    diffNote: "Inserting replaces the editor text and marks the tab unsaved without saving automatically.",
    cancel: "Cancel",
    confirmInsert: "Confirm insert into prompt",
    readOnlyHint: "System template is read-only. Duplicate it first to apply suggestions.",
    renameLabel: "Conversation name",
    saveName: "Save name",
    deleteTitle: "Delete conversation?",
    deleteDesc: (title: string) =>
      `Delete “${title}” and all of its messages. An answer in progress is cancelled and its credits refunded. This cannot be undone.`,
    deleteConfirm: "Delete conversation",
    deleteAllTitle: "Delete all Q&A?",
    deleteAllDesc:
      "Delete all of your conversations, for every prompt and lesson. Answers in progress are cancelled and refunded. This cannot be undone.",
    deleteAllConfirm: "Delete all",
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

/** A question waiting for the teacher to confirm its credit estimate. */
type PendingConfirm = {
  input: AskQuestionInput;
  estimate: RunCreditEstimate;
  changed: boolean;
  /** The raw composer text it came from (cleared on success), or null for "Hỏi lại". */
  composerText: string | null;
};

export interface PromptChatProps {
  /** Active editor tab's prompt id (a system template id counts as "no prompt"). */
  promptId: string | null;
  /** Context bar: a new thread is bound to this class and lesson. */
  classId: string;
  lessonId: string;
  selectedThreadId: string | null;
  onSelectThread: (threadId: string | null) => void;
  currentPromptBody: string;
  readOnly?: boolean;
  onApplySuggestedPrompt: (suggested: string) => void;
}

export function PromptChat({
  promptId,
  classId,
  lessonId,
  selectedThreadId,
  onSelectThread,
  currentPromptBody,
  readOnly = false,
  onApplySuggestedPrompt,
}: PromptChatProps) {
  const t = text();
  const locale = getLocale() === "en" ? "en" : "vi";
  const ownPromptId = promptId && !isSystemPromptId(promptId) ? promptId : null;

  const threadsQuery = useThreads(ownPromptId);
  const threads = useMemo(() => threadsQuery.data ?? [], [threadsQuery.data]);
  /** "Cuộc hỏi đáp mới" chosen: no thread until the first question creates one. */
  const [forceNew, setForceNew] = useState(false);
  const activeThreadId = forceNew ? null : pickActiveThread(threads, selectedThreadId, classId, lessonId);
  const activeThread = threads.find((th) => th.id === activeThreadId) ?? null;
  const boundElsewhere = !!activeThread && (activeThread.classId !== classId || activeThread.lessonId !== lessonId);

  const threadQuery = useThread(activeThreadId);
  const askMutation = useAskQuestion();
  const cancelMutation = useCancelQuestion();
  const createThreadMutation = useCreateThread({ classId, lessonId, promptId: ownPromptId });
  const renameMutation = useRenameThread();
  const deleteMutation = useDeleteThread();
  const deleteAllMutation = useDeleteAllThreads();

  const [draft, setDraft] = useState("");
  const [attachPrompt, setAttachPrompt] = useState(true);
  const [diffPrompt, setDiffPrompt] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [preparing, setPreparing] = useState(false);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [sendError, setSendError] = useState<ChatErrorInfo | null>(null);
  const [actionError, setActionError] = useState<ChatErrorInfo | null>(null);
  const [renameValue, setRenameValue] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [modalError, setModalError] = useState<ChatErrorInfo | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Re-evaluate the 6-minute rule every 15 s.
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // A different class or lesson in the context bar starts from that lesson's threads again.
  const binding = `${classId}|${lessonId}`;
  const prevBinding = useRef(binding);
  useEffect(() => {
    const prev = prevBinding.current;
    prevBinding.current = binding;
    if (prev === binding) return;
    setForceNew(false);
    // Skip the first fill-in of the context bar (class or lesson still empty) so a ?thread= link survives the load.
    if (!prev.startsWith("|") && !prev.endsWith("|")) onSelectThread(null);
  }, [binding]);
  useEffect(() => {
    setForceNew(false);
  }, [ownPromptId]);
  useEffect(() => {
    setConfirm(null);
    setSendError(null);
    setActionError(null);
  }, [activeThreadId, ownPromptId]);

  // A thread deleted elsewhere: refresh the list and fall back to another thread.
  const threadGone = isApiError(threadQuery.error, "THREAD_NOT_FOUND");
  useEffect(() => {
    if (!threadGone) return;
    onSelectThread(null);
    void threadsQuery.refetch();
  }, [threadGone]);

  const messages: ThreadMessage[] = useMemo(() => threadQuery.data?.messages ?? [], [threadQuery.data]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, activeThreadId]);

  const busy = preparing || askMutation.isPending || createThreadMutation.isPending;
  const canCreate = Boolean(classId && lessonId);
  const canAsk = !threadsQuery.isPending && (activeThreadId ? true : canCreate);

  /** Select the reported range in the composer (offsets are in the trimmed question the server checked). */
  const highlightQuestion = (info: ChatErrorInfo | null, composerText: string | null) => {
    if (!info?.range || info.field !== "question" || composerText === null) return;
    const el = inputRef.current;
    if (!el || el.value !== composerText) return;
    const offset = composerText.length - composerText.trimStart().length;
    el.focus();
    el.setSelectionRange(info.range.start + offset, info.range.end + offset);
  };

  const ask = async (input: AskQuestionInput, composerText: string | null, pending: PendingConfirm | null) => {
    try {
      await askMutation.mutateAsync(input);
      if (composerText !== null) setDraft((current) => (current === composerText ? "" : current));
      setConfirm(null);
    } catch (error) {
      const info = describeChatError(error);
      // The server priced it differently: show its value and ask again (never resend by itself).
      if (info?.code === "AI_ESTIMATE_CHANGED") {
        try {
          const estimate =
            pending && info.credits !== undefined ? { ...pending.estimate, credits: info.credits } : await estimateQuestion(input.threadId);
          if (estimate.enabled) {
            setConfirm({ input: { ...input, confirmedCredits: estimate.credits }, estimate, changed: true, composerText });
            return;
          }
        } catch (estimateError) {
          setConfirm(null);
          setSendError(describeChatError(estimateError));
          return;
        }
      }
      setConfirm(null);
      setSendError(info);
      highlightQuestion(info, composerText);
    }
  };

  /** One question: create the thread if needed, estimate, confirm credits when they are on, then ask. */
  const submit = async (rawQuestion: string, composerText: string | null) => {
    const question = rawQuestion.trim();
    if (!question || busy) return;
    setSendError(null);
    setActionError(null);
    setConfirm(null);
    const promptDraft = promptDraftFor(attachPrompt, currentPromptBody);
    setPreparing(true);
    try {
      let threadId = activeThreadId;
      if (!threadId) {
        if (!canCreate) return;
        const created = await createThreadMutation.mutateAsync({});
        threadId = created.id;
        setForceNew(false);
        onSelectThread(created.id);
      }
      const estimate = await estimateQuestion(threadId);
      const input: AskQuestionInput = { threadId, question, promptDraft };
      if (estimate.enabled) {
        setConfirm({ input: { ...input, confirmedCredits: estimate.credits }, estimate, changed: false, composerText });
        return;
      }
      await ask(input, composerText, null);
    } catch (error) {
      setSendError(describeChatError(error));
    } finally {
      setPreparing(false);
    }
  };

  const handleSend = () => {
    if (!canAsk) return;
    void submit(draft, draft);
  };

  const handleRetry = async (msg: ThreadMessage, index: number) => {
    const question = questionBefore(messages, index);
    if (!question || !activeThreadId || busy) return;
    // A stuck answer still holds the one-at-a-time slot on the server: cancel it first (best effort).
    if (isActiveStatus(msg.status)) {
      try {
        await cancelMutation.mutateAsync({ threadId: activeThreadId, messageId: msg.id });
      } catch {
        // It may have ended meanwhile; asking again is still right.
      }
    }
    await submit(question, null);
  };

  const confirmShort = !!confirm && confirm.estimate.available < confirm.estimate.credits;

  const diffLines = useMemo(() => {
    if (diffPrompt === null) return [];
    return computeLineDiff(currentPromptBody, diffPrompt);
  }, [currentPromptBody, diffPrompt]);

  const closeModals = () => {
    setRenameValue(null);
    setDeleteOpen(false);
    setDeleteAllOpen(false);
    setModalError(null);
  };

  const emptyText = !activeThreadId
    ? canCreate
      ? t.emptyNew
      : t.needContext
    : threadQuery.isPending
      ? t.loadingMessages
      : t.emptyMessages;

  return (
    <aside className="aiw-chat" aria-label={t.title}>
      <div className="aiw-chat-header">
        <div className="aiw-chat-title-row">
          <Sparkles size={15} className="aiw-brand-icon" aria-hidden="true" />
          <h2 className="aiw-pane-title">{t.title}</h2>
          <button
            type="button"
            className="aiw-btn aiw-btn-secondary aiw-btn-sm aiw-chat-clear"
            disabled={deleteAllMutation.isPending}
            onClick={() => {
              setModalError(null);
              setDeleteAllOpen(true);
            }}
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>{t.deleteAll}</span>
          </button>
        </div>
        <div className="aiw-chat-thread-bar">
          <select
            className="aiw-thread-select"
            aria-label={t.threadSelectLabel}
            value={activeThreadId ?? ""}
            onChange={(e) => {
              const value = e.target.value;
              if (!value) {
                setForceNew(true);
                return;
              }
              setForceNew(false);
              onSelectThread(value);
            }}
          >
            <option value="">{t.newThreadOption}</option>
            {threads.map((th) => (
              <option key={th.id} value={th.id} title={th.lastMessagePreview ?? undefined}>
                {th.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="aiw-icon-btn"
            title={t.newThread}
            aria-label={t.newThread}
            disabled={!canCreate}
            onClick={() => {
              setForceNew(true);
              inputRef.current?.focus();
            }}
          >
            <MessageSquarePlus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="aiw-icon-btn"
            title={t.renameThread}
            aria-label={t.renameThread}
            disabled={!activeThread}
            onClick={() => {
              if (!activeThread) return;
              setModalError(null);
              setRenameValue(activeThread.title);
            }}
          >
            <Pencil size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="aiw-icon-btn"
            title={t.deleteThread}
            aria-label={t.deleteThread}
            disabled={!activeThread}
            onClick={() => {
              setModalError(null);
              setDeleteOpen(true);
            }}
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
        {boundElsewhere && <p className="aiw-muted-note">{t.otherLesson}</p>}
      </div>

      <div ref={listRef} className="aiw-chat-messages" aria-live="polite" aria-relevant="additions text">
        {threadsQuery.error && (
          <div className="aiw-notice is-error" role="alert">
            <span>{describeChatError(threadsQuery.error)?.message}</span>
          </div>
        )}
        {threadQuery.error && !threadGone && (
          <div className="aiw-notice is-error" role="alert">
            <span>{describeChatError(threadQuery.error)?.message}</span>
          </div>
        )}
        {messages.length === 0 ? (
          <div className="aiw-chat-empty">{emptyText}</div>
        ) : (
          messages.map((msg, idx) => {
            const display = messageDisplay(msg, nowTick);
            const isTeacher = display === "question";
            return (
              <div key={msg.id} className={`aiw-msg-row ${isTeacher ? "is-teacher" : "is-ai"}`}>
                <div className={`aiw-msg-bubble ${isTeacher ? "is-teacher" : "is-ai"}`}>
                  <div className="aiw-msg-meta">
                    <span className="aiw-msg-author">{isTeacher ? t.teacherLabel : t.aiLabel}</span>
                    <span className="aiw-msg-time">{formatTime(msg.createdAt)}</span>
                  </div>

                  {display === "question" && <PlainFormattedText content={msg.body} />}

                  {display === "pending" && (
                    <div className="aiw-msg-pending">
                      <RefreshCw size={14} className="spin" aria-hidden="true" />
                      <span>{t.pendingText}</span>
                      <button
                        type="button"
                        className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                        disabled={cancelMutation.isPending}
                        onClick={() => {
                          if (!activeThreadId) return;
                          setActionError(null);
                          cancelMutation.mutate(
                            { threadId: activeThreadId, messageId: msg.id },
                            { onError: (error) => setActionError(describeChatError(error)) },
                          );
                        }}
                      >
                        <X size={13} aria-hidden="true" />
                        <span>{t.cancelPending}</span>
                      </button>
                    </div>
                  )}

                  {(display === "failed" || display === "stuck" || display === "cancelled") && (
                    <div className="aiw-msg-failed">
                      <div className="aiw-msg-failed-text">
                        <AlertCircle size={15} aria-hidden="true" />
                        <span>{failureText(display, msg.failureCode, locale)}</span>
                      </div>
                      {questionBefore(messages, idx) && (
                        <button
                          type="button"
                          className="aiw-btn aiw-btn-secondary aiw-btn-sm"
                          disabled={busy || !canAsk}
                          onClick={() => void handleRetry(msg, idx)}
                        >
                          <RefreshCw size={13} aria-hidden="true" />
                          <span>{t.retry}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {display === "answer" && (
                    <>
                      <PlainFormattedText content={msg.body} />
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
        {actionError && (
          <div className="aiw-notice is-error" role="alert">
            <span>{actionError.message}</span>
          </div>
        )}
        {sendError && (
          <div className="aiw-notice is-error" role="alert">
            {sendError.short ? (
              <Suspense fallback={<span>{sendError.message}</span>}>
                <CreditShortNotice required={sendError.short.required} available={sendError.short.available} />
              </Suspense>
            ) : (
              <span>{sendError.message}</span>
            )}
          </div>
        )}
        {confirm && (
          <div className={`aiw-notice ${confirmShort ? "is-error" : "is-warning"}`} role="status">
            <span>
              <Coins size={14} aria-hidden="true" /> {t.confirmCredits(confirm.estimate.credits, confirm.estimate.available)}
              {confirmShort && (
                <>
                  {" "}
                  <Suspense fallback={null}>
                    <CreditShortNotice required={confirm.estimate.credits} available={confirm.estimate.available} />
                  </Suspense>
                </>
              )}
              {confirm.changed && <> {t.confirmChanged(confirm.estimate.credits)}</>}
            </span>
            <div className="aiw-notice-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary aiw-btn-sm" onClick={() => setConfirm(null)}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-primary aiw-btn-sm"
                disabled={confirmShort || askMutation.isPending}
                onClick={() => void ask(confirm.input, confirm.composerText, confirm)}
              >
                <Send size={13} aria-hidden="true" />
                <span>{askMutation.isPending ? t.sending : t.confirmSend}</span>
              </button>
            </div>
          </div>
        )}
        <label className="aiw-attach-check">
          <input type="checkbox" checked={attachPrompt} onChange={(e) => setAttachPrompt(e.target.checked)} />
          <span>{t.attachPrompt}</span>
        </label>
        {attachPrompt && currentPromptBody.length > PROMPT_DRAFT_MAX && <p className="aiw-muted-note">{t.attachTruncated}</p>}
        <textarea
          ref={inputRef}
          className="aiw-chat-input"
          rows={3}
          maxLength={QUESTION_MAX}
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
            disabled={!draft.trim() || busy || !canAsk}
            onClick={handleSend}
          >
            <Send size={14} aria-hidden="true" />
            <span>{busy ? t.sending : t.send}</span>
          </button>
        </div>
      </div>

      {diffPrompt !== null && (
        <Modal title={t.diffModalTitle} onClose={() => setDiffPrompt(null)}>
          <div className="aiw-modal-form">
            <p className="aiw-modal-desc">{readOnly ? t.readOnlyHint : t.diffNote}</p>
            <div className="aiw-diff-legend">
              <span className="aiw-diff-tag is-removed">− {t.diffBeforeLabel}</span>
              <span className="aiw-diff-tag is-added">+ {t.diffAfterLabel}</span>
            </div>
            <div className="aiw-diff-box" role="region" aria-label={t.diffModalTitle}>
              {diffLines.map((line, i) => (
                <div key={i} className={`aiw-diff-line is-${line.type}`}>
                  <span className="aiw-diff-sign">{line.type === "added" ? "+" : line.type === "removed" ? "−" : " "}</span>
                  <span className="aiw-diff-text">{line.text || " "}</span>
                </div>
              ))}
            </div>
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={() => setDiffPrompt(null)}>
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

      {renameValue !== null && activeThread && (
        <Modal title={t.renameThread} onClose={closeModals}>
          <form
            className="aiw-modal-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!renameValue.trim() || renameMutation.isPending) return;
              setModalError(null);
              try {
                await renameMutation.mutateAsync({ id: activeThread.id, title: renameValue });
                closeModals();
              } catch (error) {
                setModalError(describeChatError(error));
              }
            }}
          >
            <label className="aiw-field">
              <span>{t.renameLabel}</span>
              <input
                autoFocus
                type="text"
                required
                maxLength={THREAD_TITLE_MAX}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
              />
            </label>
            {modalError && (
              <div className="aiw-notice is-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{modalError.message}</span>
              </div>
            )}
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={closeModals}>
                {t.cancel}
              </button>
              <button type="submit" className="aiw-btn aiw-btn-primary" disabled={renameMutation.isPending || !renameValue.trim()}>
                {t.saveName}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteOpen && activeThread && (
        <Modal title={t.deleteTitle} onClose={closeModals}>
          <div className="aiw-modal-form">
            <p className="aiw-modal-desc">{t.deleteDesc(activeThread.title)}</p>
            {modalError && (
              <div className="aiw-notice is-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{modalError.message}</span>
              </div>
            )}
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={closeModals}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-danger"
                disabled={deleteMutation.isPending}
                onClick={async () => {
                  setModalError(null);
                  try {
                    await deleteMutation.mutateAsync({ id: activeThread.id });
                    onSelectThread(null);
                    closeModals();
                  } catch (error) {
                    setModalError(describeChatError(error));
                  }
                }}
              >
                {t.deleteConfirm}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {deleteAllOpen && (
        <Modal title={t.deleteAllTitle} onClose={closeModals}>
          <div className="aiw-modal-form">
            <p className="aiw-modal-desc">{t.deleteAllDesc}</p>
            {modalError && (
              <div className="aiw-notice is-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{modalError.message}</span>
              </div>
            )}
            <div className="aiw-modal-actions">
              <button type="button" className="aiw-btn aiw-btn-secondary" onClick={closeModals}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="aiw-btn aiw-btn-danger"
                disabled={deleteAllMutation.isPending}
                onClick={async () => {
                  setModalError(null);
                  try {
                    await deleteAllMutation.mutateAsync();
                    onSelectThread(null);
                    setForceNew(false);
                    closeModals();
                  } catch (error) {
                    setModalError(describeChatError(error));
                  }
                }}
              >
                {t.deleteAllConfirm}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </aside>
  );
}
