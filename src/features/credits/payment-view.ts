import { defineText } from "../../i18n/index.ts";

/** Poll while the order can still change. Expired orders are re-read only during the "Kiểm tra lại" window. */
export const ORDER_POLL_MS = 3_000;

export function orderPollInterval(status: string | undefined, graceUntil: number, now: number): number | false {
  if (status === "PENDING") return ORDER_POLL_MS;
  if (status === "EXPIRED" && graceUntil > now) return ORDER_POLL_MS;
  return false;
}

/** USD from integer cents. Never goes through a binary float. */
export function formatUsdFromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const PAYMENT_ERROR_CODES = [
  "PAYMENT_TOO_MANY_PENDING",
  "PAYMENT_QUOTE_EXPIRED",
  "PAYMENT_NOT_APPROVED",
  "PAYMENT_ORDER_NOT_FOUND",
  "AI_CREDITS_DISABLED",
] as const;

export type PaymentErrorCode = (typeof PAYMENT_ERROR_CODES)[number];

const paymentErrors = {
  vi: {
    PAYMENT_TOO_MANY_PENDING: "Bạn đang có quá nhiều đơn chờ thanh toán. Hãy huỷ bớt đơn ở danh sách rồi thử lại.",
    PAYMENT_QUOTE_EXPIRED: "Báo giá đã hết hạn. Hãy tạo đơn mới.",
    PAYMENT_NOT_APPROVED: "Thanh toán chưa được duyệt. Hãy hoàn tất rồi thử lại.",
    PAYMENT_ORDER_NOT_FOUND: "Không tìm thấy đơn nạp.",
    AI_CREDITS_DISABLED: "Tín dụng AI đang tắt.",
    generic: "Không thực hiện được thanh toán. Hãy thử lại.",
  },
  en: {
    PAYMENT_TOO_MANY_PENDING: "You have too many pending payments. Cancel one in the list and try again.",
    PAYMENT_QUOTE_EXPIRED: "The quoted price has expired. Create a new order.",
    PAYMENT_NOT_APPROVED: "The payment is not approved yet. Finish it and try again.",
    PAYMENT_ORDER_NOT_FOUND: "Top-up order not found.",
    AI_CREDITS_DISABLED: "AI credits are turned off.",
    generic: "The payment could not be completed. Please try again.",
  },
};

export const paymentErrorText = defineText(paymentErrors);

export function isKnownPaymentError(code: string): code is PaymentErrorCode {
  return (PAYMENT_ERROR_CODES as readonly string[]).includes(code);
}

export function paymentErrorMessage(code: string, locale: "vi" | "en"): string {
  const table = paymentErrors[locale];
  return isKnownPaymentError(code) ? table[code] : table.generic;
}

export type SimulateOutcome = "PAID" | "FAILED" | "MISMATCH" | "DUPLICATE";

/** The fake gateway answers GRANTED for a first success and DUPLICATE for a replay. */
export function simulateFeedbackKey(requested: SimulateOutcome, settled: string): SimulateOutcome {
  if (settled === "DUPLICATE") return "DUPLICATE";
  if (settled === "GRANTED" || settled === "PAID") return "PAID";
  if (settled === "MISMATCH") return "MISMATCH";
  if (settled === "FAILED") return "FAILED";
  return requested;
}

export type PayNavigation = { kind: "internal"; to: string } | { kind: "external"; href: string };

/** In-app fake checkout stays on the router. MoMo and PayPal open as a normal link. */
export function payNavigation(payUrl: string | null | undefined): PayNavigation | null {
  if (!payUrl) return null;
  try {
    const url = new URL(payUrl, "http://local.invalid");
    if (url.pathname.startsWith("/dev/pay/")) return { kind: "internal", to: `${url.pathname}${url.search}` };
  } catch {
    return { kind: "external", href: payUrl };
  }
  return { kind: "external", href: payUrl };
}
