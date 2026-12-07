import { defineText } from "../../i18n/index.ts";

/**
 * 429 AI_QUOTA_EXCEEDED carries `details: { purpose, resetsAt: string | null }` (BE). These helpers turn it into
 * "Hết lượt hôm nay. Có lượt mới lúc 14:30 07/12." No React and no runtime import of the API client (the error is read by
 * shape), so Node can test it (`quota-reset.test.ts`). Callers fall back to their own copy when this returns null.
 */
const text = defineText({
  vi: { resetAt: (at: string) => `Hết lượt hôm nay. Có lượt mới lúc ${at}.` },
  en: { resetAt: (at: string) => `No requests left today. New requests from ${at}.` },
});

type ErrorShape = { code?: unknown; details?: unknown };

/** The reset time of an AI_QUOTA_EXCEEDED error, or null (another error, no `resetsAt`, or an unreadable date). */
export function quotaResetsAt(error: unknown): Date | null {
  if (!error || typeof error !== "object" || (error as ErrorShape).code !== "AI_QUOTA_EXCEEDED") return null;
  const details = (error as ErrorShape).details;
  const resetsAt = details && typeof details === "object" ? (details as { resetsAt?: unknown }).resetsAt : undefined;
  if (typeof resetsAt !== "string" || !resetsAt) return null;
  const date = new Date(resetsAt);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * "HH:mm dd/MM" in the viewer's time zone (or `timeZone`, for tests). Built from Intl parts rather than a locale string
 * because vi-VN renders a short day/month as "07-12" in some ICU builds.
 */
export function resetClock(date: Date, timeZone?: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", hourCycle: "h23", timeZone }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("hour")}:${part("minute")} ${part("day")}/${part("month")}`;
}

/** "Hết lượt hôm nay. Có lượt mới lúc {HH:mm dd/MM}." for an AI_QUOTA_EXCEEDED error with a reset time, otherwise null. */
export function quotaResetText(error: unknown, timeZone?: string): string | null {
  const at = quotaResetsAt(error);
  return at ? text().resetAt(resetClock(at, timeZone)) : null;
}
