import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useAuth } from "../../lib/api";
import { PageHeading } from "../../components/PageHeading";
import { Empty, ErrorBox, Field, Modal, useAction, verdictLabel } from "../../components/ui";
import { StudentProgress } from "./StudentProgress";
import { dateTime } from "../../lib/test-status";
import { defineText, formatDateTime } from "../../i18n";
import { HelpSeekingPanel } from "./HelpSeekingPanel";
import { ParentCompanionPanels } from "./ParentCompanionPanels";
import { ParentLabsSkeleton, ParentRowsSkeleton } from "./ParentSkeletons";
import "./parent.css";

const text = defineText({
  vi: {
    parentTitle: "Đồng hành cùng con",
    title: "Tiến độ học tập",
    description: "Mỗi lần thử đều là một bước tiến trong hành trình hiểu biết.",
    linked: "Học sinh đã liên kết",
    verifyEmail: "Gửi email xác minh",
    verifySent: "Đã gửi email xác minh. Mở liên kết trong email để hoàn tất.",
    emailVerified: "Email đã xác minh",
    emailNotVerified: "Email chưa xác minh",
    consent: "Chấp thuận theo dõi tiến độ",
    consentDone: "Đã chấp thuận theo dõi tiến độ",
    consentMissing: "Chưa chấp thuận theo dõi tiến độ",
    consentSaved: "Đã ghi nhận chấp thuận.",
    consentViewTerms: "Xem điều khoản",
    consentWithdraw: "Rút lại chấp thuận",
    consentWithdrawn: "Đã rút lại chấp thuận. Quyền xem tiến độ đã tạm dừng; dữ liệu học tập của con vẫn được giữ nguyên.",
    consentConfirmWithdraw: "Rút lại chấp thuận theo dõi tiến độ? Bạn sẽ tạm ngừng xem dữ liệu của con cho tới khi chấp thuận lại.",
    consentVersion: (v: string) => `Phiên bản: ${v}`,
    consentCheck: "Tôi đã đọc và đồng ý với các điều khoản theo dõi tiến độ học tập nêu trên.",
    consentSubmit: "Xác nhận chấp thuận",
    consentClose: "Đóng",
    consentLoading: "Đang tải điều khoản…",
    pendingTitle: "Liên kết đang chờ kích hoạt",
    pendingHint: "Liên kết được kích hoạt khi bạn đã xác minh email và chấp thuận theo dõi tiến độ.",
    linkedPending: "Đã nhận mã. Liên kết đang chờ: hãy xác minh email và chấp thuận theo dõi tiến độ.",
    linkedApproved: "Đã liên kết thành công.",
    unlinked: "Đã hủy liên kết.",
    confirmUnlink: (name: string) => `Hủy liên kết với ${name}? Bạn sẽ không còn xem được tiến độ của con.`,
    unlink: "Hủy liên kết",
    code: "Mã liên kết do giáo viên cấp",
    link: "Liên kết",
    linkScope: "Liên kết chỉ hiển thị tiến độ tổng hợp và hoạt động an toàn của con; không hiển thị đáp án, nội dung gợi ý hoặc trạng thái lab thô (chỉ số lần con xin gợi ý).",
    openClasses: "Mở lớp học để xem phân tích từng học sinh",
    openAdmin: "Mở quản trị để xem người dùng",
    overdueNotices: "Thông báo bài quá hạn",
    overdueSince: (date: string) => `Đã quá hạn ${date}`,
    extended: " (hạn đã được dời)",
    notSubmitted: "Con chưa nộp bài",
    overdue: "Quá hạn",
    markSeen: "Đã xem",
    loadingNotices: "Đang tải thông báo…",
    noOverdue: "Không có bài kiểm tra nào quá hạn.",
    parentNote: "Thông báo chỉ để phụ huynh nắm tình hình; quá hạn không tự bị chấm 0 điểm. Việc nộp bài và quyết định về bài trễ thuộc về học sinh và giáo viên.",
    completed: "Hoàn thành",
    inProgress: "Đang học",
    labs: { circuit: "Mạch điện", eye: "Mắt người", chemistry: "Phản ứng hóa học" } as Record<string, string>,
    scoreAttempts: (score: number, n: number) => `${score} điểm · ${n} lần thử`,
    highestHint: (level: number) => `Mức trợ giúp cao nhất: ${level}/4`,
    history: "Lịch sử học tập (Quiz & Thực hành)",
    filterAll: "Tất cả",
    filterQuiz: "Quiz lý thuyết",
    filterPractical: "Thực hành lab",
    kindQuiz: "Quiz",
    kindPractical: "Thực hành",
    quizPassed: "Đạt",
    quizNotPassed: "Chưa đạt",
    loadingHistory: "Đang tải lịch sử học tập…",
    labsTitle: (name?: string) => (name ? `Các bài thực hành của ${name}` : "Các bài thực hành"),
    points: "điểm",
    attemptsOf: (n: number) => `${n} lần thử`,
    time: "Thời gian",
    kind: "Loại",
    challenge: "Nội dung",
    result: "Kết quả",
    duration: "Chi tiết",
    seconds: (n: number) => `${n} giây`,
    noPractice: "Chưa có hoạt động học tập nào.",
    analysing: "Đang phân tích tiến độ học tập…",
    noData: "Chưa có dữ liệu tiến độ.",
    chooseStudent: "Chọn học sinh để xem tiến độ.",
  },
  en: {
    parentTitle: "Supporting your child",
    title: "Learning progress",
    description: "Every attempt is a step forward in understanding.",
    linked: "Linked students",
    verifyEmail: "Send verification email",
    verifySent: "Verification email sent. Open the link in it to finish.",
    emailVerified: "Email verified",
    emailNotVerified: "Email not verified",
    consent: "Consent to progress tracking",
    consentDone: "Progress tracking consented",
    consentMissing: "Progress tracking not consented",
    consentSaved: "Consent recorded.",
    consentViewTerms: "View terms",
    consentWithdraw: "Withdraw consent",
    consentWithdrawn: "Consent withdrawn. Progress access is paused while your child's learning data stays intact.",
    consentConfirmWithdraw: "Withdraw consent to progress tracking? Access to your child's progress will pause until you consent again.",
    consentVersion: (v: string) => `Version: ${v}`,
    consentCheck: "I have read and agree to the progress-tracking terms above.",
    consentSubmit: "Confirm consent",
    consentClose: "Close",
    consentLoading: "Loading terms…",
    pendingTitle: "Links waiting for activation",
    pendingHint: "A link activates once your email is verified and you have consented to progress tracking.",
    linkedPending: "Code accepted. The link is pending: verify your email and consent to progress tracking.",
    linkedApproved: "Linked successfully.",
    unlinked: "Link removed.",
    confirmUnlink: (name: string) => `Unlink ${name}? You will no longer see their progress.`,
    unlink: "Unlink",
    code: "Link code from the teacher",
    link: "Link",
    linkScope: "A link shows only summary progress and safe activity; never answers, hint text or raw lab state (only how often hints were asked).",
    openClasses: "Open a class to see each student's analysis",
    openAdmin: "Open administration to see users",
    overdueNotices: "Overdue work notices",
    overdueSince: (date: string) => `Overdue since ${date}`,
    extended: " (due date extended)",
    notSubmitted: "Not submitted yet",
    overdue: "Overdue",
    markSeen: "Mark as seen",
    loadingNotices: "Loading notices…",
    noOverdue: "No tests are overdue.",
    parentNote: "Notices keep parents informed; overdue work is not scored 0 automatically. Submitting and late decisions belong to the student and teacher.",
    completed: "Completed",
    inProgress: "In progress",
    labs: { circuit: "Circuit", eye: "Human eye", chemistry: "Chemical reaction" },
    scoreAttempts: (score: number, n: number) => `${score} points · ${n} ${n === 1 ? "attempt" : "attempts"}`,
    highestHint: (level: number) => `Highest help level: ${level}/4`,
    history: "Learning history (Quiz & Lab)",
    filterAll: "All",
    filterQuiz: "Theory quizzes",
    filterPractical: "Lab practice",
    kindQuiz: "Quiz",
    kindPractical: "Lab",
    quizPassed: "Passed",
    quizNotPassed: "Not passed",
    loadingHistory: "Loading learning history…",
    labsTitle: (name?: string) => (name ? `${name}'s practice labs` : "Practice labs"),
    points: "points",
    attemptsOf: (n: number) => `${n} ${n === 1 ? "attempt" : "attempts"}`,
    time: "Time",
    kind: "Type",
    challenge: "Activity",
    result: "Result",
    duration: "Detail",
    seconds: (n: number) => `${n} s`,
    noPractice: "No learning activity yet.",
    analysing: "Analysing learning progress…",
    noData: "No progress data yet.",
    chooseStudent: "Choose a student to see their progress.",
  },
});
const t = text();

