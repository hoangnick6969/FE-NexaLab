import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Empty, ErrorBox } from "../../components/ui";
import { ParentRowsSkeleton } from "./ParentSkeletons";
import { defineText, formatDateTime } from "../../i18n";

export type UnderstandingLevel = "solid" | "developing" | "needs_support" | "new";
export type UnderstandingTrend = "improving" | "steady" | "struggling" | null;

export type LabUnderstandingRow = {
  labId: string;
  labTitle: string;
  status: string;
  score: number;
  attemptsCount: number;
  lastHintLevel: number;
  passedCount: number;
  partialCount: number;
  failedCount: number;
  passRate: number | null;
  avgDurationSec: number | null;
  helpTotal: number;
  highHelpCount: number;
  reflections: number;
  understandingLevel: UnderstandingLevel;
  trend: UnderstandingTrend;
  lastActivityAt: string | null;
};

export type CompanionSummary = {
  understanding: {
    totalLabs: number;
    completedLabs: number;
    totalAttempts: number;
    passedAttempts: number;
    partialAttempts: number;
    failedAttempts: number;
    overallPassRate: number | null;
    totalHints: number;
    highHelpCount: number;
    reflections: number;
    quizAttempts: number;
    quizPassed: number;
    lastActivityAt: string | null;
    overallLevel: UnderstandingLevel;
    labs: LabUnderstandingRow[];
  };
  teacherSupport: {
    totals: {
      classesCount: number;
      publishedResources: number;
      assignedTasks: number;
      feedbackCount: number;
      avgResponseHours: number | null;
      insightsAcknowledged: number;
      gateOverridesActive: number;
      deadlineExtensions: number;
      guardianVerifiedClasses: number;
      lastTeacherActionAt: string | null;
    };
    classes: Array<{
      classId: string;
      className: string;
      grade: number;
      teacherName: string;
      publishedResources: number;
      assignedTasks: number;
      guardianVerified: boolean;
      writtenGradedCount: number;
      exploreReviewedCount: number;
      labAdditionalGradedCount: number;
      feedbackCount: number;
      avgResponseHours: number | null;
      insightsAcknowledged: number;
      gateOverridesActive: number;
      deadlineExtensions: number;
      lastTeacherActionAt: string | null;
    }>;
  };
};

