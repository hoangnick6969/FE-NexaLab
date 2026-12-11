import { Suspense } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, CheckCircle2, Info, PencilRuler, RefreshCw } from "lucide-react";
import { ErrorBox } from "../../components/ui";
import { api, useAuth } from "../../lib/api";
import { defineText, formatDateTime } from "../../i18n";
import { AiJobCredits, AiReviewItem, MaterializeDialog, StatusBadge } from "../classes/TeacherAiPanel";
import { useAiJob, useAiReview } from "../classes/teacher-ai-hooks";
import { canMaterialize } from "../classes/teacher-ai-view";
import type { AiJobView } from "../classes/teacher-ai-api";
import { failureText as assessmentFailureText, type ExamDraftJob } from "../classes/exam-ai-view";
import type { LabJobView } from "../lab-challenge/lab-challenge-api";
import type { TabRun, WorkspaceLesson } from "./workspace-body";
import { examEditorLink, labLessonEditability, lessonEditorLink, type LessonEditability } from "./workspace-apply";
import "../classes/teacher-operations.css";
import "../classes/teacher-ai-studio.css";

const text = defineText({
  vi: {
    lastRunMeta: (lesson: string, at: string) => `Lần chạy gần nhất · ${lesson} · ${at}`,
    processing: "AI đang soạn nội dung. Kết quả tự cập nhật mỗi 2 giây.",
    stillProcessing: "Yêu cầu vẫn đang xử lý lâu hơn dự kiến. Thầy cô có thể kiểm tra lại sau.",
    checkAgain: "Kiểm tra lại",
    cancel: "Hủy yêu cầu",
    cancelled: "Yêu cầu đã bị hủy. Kết quả đến sau (nếu có) sẽ bị bỏ qua.",
    failed: (reason: string) => `Không tạo được bản nháp: ${reason}`,
    failureCodes: {
      PROVIDER_UNAVAILABLE: "Dịch vụ AI tạm thời không khả dụng",
      PROVIDER_TIMEOUT: "Dịch vụ AI phản hồi quá lâu",
      OUTPUT_SCHEMA_INVALID: "AI trả về dữ liệu không đúng định dạng",
      OUTPUT_VALIDATION_FAILED: "Không có mục nào đạt yêu cầu kiểm tra",
      LESSON_UNAVAILABLE: "Bài học không còn khả dụng",
      INTERNAL_ERROR: "Lỗi hệ thống",
    } as Record<string, string>,
    summary: (valid: number, requested: number, dropped: number) =>
      dropped > 0 ? `${valid}/${requested} mục hợp lệ, ${dropped} mục bị loại do không đạt kiểm tra` : `${valid}/${requested} mục hợp lệ`,
    stale: "Bài học đã thay đổi sau khi tạo yêu cầu này. Thầy cô vẫn có thể duyệt, nhưng hãy kiểm tra lại nội dung.",
    progress: (done: number, total: number) => `Đã quyết định ${done}/${total} mục`,
    keepAll: (n: number) => `Giữ tất cả ${n} mục chưa quyết định`,
    keepingAll: (n: number) => `Đang lưu ${n} mục…`,
    keepAllFailed: (failed: number, total: number) => `${failed}/${total} mục chưa lưu được nên đã hoàn tác; hãy bấm lại.`,
    materialize: "Tạo bản nháp tài nguyên",
    materializeHint: "Cần quyết định mọi mục và giữ ít nhất một mục.",
    done: (title: string) => `Đã tạo bản nháp “${title}” trong Tài nguyên lớp.`,
    alreadyDone: "Bản nháp đã được tạo từ yêu cầu này.",
    viewDraft: "Xem bản nháp",
    // totals are POINTS per section (server review.totals), not question counts.
    assessmentReady: (mcq: number, written: number, lab: number, points: string) =>
      `Đề nháp đã sẵn sàng · ${points} điểm: trắc nghiệm ${mcq} điểm, tự luận ${written} điểm${lab ? `, Lab ${lab} điểm` : ""}.`,
    assessmentWhere: "Đề nháp chưa được lưu. Trình soạn đề của lớp mở sẵn yêu cầu này: thầy cô xem lại, nạp vào đề rồi bấm Lưu nháp.",
    openExamEditor: "Mở trong trình soạn đề",
    labReady: (n: number) => `AI đề xuất ${n} thử thách đã được hệ thống kiểm tra.`,
    labWhere: "Trình soạn bài học mở sẵn yêu cầu này: thầy cô so sánh các đề xuất rồi áp dụng một đề xuất vào bài.",
    openLessonEditor: "Mở trong trình soạn bài học",
    checkingLesson: "Đang kiểm tra bài học…",
    lessonBlocked: {
      missing: "Bài học của yêu cầu này không có trong thư viện của thầy cô, nên không mở được trình soạn bài học.",
      not_owner: "Đề xuất chỉ áp dụng được vào bài học riêng của thầy cô. Hãy tạo bản sao bài này trong Thư viện bài học rồi gửi lại yêu cầu cho bản sao.",
      not_private: "Bài dùng chung không sửa trực tiếp. Hãy tạo bản riêng trong Thư viện bài học rồi gửi lại yêu cầu cho bản riêng.",
      not_draft: "Đề xuất chỉ áp dụng được vào bản nháp. Bài này đã xuất bản hoặc lưu trữ; hãy tạo bản sao rồi gửi lại yêu cầu cho bản sao.",
    } as Record<Exclude<LessonEditability, "editable">, string>,
    labFailed: "Không đề xuất được thử thách. Thử lại sau.",
    question: (n: number) => `Câu ${n}`,
    proposal: (n: number) => `Đề xuất ${n}`,
  },
  en: {
    lastRunMeta: (lesson: string, at: string) => `Latest run · ${lesson} · ${at}`,
    processing: "The AI is drafting. The result refreshes every 2 seconds.",
    stillProcessing: "The request is taking longer than expected. You can check again later.",
    checkAgain: "Check again",
    cancel: "Cancel request",
    cancelled: "The request was cancelled. Any late result is discarded.",
    failed: (reason: string) => `The draft could not be created: ${reason}`,
    failureCodes: {
      PROVIDER_UNAVAILABLE: "The AI service is temporarily unavailable",
      PROVIDER_TIMEOUT: "The AI service took too long",
      OUTPUT_SCHEMA_INVALID: "The AI returned data in the wrong format",
      OUTPUT_VALIDATION_FAILED: "No item passed the checks",
      LESSON_UNAVAILABLE: "The lesson is no longer available",
      INTERNAL_ERROR: "System error",
    } as Record<string, string>,
    summary: (valid: number, requested: number, dropped: number) =>
      dropped > 0 ? `${valid}/${requested} items valid, ${dropped} removed by the checks` : `${valid}/${requested} items valid`,
    stale: "The lesson changed after this request. You can still review, but check the content again.",
    progress: (done: number, total: number) => `${done}/${total} items decided`,
    keepAll: (n: number) => `Keep all ${n} undecided items`,
    keepingAll: (n: number) => `Saving ${n} items…`,
    keepAllFailed: (failed: number, total: number) => `${failed}/${total} items could not be saved and were rolled back; try again.`,
    materialize: "Create resource draft",
    materializeHint: "Decide every item and keep at least one.",
    done: (title: string) => `Draft “${title}” created in Class resources.`,
    alreadyDone: "A draft was already created from this request.",
    viewDraft: "View draft",
    assessmentReady: (mcq: number, written: number, lab: number, points: string) =>
      `Draft paper ready · ${points} points: multiple-choice ${mcq}, written ${written}${lab ? `, Lab ${lab}` : ""} points.`,
    assessmentWhere: "The draft is not saved. The class paper editor opens with this request: review it, load it into the paper and press Save draft.",
    openExamEditor: "Open in the paper editor",
    labReady: (n: number) => `The AI proposed ${n} challenges verified by the system.`,
    labWhere: "The lesson editor opens with this request: compare the proposals and apply one to the lesson.",
    openLessonEditor: "Open in the lesson editor",
    checkingLesson: "Checking the lesson…",
    lessonBlocked: {
      missing: "The lesson of this request is not in your library, so the lesson editor cannot open it.",
      not_owner: "Proposals only apply to your own lessons. Make a copy of this lesson in the Lesson library and send the request again for the copy.",
      not_private: "A shared lesson cannot be edited directly. Make a private copy in the Lesson library and send the request again for it.",
      not_draft: "Proposals only apply to drafts. This lesson is published or archived; make a copy and send the request again for the copy.",
    } as Record<Exclude<LessonEditability, "editable">, string>,
    labFailed: "No challenge could be proposed. Try again later.",
    question: (n: number) => `Question ${n}`,
    proposal: (n: number) => `Proposal ${n}`,
  },
});

