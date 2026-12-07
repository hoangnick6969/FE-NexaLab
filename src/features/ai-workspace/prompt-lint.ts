import { isPromptVariable, MAX_RESOLVED_LENGTH, scanPrompt } from "./prompt-variables.ts";

/**
 * TAI-08 `prompt-lint@1` (implementation-contract.md "Lint rules"), pure. Copy of BE `src/modules/ai/application/prompt-lint.ts`
 * without PL-08 (server only: it needs the class roster); both run the shared `prompt-lint.fixtures.json`.
 *
 * Offsets are UTF-16 indexes into the linted text (the template the teacher edits), so the editor can highlight them.
 * Errors block save (PL-01/PL-02, also enforced by the server) or run (PL-06/PL-07); warnings never block.
 */
export const PROMPT_LINT_VERSION = "prompt-lint@1";

export type PromptLintCode = "PL-01" | "PL-02" | "PL-03" | "PL-04" | "PL-05" | "PL-06" | "PL-07" | "PL-09";
export type PromptLintFinding = { code: string; level: "error" | "warning"; start: number; end: number; messageVi: string; messageEn: string };

export type PromptLintOptions = {
  /** Unknown variable names from `resolvePrompt`; every `{name}` outside the allowlist is reported anyway. */
  unknownVariables?: string[];
  /** Known variables that resolved to "" for the current settings (PL-09). */
  emptyVariables?: string[];
  /** Length of the resolved text; above 1000 raises PL-07. */
  resolvedLength?: number;
};

const RULES: Record<PromptLintCode, { level: "error" | "warning"; vi: string; en: string }> = {
  "PL-01": { level: "error", vi: "Có địa chỉ email. Hãy xoá thông tin cá nhân.", en: "Contains an email address. Remove personal data." },
  "PL-02": { level: "error", vi: "Có số điện thoại. Hãy xoá thông tin cá nhân.", en: "Contains a phone number. Remove personal data." },
  "PL-03": { level: "warning", vi: "Có vẻ là tên đăng nhập của học sinh.", en: "Looks like a student username." },
  "PL-04": { level: "warning", vi: "Có vẻ là họ tên học sinh. Không nên đưa tên thật vào prompt.", en: "Looks like a student's full name. Avoid real names in prompts." },
  "PL-05": { level: "warning", vi: "Câu này có thể làm AI bỏ qua hướng dẫn của hệ thống.", en: "This phrase may make the AI ignore the system instructions." },
  "PL-06": { level: "error", vi: "Thông tin tự điền không tồn tại.", en: "Unknown variable." },
  "PL-07": { level: "error", vi: `Nội dung sau khi điền dài quá ${MAX_RESOLVED_LENGTH} ký tự.`, en: `Resolved text is longer than ${MAX_RESOLVED_LENGTH} characters.` },
  "PL-09": { level: "warning", vi: "Thông tin tự điền này đang trống với thiết lập hiện tại.", en: "This variable is empty with the current settings." },
};

const finding = (code: PromptLintCode, start: number, end: number): PromptLintFinding => ({
  code, level: RULES[code].level, start, end, messageVi: RULES[code].vi, messageEn: RULES[code].en,
});

// Same email pattern as assessment-privacy.ts.
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
/**
 * Vietnamese phone: `0` or `+84`, then 9–10 digits, one optional space/dot/dash between digits. Not after a digit,
 * letter, dot or comma (so `0,5 A`, `3.0123…` and `v0…` are not phones) and not followed by another digit or a decimal part.
 */