const text = defineText({
  vi: {
    understandingTitle: "Mức độ hiểu bài lab của con",
    understandingDesc: "Tổng hợp từ kết quả thử thách, tỉ lệ vượt qua và mức độ cần gợi ý của con.",
    loadingUnderstanding: "Đang tổng hợp mức độ hiểu bài lab…",
    noUnderstanding: "Con chưa có dữ liệu thực hành bài lab nào.",
    overallLevel: "Mức hiểu tổng quan",
    passRate: "Tỉ lệ vượt qua",
    quizSummary: "Quiz lý thuyết",
    selfReflection: "Suy ngẫm & gợi ý",
    levels: {
      solid: "Nắm vững",
      developing: "Đang tiến bộ",
      needs_support: "Cần hỗ trợ thêm",
      new: "Chưa bắt đầu",
    } as Record<UnderstandingLevel, string>,
    trends: {
      improving: "Đang tốt lên",
      steady: "Ổn định",
      struggling: "Còn vướng",
    },
    colLab: "Bài lab",
    colUnderstanding: "Mức độ hiểu",
    colAttempts: "Kết quả thử",
    colHelp: "Trợ giúp",
    colDuration: "TB / lượt",
    passDetail: (passed: number, total: number) => `${passed}/${total} lượt đạt`,
    quizDetail: (passed: number, total: number) => `${passed}/${total} đạt`,
    hintDetail: (hints: number, reflections: number) => `${hints} gợi ý · ${reflections} suy ngẫm`,
    highHelpDetail: (total: number, high: number) => (high > 0 ? `${total} lần (${high} mức 3–4)` : `${total} lần`),
    seconds: (s: number) => `${s} giây`,
    noneShort: "—",
    understandingNote: "Mức độ hiểu được ước lượng từ tỉ lệ đạt qua các lần thử và mức gợi ý con cần; không hiển thị đáp án hay nội dung hội thoại.",
    teacherTitle: "Bảng theo dõi đồng hành của giáo viên",
    teacherDesc: "Số liệu khách quan về hoạt động giảng dạy, chấm bài và hỗ trợ lớp học của giáo viên phụ trách.",
    loadingTeacher: "Đang tải số liệu đồng hành của giáo viên…",
    noTeacher: "Con chưa được ghi danh vào lớp học đang hoạt động nào.",
    classesCount: "Lớp đang học",
    feedbackCount: "Bài đã chấm / nhận xét",
    avgResponse: "Thời gian phản hồi TB",
    supportActions: "Lượt theo sát & hỗ trợ",
    colClassTeacher: "Lớp & Giáo viên",
    colMaterials: "Học liệu & bài giao",
    colFeedback: "Chấm & nhận xét",
    colResponse: "Phản hồi TB",
    colFollowUp: "Theo sát & hỗ trợ",
    colVerify: "Phối hợp PH",
    grade: (g: number) => `Khối ${g}`,
    materialsDetail: (res: number, tasks: number) => `${res} học liệu · ${tasks} bài giao`,
    feedbackDetail: (w: number, ex: number, lab: number) => {
      const parts: string[] = [];
      if (w > 0) parts.push(`${w} tự luận`);
      if (ex > 0) parts.push(`${ex} khám phá`);
      if (lab > 0) parts.push(`${lab} lab bổ sung`);
      return parts.length ? parts.join(", ") : "Chưa có bài nộp";
    },
    followUpDetail: (acks: number, overrides: number, ext: number) =>
      `${acks} ghi nhận · ${overrides} mở hỗ trợ · ${ext} gia hạn`,
    verified: "Đã xác minh",
    notVerified: "Chưa cấp mã",
    lastAction: (dt: string) => `Cập nhật: ${formatDateTime(dt)}`,
    hours: (h: number) => (h < 24 ? `${h} giờ` : `${Math.round((h / 24) * 10) / 10} ngày`),
    teacherNote: "Bảng chỉ ghi nhận hoạt động thực tế của giáo viên trên hệ thống (phát hành học liệu, chấm nhận xét, ghi nhận khó khăn, mở khóa/gia hạn) để phụ huynh quan sát; không phải điểm đánh giá hay xếp hạng.",
  },
  en: {
    understandingTitle: "How well your child understands the labs",
    understandingDesc: "Summarized from challenge outcomes, pass rate, and hint levels needed.",
    loadingUnderstanding: "Summarizing lab understanding…",
    noUnderstanding: "Your child has no lab practice records yet.",
    overallLevel: "Overall understanding",
    passRate: "Pass rate",
    quizSummary: "Theory quizzes",
    selfReflection: "Reflections & hints",
    levels: {
      solid: "Solid",
      developing: "Developing",
      needs_support: "Needs support",
      new: "Not started",
    } as Record<UnderstandingLevel, string>,
    trends: {
      improving: "Improving",
      steady: "Steady",
      struggling: "Struggling",
    },
    colLab: "Lab",
    colUnderstanding: "Understanding",
    colAttempts: "Attempts",
    colHelp: "Help asked",
    colDuration: "Avg / try",
    passDetail: (passed: number, total: number) => `${passed}/${total} passed`,
    quizDetail: (passed: number, total: number) => `${passed}/${total} passed`,
    hintDetail: (hints: number, reflections: number) => `${hints} hints · ${reflections} reflections`,
    highHelpDetail: (total: number, high: number) => (high > 0 ? `${total} (${high} level 3–4)` : `${total}`),
    seconds: (s: number) => `${s} s`,
    noneShort: "—",
    understandingNote: "Estimated from attempt pass rates and hint levels needed; never exposes answers or hint text.",
    teacherTitle: "Teacher support & engagement metrics",
    teacherDesc: "Objective activity signals from your child's teachers: materials, grading, and support actions.",
    loadingTeacher: "Loading teacher support metrics…",
    noTeacher: "Your child is not enrolled in an active class yet.",
    classesCount: "Active classes",
    feedbackCount: "Graded / reviewed",
    avgResponse: "Avg response time",
    supportActions: "Follow-up actions",
    colClassTeacher: "Class & Teacher",
    colMaterials: "Materials & tasks",
    colFeedback: "Feedback",
    colResponse: "Avg response",
    colFollowUp: "Support actions",
    colVerify: "Parent link",
    grade: (g: number) => `Grade ${g}`,
    materialsDetail: (res: number, tasks: number) => `${res} materials · ${tasks} tasks`,
    feedbackDetail: (w: number, ex: number, lab: number) => {
      const parts: string[] = [];
      if (w > 0) parts.push(`${w} written`);
      if (ex > 0) parts.push(`${ex} explore`);
      if (lab > 0) parts.push(`${lab} lab`);
      return parts.length ? parts.join(", ") : "No submissions yet";
    },
    followUpDetail: (acks: number, overrides: number, ext: number) =>
      `${acks} acks · ${overrides} unlocks · ${ext} extensions`,
    verified: "Verified",
    notVerified: "No code yet",
    lastAction: (dt: string) => `Updated: ${formatDateTime(dt)}`,
    hours: (h: number) => (h < 24 ? `${h} h` : `${Math.round((h / 24) * 10) / 10} d`),
    teacherNote: "Shows objective teacher activity recorded in the system (published materials, graded feedback, acknowledged insights, unlocks/extensions) for parent visibility; never a subjective rating.",
  },
});