const draftLink = (classId: string, resourceId: string) =>
  `/classes/${encodeURIComponent(classId)}?tab=resources&focus=${encodeURIComponent(resourceId)}`;

/**
 * "Kết quả" for the job last run from an editor tab. The job id comes from the tab (memory + sessionStorage), not the
 * Studio `?aiJob=` param. Polling and cancel reuse `useAiJob`; a GENERATE_RESOURCE job is reviewed here with the Studio
 * pieces (keep / edit / reject, keep all, materialize). Assessment and lab-challenge drafts are applied in their editors.
 */
export function WorkspaceRunResult({ run, lessons }: { run: TabRun; lessons: WorkspaceLesson[] }) {
  const t = text();
  const { job, data, active, stillProcessing, checkAgain, cancel } = useAiJob(run.classId, run.jobId);
  const lessonTitle = lessons.find((l) => l.id === run.lessonId)?.title ?? "—";

  return (
    <div className="aiw-run-result" aria-live="polite">
      <div className="aiw-result-placeholder">
        <div className={`aiw-result-status${data && !active ? " is-done" : ""}`}>
          {active ? <RefreshCw size={15} className="spin" aria-hidden="true" /> : <CheckCircle2 size={15} aria-hidden="true" />}
          <span>{t.lastRunMeta(lessonTitle, formatDateTime(run.ranAt))}</span>
          {data && <StatusBadge job={data as AiJobView} />}
        </div>
      </div>
      <ErrorBox error={job.error} />
      {data?.credits && (
        <Suspense fallback={null}>
          <AiJobCredits credits={data.credits} />
        </Suspense>
      )}

      {active && !stillProcessing && <p className="notice" role="status">{t.processing}</p>}
      {stillProcessing && (
        <div className="notice" role="status">
          {t.stillProcessing}{" "}
          <button type="button" className="secondary button-compact" onClick={checkAgain}>{t.checkAgain}</button>
        </div>
      )}
      {active && (
        <div className="button-row">
          <button type="button" className="danger-text" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{t.cancel}</button>
        </div>
      )}
      <ErrorBox error={cancel.error} />
      {data?.status === "CANCELLED" && <p className="notice">{t.cancelled}</p>}

      {data?.status === "FAILED" && (
        <p className="error" role="alert">
          {run.purpose === "GENERATE_ASSESSMENT"
            ? assessmentFailureText(data.failureCode)
            : run.purpose === "DRAFT_LAB_CHALLENGE"
              ? t.labFailed
              : t.failed(t.failureCodes[data.failureCode ?? "INTERNAL_ERROR"] ?? data.failureCode ?? "")}
        </p>
      )}

      {data?.status === "SUCCEEDED" && run.purpose === "GENERATE_RESOURCE" && <ResourceReview classId={run.classId} job={data} />}
      {data?.status === "SUCCEEDED" && run.purpose === "GENERATE_ASSESSMENT" && <AssessmentSummary classId={run.classId} job={data as unknown as ExamDraftJob} />}
      {data?.status === "SUCCEEDED" && run.purpose === "DRAFT_LAB_CHALLENGE" && <LabSummary run={run} job={data as unknown as LabJobView} />}
    </div>
  );
}

