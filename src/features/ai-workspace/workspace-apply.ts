/**
 * Where a workspace run is applied (pure, no React, no runtime imports; `workspace-apply.test.ts`). Assessment drafts and
 * lab-challenge proposals are reviewed and applied in their own editors, so the "Kết quả" tab links there with the job:
 *  - exam editor: `/classes/:classId?tab=resources&examAiJob=:jobId` (ClassSpaceResources opens the EXAM form and
 *    ExamAiPanel loads the job). Not `aiJob`: on tab=resources that param redirects to the Studio tab (ClassDetail).
 *  - lesson editor: `/lessons?edit=:lessonId&labJob=:jobId&labClass=:classId` (Lessons opens the editor modal and
 *    the lab-challenge panel opens on the job of that class).
 */

const enc = encodeURIComponent;

export const examEditorLink = (classId: string, jobId: string) => `/classes/${enc(classId)}?tab=resources&examAiJob=${enc(jobId)}`;

export const lessonEditorLink = (lessonId: string, classId: string, jobId: string) =>
  `/lessons?edit=${enc(lessonId)}&labJob=${enc(jobId)}&labClass=${enc(classId)}`;

export type LessonEditability = "editable" | "missing" | "not_owner" | "not_private" | "not_draft";

/**
 * Whether a lab-challenge proposal can be applied to its lesson by this teacher, mirroring the server rule (draft,
 * TEACHER_PRIVATE, own lesson) and the lesson editor's `unavailableReason`. `lesson` is the row from GET /lessons, or
 * undefined when the teacher's list does not contain it. A structure lock is shown by the editor itself.
 */
export function labLessonEditability(
  lesson: { authorId?: string | null; scope?: string | null; status?: string | null } | undefined,
  userId: string | undefined,
): LessonEditability {
  if (!lesson) return "missing";
  if (!userId || lesson.authorId !== userId) return "not_owner";
  if (lesson.scope && lesson.scope !== "TEACHER_PRIVATE") return "not_private";
  if (lesson.status !== "draft") return "not_draft";
  return "editable";
}