export function ParentCompanionPanels({ studentId }: { studentId: string }) {
  const t = text();
  const q = useQuery<CompanionSummary>({
    queryKey: ["companion-summary", studentId],
    queryFn: () => api("/children/" + encodeURIComponent(studentId) + "/companion-summary"),
  });

  const u = q.data?.understanding;
  const ts = q.data?.teacherSupport;

  return (
    <>
      <section className="pp-section" aria-labelledby="parent-understanding-title" data-testid="lab-understanding">
        <div className="pp-section-head">
          <h2 id="parent-understanding-title">{t.understandingTitle}</h2>
          <p>{t.understandingDesc}</p>
        </div>
        <ErrorBox error={q.error} />
        {q.isLoading ? (
          <ParentRowsSkeleton label={t.loadingUnderstanding} rows={3} />
        ) : u && (u.labs.length > 0 || u.quizAttempts > 0) ? (
          <>
            <dl className="pp-readings pp-readings-4">
              <div className={u.overallLevel === "needs_support" ? "is-signal" : ""}>
                <dt>{t.overallLevel}</dt>
                <dd className="pp-dd-text">{t.levels[u.overallLevel]}</dd>
              </div>
              <div>
                <dt>{t.passRate}</dt>
                <dd>
                  {u.overallPassRate !== null ? `${u.overallPassRate}%` : t.noneShort}
                  <small className="pp-dd-sub">{t.passDetail(u.passedAttempts, u.totalAttempts)}</small>
                </dd>
              </div>
              <div>
                <dt>{t.quizSummary}</dt>
                <dd>
                  {u.quizAttempts > 0 ? t.quizDetail(u.quizPassed, u.quizAttempts) : t.noneShort}
                </dd>
              </div>
              <div>
                <dt>{t.selfReflection}</dt>
                <dd>
                  {u.totalHints + u.reflections}
                  <small className="pp-dd-sub">{t.hintDetail(u.totalHints, u.reflections)}</small>
                </dd>
              </div>
            </dl>

            {u.labs.length > 0 && (
              <div className="pp-table-wrap">
                <table className="pp-table">
                  <thead>
                    <tr>
                      <th>{t.colLab}</th>
                      <th>{t.colUnderstanding}</th>
                      <th>{t.colAttempts}</th>
                      <th>{t.colHelp}</th>
                      <th>{t.colDuration}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {u.labs.map((lab) => (
                      <tr key={lab.labId}>
                        <td>
                          <b>{lab.labTitle}</b>
                          {lab.lastActivityAt && <small className="pp-cell-sub">{formatDateTime(lab.lastActivityAt)}</small>}
                        </td>
                        <td>
                          <span className={`pp-result ${lab.understandingLevel === "solid" ? "is-passed" : lab.understandingLevel === "needs_support" ? "is-failed" : "is-partial"}`}>
                            {t.levels[lab.understandingLevel]}
                          </span>
                          {lab.trend && <small className="pp-cell-sub">{t.trends[lab.trend]}</small>}
                        </td>
                        <td>
                          {lab.passRate !== null ? `${lab.passRate}% (${lab.passedCount}/${lab.passedCount + lab.partialCount + lab.failedCount})` : `${lab.attemptsCount} lượt`}
                        </td>
                        <td>{t.highHelpDetail(lab.helpTotal, lab.highHelpCount)}</td>
                        <td>{lab.avgDurationSec !== null ? t.seconds(lab.avgDurationSec) : t.noneShort}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          !q.error && <Empty>{t.noUnderstanding}</Empty>
        )}
        <p className="pp-note">{t.understandingNote}</p>
      </section>

      <section className="pp-section" aria-labelledby="parent-teacher-support-title" data-testid="teacher-support">
        <div className="pp-section-head">
          <h2 id="parent-teacher-support-title">{t.teacherTitle}</h2>
          <p>{t.teacherDesc}</p>
        </div>
        {q.isLoading ? (
          <ParentRowsSkeleton label={t.loadingTeacher} rows={2} />
        ) : ts && ts.classes.length > 0 ? (
          <>
            <dl className="pp-readings pp-readings-4">
              <div>
                <dt>{t.classesCount}</dt>
                <dd>{ts.totals.classesCount}</dd>
              </div>
              <div>
                <dt>{t.feedbackCount}</dt>
                <dd>{ts.totals.feedbackCount}</dd>
              </div>
              <div>
                <dt>{t.avgResponse}</dt>
                <dd>{ts.totals.avgResponseHours !== null ? t.hours(ts.totals.avgResponseHours) : t.noneShort}</dd>
              </div>
              <div>
                <dt>{t.supportActions}</dt>
                <dd>{ts.totals.insightsAcknowledged + ts.totals.gateOverridesActive + ts.totals.deadlineExtensions}</dd>
              </div>
            </dl>

            <div className="pp-table-wrap">
              <table className="pp-table">
                <thead>
                  <tr>
                    <th>{t.colClassTeacher}</th>
                    <th>{t.colMaterials}</th>
                    <th>{t.colFeedback}</th>
                    <th>{t.colResponse}</th>
                    <th>{t.colFollowUp}</th>
                    <th>{t.colVerify}</th>
                  </tr>
                </thead>
                <tbody>
                  {ts.classes.map((c) => (
                    <tr key={c.classId}>
                      <td>
                        <b>{c.teacherName}</b>
                        <small className="pp-cell-sub">{c.className} · {t.grade(c.grade)}</small>
                      </td>
                      <td>{t.materialsDetail(c.publishedResources, c.assignedTasks)}</td>
                      <td>
                        <b>{c.feedbackCount}</b>
                        <small className="pp-cell-sub">{t.feedbackDetail(c.writtenGradedCount, c.exploreReviewedCount, c.labAdditionalGradedCount)}</small>
                      </td>
                      <td>{c.avgResponseHours !== null ? t.hours(c.avgResponseHours) : t.noneShort}</td>
                      <td>
                        <span>{t.followUpDetail(c.insightsAcknowledged, c.gateOverridesActive, c.deadlineExtensions)}</span>
                        {c.lastTeacherActionAt && <small className="pp-cell-sub">{t.lastAction(c.lastTeacherActionAt)}</small>}
                      </td>
                      <td>
                        <span className={`pp-result ${c.guardianVerified ? "is-passed" : ""}`}>
                          {c.guardianVerified ? t.verified : t.notVerified}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          !q.error && <Empty>{t.noTeacher}</Empty>
        )}
        <p className="pp-note">{t.teacherNote}</p>
      </section>
    </>
  );
}