function ResourceReview({ classId, job }: { classId: string; job: AiJobView }) {
  const t = text();
  const { items, decided, kept, locked, dialog, setDialog, created, setCreated, undecided, keepingAll, keepAllFailure, keepAllUndecided, decideItem, materialize } =
    useAiReview(classId, job);
  return (
    <div className="teacher-ai-review">
      <p className="tiny">{t.summary(job.validCount ?? items.length, job.requestedCount, job.droppedCount ?? 0)}</p>
      {job.lessonChangedSinceGeneration && (
        <p className="notice warning-text" role="status"><AlertTriangle size={14} aria-hidden="true" /> {t.stale}</p>
      )}
      <p className="tiny" role="status"><b>{t.progress(decided, items.length)}</b></p>
      {!locked && (undecided.length > 0 || keepingAll !== null) && (
        <div className="button-row">
          <button type="button" className="secondary button-compact" disabled={keepingAll !== null} onClick={() => void keepAllUndecided()}>
            <Check size={14} aria-hidden="true" /> {keepingAll !== null ? t.keepingAll(keepingAll) : t.keepAll(undecided.length)}
          </button>
        </div>
      )}
      {keepAllFailure && (
        <div role="alert">
          <p className="tiny warning-text">{t.keepAllFailed(keepAllFailure.failed, keepAllFailure.total)}</p>
          <ErrorBox error={keepAllFailure.error} />
        </div>
      )}
      <div className="tai-studio-item-list">
        {items.map((item) => {
          const dec = item.decision?.decision;
          return (
            <div key={item.id} className={`tai-studio-item-card ${dec ? `decided-${dec.toLowerCase()}` : ""}`}>
              <AiReviewItem classId={classId} job={job} item={item} locked={locked} decideItem={decideItem} />
            </div>
          );
        })}
      </div>
      {created && (
        <p className="notice" role="status">
          {t.done(created.title)} <Link className="secondary button-compact" to={draftLink(classId, created.id)}>{t.viewDraft}</Link>
        </p>
      )}
      {locked && !created && job.materializedResourceId && (
        <p className="notice">
          {t.alreadyDone} <Link className="secondary button-compact" to={draftLink(classId, job.materializedResourceId)}>{t.viewDraft}</Link>
        </p>
      )}
      {!locked && (
        <div className="button-row">
          <button type="button" className="primary" disabled={!canMaterialize(job, items)} onClick={() => setDialog(true)}>{t.materialize}</button>
          {!canMaterialize(job, items) && <small className="tiny muted">{t.materializeHint}</small>}
        </div>
      )}
      {dialog && (
        <MaterializeDialog
          classId={classId}
          job={job}
          kept={kept}
          materialize={materialize}
          defaultTitle={`AI · ${formatDateTime(new Date().toISOString())}`}
          onClose={() => setDialog(false)}
          onDone={(resource) => {
            setDialog(false);
            setCreated(resource);
          }}
        />
      )}
    </div>
  );
}

