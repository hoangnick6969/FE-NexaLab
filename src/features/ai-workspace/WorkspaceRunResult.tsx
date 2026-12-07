import { Suspense } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, CheckCircle2, RefreshCw } from "lucide-react";
import { ErrorBox } from "../../components/ui";
import { defineText, formatDateTime } from "../../i18n";
import { AiJobCredits, AiReviewItem, MaterializeDialog, StatusBadge } from "../classes/TeacherAiPanel";
import { useAiJob, useAiReview } from "../classes/teacher-ai-hooks";
import { canMaterialize } from "../classes/teacher-ai-view";
import type { AiJobView } from "../classes/teacher-ai-api";
import { failureText as assessmentFailureText, type ExamDraftJob } from "../classes/exam-ai-view";
import type { LabJobView } from "../lab-challenge/lab-challenge-api";
import type { TabRun, WorkspaceLesson } from "./workspace-body";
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
    assessmentReady: (mcq: number, written: number, lab: number, points: string) =>
      `Đề nháp đã sẵn sàng: ${mcq} câu trắc nghiệm, ${written} câu tự luận${lab ? `, ${lab} câu Lab` : ""} · ${points} điểm.`,
    assessmentWhere: "Đề nháp chưa được lưu. Để đưa vào một đề kiểm tra, mở lớp > Tài nguyên lớp > tạo Đề kiểm tra và dùng “AI Gợi ý đề & biểu điểm”.",
    labReady: (n: number) => `AI đề xuất ${n} thử thách đã được hệ thống kiểm tra.`,
    labWhere: "Duyệt và áp dụng đề xuất trong trình soạn bài học (mục “Gợi ý thử thách bằng AI”, danh sách yêu cầu gần đây).",
    labFailed: "Không đề xuất được thử thách. Thử lại sau.",
    openClass: "Mở lớp",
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
      `Draft paper ready: ${mcq} multiple-choice, ${written} written${lab ? `, ${lab} Lab` : ""} · ${points} points.`,
    assessmentWhere: "The draft is not saved. To use it in a test, open the class > Class resources > create a Test and use the AI paper suggestion.",
    labReady: (n: number) => `The AI proposed ${n} challenges verified by the system.`,
    labWhere: "Review and apply a proposal in the lesson editor (AI challenge suggestions, recent requests).",
    labFailed: "No challenge could be proposed. Try again later.",
    openClass: "Open class",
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
      {data?.status === "SUCCEEDED" && run.purpose === "DRAFT_LAB_CHALLENGE" && <LabSummary job={data as unknown as LabJobView} />}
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
      <p className="tiny muted">
        {t.assessmentWhere} <Link to={`/classes/${encodeURIComponent(classId)}?tab=resources`}>{t.openClass}</Link>
      </p>
    </div>
  );
}

function LabSummary({ job }: { job: LabJobView }) {
  const t = text();
  const proposals = job.proposals ?? [];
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
      <p className="tiny muted">{t.labWhere}</p>
    </div>
  );
}