export function ProgressPage() {
  const user = useAuth((s) => s.user)!;
  const [searchParams] = useSearchParams();
  const childParam = searchParams.get("child") ?? "";
  const [student, setStudent] = useState(
    user.role === "STUDENT" ? user.id : childParam,
  );
  useEffect(() => {
    if (user.role === "PARENT" && childParam) setStudent(childParam);
  }, [user.role, childParam]);
  const [historyFilter, setHistoryFilter] = useState<"ALL" | "QUIZ" | "PRACTICAL">("ALL");
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const children = useQuery({
    queryKey: ["children"],
    queryFn: () => api("/children"),
    enabled: user.role === "PARENT",
  });
  const q = useQuery({
    queryKey: ["progress", student],
    queryFn: () => api(user.role === "PARENT" ? "/children/" + student + "/progress" : "/progress/" + student),
    enabled: !!student && user.role !== "STUDENT",
  });
  const activity = useQuery<Array<{
    kind: "QUIZ" | "PRACTICAL";
    id: string;
    createdAt: string;
    lessonId?: string;
    lessonTitle?: string | null;
    score?: number;
    passed?: boolean;
    challengeId?: string;
    challengeTitle?: string;
    labTitle?: string | null;
    verdict?: string;
    durationMs?: number;
  }>>({
    queryKey: ["child-activity", student],
    queryFn: () => api("/children/" + student + "/activity?limit=30"),
    enabled: !!student && user.role === "PARENT",
  });
  const queryClient = useQueryClient();
  // Each notice is the stored notification the bell shows (acc-3), so marking it here clears it there too.
  const markSeen = useMutation({
    mutationFn: (id: string) => api(`/me/notifications/${id}/read`, "POST"),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["assignment-notices"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications-unread"] });
    },
  });
  const notices = useQuery<Array<{ id: string; assignmentId: string; title: string; className: string; dueAt: string; extended: boolean; readAt: string | null }>>({
    queryKey: ["assignment-notices", student],
    queryFn: () => api("/children/" + student + "/assignment-notices"),
    enabled: !!student && user.role === "PARENT",
  });
  // Activation prerequisites and pending links (C1 CAP-3); approved children come from /children.
  const linkStatus = useQuery<{ emailVerified: boolean; consent: boolean; pending: Array<{ studentId: string; fullName: string }> }>({
    queryKey: ["children-link-status"],
    queryFn: () => api("/children/link-status"),
    enabled: user.role === "PARENT",
  });
  const [notice, setNotice] = useState("");
  const link = useAction(async (code: string) => {
    const result = await api<{ status: string }>("/children/link", "POST", { code });
    setNotice(result.status === "approved" ? t.linkedApproved : t.linkedPending);
  });
  // The email counts as verified only after the parent opens the mailed one-time link.
  const verifyEmail = useAction(async () => {
    await api("/auth/email/verify/request", "POST");
    setNotice(t.verifySent);
  });
  const consentTerms = useQuery<{ purpose: string; version: string; contentHash: string; title?: string; note?: string; clauses?: string[] }>({
    queryKey: ["parent-consent-terms"],
    queryFn: () => api("/auth/consents/parent-child-progress"),
    enabled: user.role === "PARENT" && consentOpen,
  });
  const consent = useAction(async () => {
    const terms = consentTerms.data ?? await api<{ purpose: string; version: string; contentHash: string }>("/auth/consents/parent-child-progress");
    await api("/auth/consents", "POST", { purpose: terms.purpose, version: terms.version, contentHash: terms.contentHash });
    setConsentOpen(false);
    setConsentAccepted(false);
    setNotice(t.consentSaved);
  });
  const withdrawConsent = useAction(async () => {
    await api("/auth/consents/withdraw", "POST");
    setStudent("");
    setConsentOpen(false);
    setNotice(t.consentWithdrawn);
    void queryClient.invalidateQueries({ queryKey: ["children"] });
    void queryClient.invalidateQueries({ queryKey: ["children-link-status"] });
  });
  const unlink = useAction(async (id: string) => {
    await api("/children/" + id + "/link", "DELETE");
    // The unlinked child's data is no longer readable, so stop showing it.
    if (id === student) setStudent("");
    setNotice(t.unlinked);
  });
  const status = linkStatus.data;
  const parent = user.role === "PARENT";
  const activeChild = children.data?.find((c: any) => c.student.id === student)?.student;
  return (
    <>
      <PageHeading
        title={parent ? t.parentTitle : t.title}
        description={t.description}
      />
      {user.role === "STUDENT" ? (
        <StudentProgress />
      ) : ["TEACHER", "ADMIN"].includes(user.role) ? (
        <Empty>
          {user.role === "TEACHER" ? (
            <Link to="/classes">{t.openClasses}</Link>
          ) : (
            <Link to="/admin">{t.openAdmin}</Link>
          )}
        </Empty>
      ) : (
        <div className="pp-page">
          <section className="pp-section" aria-labelledby="parent-linked-title">
            <div className="pp-section-head"><h2 id="parent-linked-title">{t.linked}</h2></div>
            {!!children.data?.length && (
              <ul className="pp-picker">
                {children.data.map((c: any) => (
                  <li key={c.student.id} className={student === c.student.id ? "is-active" : ""}>
                    <button type="button" className="pp-pick" aria-pressed={student === c.student.id} onClick={() => setStudent(c.student.id)}>
                      {c.student.fullName}
                    </button>
                    <button
                      type="button"
                      className="pp-text-btn"
                      disabled={unlink.isPending}
                      onClick={() => window.confirm(t.confirmUnlink(c.student.fullName)) && unlink.mutate(c.student.id)}
                    >
                      {t.unlink}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {status && (
              <ul className="pp-checks">
                <li className={status.emailVerified ? "is-ok" : "is-todo"}>
                  <span>{status.emailVerified ? t.emailVerified : t.emailNotVerified}</span>
                  {!status.emailVerified && <button type="button" className="pp-text-btn" disabled={verifyEmail.isPending} onClick={() => verifyEmail.mutate(undefined)}>{t.verifyEmail}</button>}
                </li>
                <li className={status.consent ? "is-ok" : "is-todo"}>
                  <span>{status.consent ? t.consentDone : t.consentMissing}</span>
                  <div className="pp-check-actions">
                    <button
                      type="button"
                      className="pp-text-btn"
                      onClick={() => { setConsentAccepted(false); setConsentOpen(true); }}
                    >
                      {status.consent ? t.consentViewTerms : t.consent}
                    </button>
                    {status.consent && (
                      <button
                        type="button"
                        className="pp-text-btn is-danger"
                        disabled={withdrawConsent.isPending}
                        onClick={() => window.confirm(t.consentConfirmWithdraw) && withdrawConsent.mutate(undefined)}
                      >
                        {t.consentWithdraw}
                      </button>
                    )}
                  </div>
                </li>
              </ul>
            )}
            {status?.pending.length ? (
              <div>
                <h3 className="pp-sub">{t.pendingTitle}</h3>
                <ul className="pp-plain">
                  {status.pending.map((p) => (
                    <li key={p.studentId}>{p.fullName}</li>
                  ))}
                </ul>
                <p className="pp-note">{t.pendingHint}</p>
              </div>
            ) : null}
            <form
              className="pp-link-form"
              onSubmit={(e) => {
                e.preventDefault();
                link.mutate(String(new FormData(e.currentTarget).get("code")));
              }}
            >
              <Field label={t.code} name="code" required />
              <button className="primary pp-btn" disabled={link.isPending}>
                {t.link}
              </button>
            </form>
            <p className="pp-note">{t.linkScope}</p>
            {notice && <p className="notice" role="status">{notice}</p>}
            <ErrorBox error={link.error || verifyEmail.error || consent.error || withdrawConsent.error || unlink.error || children.error || linkStatus.error} />
          </section>

          {consentOpen && (
            <Modal
              title={consentTerms.data?.title ?? t.consent}
              onClose={() => setConsentOpen(false)}
            >
              <div className="pp-consent-body">
                {consentTerms.isLoading ? (
                  <p className="pp-note">{t.consentLoading}</p>
                ) : consentTerms.data ? (
                  <>
                    <p className="pp-note">{t.consentVersion(consentTerms.data.version)}</p>
                    {!!consentTerms.data.clauses?.length && (
                      <ul className="pp-consent-list">
                        {consentTerms.data.clauses.map((clause, idx) => (
                          <li key={idx}>{clause}</li>
                        ))}
                      </ul>
                    )}
                    {consentTerms.data.note && <p className="pp-note">{consentTerms.data.note}</p>}
                  </>
                ) : null}
                <ErrorBox error={consentTerms.error || consent.error || withdrawConsent.error} />
                {!status?.consent ? (
                  <>
                    <label className="pp-consent-check">
                      <input
                        type="checkbox"
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                      />
                      <span>{t.consentCheck}</span>
                    </label>
                    <div className="pp-consent-actions">
                      <button
                        type="button"
                        className="primary pp-btn"
                        disabled={!consentAccepted || consent.isPending || consentTerms.isLoading}
                        onClick={() => consent.mutate(undefined)}
                      >
                        {t.consentSubmit}
                      </button>
                      <button type="button" className="secondary pp-btn" onClick={() => setConsentOpen(false)}>
                        {t.consentClose}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="pp-consent-actions">
                    <button
                      type="button"
                      className="secondary pp-btn"
                      onClick={() => setConsentOpen(false)}
                    >
                      {t.consentClose}
                    </button>
                    <button
                      type="button"
                      className="pp-text-btn is-danger"
                      disabled={withdrawConsent.isPending}
                      onClick={() => window.confirm(t.consentConfirmWithdraw) && withdrawConsent.mutate(undefined)}
                    >
                      {t.consentWithdraw}
                    </button>
                  </div>
                )}
              </div>
            </Modal>
          )}

          <ErrorBox error={q.error} />
          {student && (
            <section className="pp-section" aria-labelledby="parent-notices-title">
              <div className="pp-section-head"><h2 id="parent-notices-title">{t.overdueNotices}</h2></div>
              <ErrorBox error={notices.error} />
              {notices.data?.length ? (
                <div className="pp-rows">
                  {notices.data.map((notice) => (
                    <div className="pp-row" key={notice.id}>
                      <div>
                        <b>{notice.title}</b>
                        <small>
                          {notice.className}, {t.overdueSince(dateTime(notice.dueAt))}
                          {notice.extended ? t.extended : ""}. {t.notSubmitted}
                        </small>
                      </div>
                      <div className="pp-row-end">
                        <span className="pp-row-state">{t.overdue}</span>
                        {!notice.readAt && (
                          <button type="button" className="pp-text-btn" disabled={markSeen.isPending} onClick={() => markSeen.mutate(notice.id)}>
                            {t.markSeen}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : notices.isLoading ? (
                <ParentRowsSkeleton label={t.loadingNotices} />
              ) : (
                <Empty>{t.noOverdue}</Empty>
              )}
              <p className="pp-note">{t.parentNote}</p>
            </section>
          )}
          {student && <HelpSeekingPanel key={student} studentId={student} />}
          {student && <ParentCompanionPanels key={`companion-${student}`} studentId={student} />}
          {q.data ? (
            <>
              <section className="pp-section" aria-labelledby="parent-labs-title">
                <div className="pp-section-head"><h2 id="parent-labs-title">{t.labsTitle(activeChild?.fullName)}</h2></div>
                <div className="pp-labs">
                  {q.data.progress.map((p: any) => (
                    <article className="pp-lab" key={p.contentId}>
                      <h3>{t.labs[p.contentId as string] ?? p.labTitle ?? p.contentId}</h3>
                      <span className={`pp-lab-state ${p.status === "completed" ? "is-done" : "is-doing"}`}>
                        {p.status === "completed" ? t.completed : t.inProgress}
                      </span>
                      <p className="pp-lab-score nx-reading"><span className="nx-value">{Math.round(p.score)}</span><span className="nx-unit">{t.points}</span></p>
                      <div className="progress-track" role="progressbar" aria-valuenow={Math.round(p.score)} aria-valuemin={0} aria-valuemax={100}>
                        <i style={{ width: p.score + "%" }} />
                      </div>
                      <small>{t.attemptsOf(p.attemptsCount)}. {t.highestHint(p.lastHintLevel ?? 0)}</small>
                    </article>
                  ))}
                </div>
              </section>
              <section className="pp-section" aria-labelledby="parent-history-title">
                <div className="pp-section-head pp-section-head-row">
                  <h2 id="parent-history-title">{t.history}</h2>
                  <div className="pp-filter-group" role="tablist" aria-label={t.history}>
                    {([
                      ["ALL", t.filterAll],
                      ["QUIZ", t.filterQuiz],
                      ["PRACTICAL", t.filterPractical],
                    ] as const).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={historyFilter === value}
                        className={`pp-filter-btn ${historyFilter === value ? "is-active" : ""}`}
                        onClick={() => setHistoryFilter(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <ErrorBox error={activity.error} />
                {(() => {
                  const rows = (activity.data ?? []).filter((item) => historyFilter === "ALL" || item.kind === historyFilter);
                  if (activity.isLoading) return <ParentRowsSkeleton label={t.loadingHistory} rows={3} />;
                  if (!rows.length) return <Empty>{t.noPractice}</Empty>;
                  return (
                    <div className="pp-table-wrap">
                      <table className="pp-table">
                        <thead>
                          <tr>
                            <th>{t.time}</th>
                            <th>{t.kind}</th>
                            <th>{t.challenge}</th>
                            <th>{t.result}</th>
                            <th>{t.duration}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((a) => (
                            <tr key={`${a.kind}-${a.id}`}>
                              <td>{formatDateTime(a.createdAt)}</td>
                              <td>{a.kind === "QUIZ" ? t.kindQuiz : t.kindPractical}</td>
                              <td>
                                {a.kind === "QUIZ" ? (
                                  <b>{a.lessonTitle ?? a.lessonId ?? t.kindQuiz}</b>
                                ) : (
                                  <>
                                    <b>{a.challengeTitle ?? a.challengeId}</b>
                                    {a.labTitle && <small className="pp-cell-sub">{a.labTitle}</small>}
                                  </>
                                )}
                              </td>
                              <td>
                                {a.kind === "QUIZ" ? (
                                  <span className={`pp-result ${a.passed ? "is-passed" : "is-failed"}`}>
                                    {a.passed ? t.quizPassed : t.quizNotPassed}
                                  </span>
                                ) : (
                                  <span className={`pp-result ${a.verdict === "passed" ? "is-passed" : a.verdict === "partial" ? "is-partial" : "is-failed"}`}>
                                    {verdictLabel(a.verdict ?? "failed")}
                                  </span>
                                )}
                              </td>
                              <td>
                                {a.kind === "QUIZ"
                                  ? `${Math.round(a.score ?? 0)} ${t.points}`
                                  : t.seconds(Math.round((a.durationMs ?? 0) / 1000))}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </section>
            </>
          ) : q.isLoading && student ? (
            <ParentLabsSkeleton label={t.analysing} />
          ) : (
            <Empty>
              {student ? t.noData : t.chooseStudent}
            </Empty>
          )}
        </div>
      )}
    </>
  );
}