function AssessmentSummary({ classId, job }: { classId: string; job: ExamDraftJob }) {
  const t = text();
  const payload = job.items?.[0]?.payload;
  const totals = payload?.review.totals;
  const content = payload?.content;
  return (
    <div className="aiw-result-content">
      {totals && <p className="tiny">{t.assessmentReady(totals.mcq, totals.written, totals.lab, totals.points.toLocaleString("vi-VN", { maximumFractionDigits: 2 }))}</p>}
      {content && (
        <div className="aiw-result-items">
          {[...content.questions, ...content.prompts].map((q, idx) => (
            <article key={idx} className="aiw-result-card">
              <div className="aiw-result-card-head">
                <strong>{t.question(idx + 1)}</strong>
                <span className="aiw-result-badge">{q.points.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</span>
              </div>
              <p>{q.prompt}</p>
            </article>
          ))}
        </div>
      )}
      <div className="aiw-open-editor">
        <Link className="primary aiw-open-editor-btn" to={examEditorLink(classId, job.id)}>
          <PencilRuler size={15} aria-hidden="true" /> {t.openExamEditor}
        </Link>
        <p className="tiny muted">{t.assessmentWhere}</p>
      </div>
    </div>
  );
}

/** Lesson rows of GET /lessons, under the same cache key as the lesson library (Lessons.tsx). */
type LessonRow = { id: string; authorId?: string | null; scope?: string | null; status?: string | null };

function LabSummary({ run, job }: { run: TabRun; job: LabJobView }) {
  const t = text();
  const proposals = job.proposals ?? [];
  const userId = useAuth((s) => s.user?.id);
  const lessons = useQuery({ queryKey: ["lessons"], queryFn: () => api<LessonRow[]>("/lessons") });
  const lessonId = job.lessonId ?? run.lessonId;
  // Unknown (list failed): offer the link anyway; the lesson editor states its own reason when it cannot apply.
  const editability: LessonEditability | null = lessons.data
    ? labLessonEditability(lessons.data.find((l) => l.id === lessonId), userId)
    : lessons.isError
      ? "editable"
      : null;
  return (
    <div className="aiw-result-content">
      <p className="tiny">{t.labReady(proposals.length)}</p>
      {proposals.length > 0 && (
        <div className="aiw-result-items">
          {proposals.map((p) => (
            <article key={p.id} className="aiw-result-card">
              <div className="aiw-result-card-head">
                <strong>{t.proposal(p.position + 1)}</strong>
              </div>
              <p>{p.objectivePreview ?? p.proposal.labId}</p>
            </article>
          ))}
        </div>
      )}
      {editability === null && <p className="tiny muted" role="status">{t.checkingLesson}</p>}
      {editability === "editable" && (
        <div className="aiw-open-editor">
          <Link className="primary aiw-open-editor-btn" to={lessonEditorLink(lessonId, job.classId ?? run.classId, job.id)}>
            <PencilRuler size={15} aria-hidden="true" /> {t.openLessonEditor}
          </Link>
          <p className="tiny muted">{t.labWhere}</p>
        </div>
      )}
      {editability && editability !== "editable" && (
        <p className="aiw-notice is-warning" role="status">
          <Info size={14} aria-hidden="true" /> <span>{t.lessonBlocked[editability]}</span>
        </p>
      )}
    </div>
  );
}