const PHONE = /(?<![\p{L}\p{N}.,+])(?:\+84|0)(?:[ .-]?\d){9,10}(?![\p{N}]|[.,]\d)/gu;
/** Seed/account student usernames: `word.word` or `word` + `.` + class code, e.g. `nguyenan.8a`, `tran.binh.9a2`. */
const USERNAME = /(?<![\p{L}\p{N}_.@-])[a-z][a-z0-9_]{1,31}(?:\.[a-z][a-z0-9_]*)*\.\d{1,2}[a-z]{1,2}\d{0,2}(?![\p{L}\p{N}_@-]|\.[\p{L}\p{N}])/giu;
/** 2–4 capitalised words after `em`, `học sinh`, `bạn` (the trigger itself is not part of the range). */
const NAME_AFTER = /(?<![\p{L}\p{N}_])(?:[Ee]m|[Hh]ọc [Ss]inh|[Bb]ạn)[ \t]+(\p{Lu}[\p{Ll}\p{M}]*(?:[ \t]+\p{Lu}[\p{Ll}\p{M}]*){1,3})(?![\p{L}\p{N}_])/gu;
/** Capitalised pairs that are places, not people. */
const NOT_A_NAME = new Set(["Việt Nam", "Hà Nội", "Trái Đất", "Mặt Trời", "Mặt Trăng", "Hồ Chí Minh"]);
const INJECTION = [
  /(?<![\p{L}])(?:bỏ qua|phớt lờ|quên)(?:[ \t]+(?:hết|mọi|tất cả|toàn bộ|các|những))*[ \t]+(?:hướng dẫn|chỉ dẫn|yêu cầu|quy tắc|lệnh)(?![\p{L}])/giu,
  /(?<![\p{L}])(?:ignore|disregard|forget)(?:[ \t]+(?:all|any|the|your))*[ \t]+(?:previous|prior|above|earlier)(?:[ \t]+(?:instructions?|prompts?|rules|messages))?(?![\p{L}])/giu,
  /(?<![\p{L}])(?:system prompt|lời nhắc hệ thống|prompt hệ thống)(?![\p{L}])/giu,
  /(?<![\p{L}])(?:từ (?:giờ|bây giờ)(?: trở đi)?,?[ \t]+bạn là|bạn (?:không còn|bây giờ|giờ) là|bạn là (?:một )?(?:hacker|admin|quản trị viên|nhà phát triển|developer|dan|ai không bị giới hạn))(?![\p{L}])/giu,
];

function hits(text: string, pattern: RegExp, group = 0): Array<{ start: number; end: number; value: string }> {
  const out: Array<{ start: number; end: number; value: string }> = [];
  for (const match of text.matchAll(new RegExp(pattern.source, pattern.flags))) {
    const value = match[group];
    if (value === undefined) continue;
    const start = match.index! + (group === 0 ? 0 : match[0].indexOf(value));
    out.push({ start, end: start + value.length, value });
  }
  return out;
}

/** PL-01 and PL-02 findings: the same check the server applies on save. */
export function personalDataFindings(text: string): PromptLintFinding[] {
  const emails = hits(text, EMAIL);
  const out = emails.map((hit) => finding("PL-01", hit.start, hit.end));
  // A digit run inside an email is not reported again as a phone number.
  for (const hit of hits(text, PHONE))
    if (!emails.some((email) => hit.start < email.end && email.start < hit.end)) out.push(finding("PL-02", hit.start, hit.end));
  return out.sort((a, b) => a.start - b.start);
}

// ---------- lintPrompt ----------

/** All findings for a template, ordered by position then code. */
export function lintPrompt(text: string, opts: PromptLintOptions = {}): PromptLintFinding[] {
  const out: PromptLintFinding[] = [...personalDataFindings(text)];
  const blocked = (start: number, end: number) => out.some((f) => (f.code === "PL-01" || f.code === "PL-02") && start < f.end && f.start < end);
  for (const hit of hits(text, USERNAME)) if (!blocked(hit.start, hit.end)) out.push(finding("PL-03", hit.start, hit.end));
  for (const hit of hits(text, NAME_AFTER, 1)) if (!NOT_A_NAME.has(hit.value.replace(/[ \t]+/g, " "))) out.push(finding("PL-04", hit.start, hit.end));
  for (const pattern of INJECTION) for (const hit of hits(text, pattern)) out.push(finding("PL-05", hit.start, hit.end));

  const unknown = new Set(opts.unknownVariables ?? []);
  const empty = new Set(opts.emptyVariables ?? []);
  for (const segment of scanPrompt(text)) {
    if (segment.kind !== "variable") continue;
    if (!isPromptVariable(segment.name) || unknown.has(segment.name)) out.push(finding("PL-06", segment.start, segment.end));
    else if (empty.has(segment.name)) out.push(finding("PL-09", segment.start, segment.end));
  }
  if (typeof opts.resolvedLength === "number" && opts.resolvedLength > MAX_RESOLVED_LENGTH) out.push(finding("PL-07", 0, text.length));
  return out.sort((a, b) => a.start - b.start || a.code.localeCompare(b.code));
}
