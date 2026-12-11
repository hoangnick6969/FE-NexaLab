import test from "node:test";
import assert from "node:assert/strict";
import {
  ORDER_POLL_MS,
  formatUsdFromCents,
  orderPollInterval,
  paymentErrorMessage,
  payNavigation,
  simulateFeedbackKey,
} from "./payment-view.ts";

test("a pending order is polled every 3 seconds, and an expired order only during the recheck window", () => {
  assert.equal(orderPollInterval("PENDING", 0, 1_000), ORDER_POLL_MS);
  assert.equal(ORDER_POLL_MS, 3_000);
  assert.equal(orderPollInterval("PAID", 9_000, 1_000), false);
  assert.equal(orderPollInterval("EXPIRED", 5_000, 1_000), ORDER_POLL_MS);
  assert.equal(orderPollInterval("EXPIRED", 1_000, 5_000), false);
  assert.equal(orderPollInterval(undefined, 9_000, 1_000), false);
});

test("USD is formatted from integer cents without a binary float", () => {
  assert.equal(formatUsdFromCents(0), "0.00");
  assert.equal(formatUsdFromCents(5), "0.05");
  assert.equal(formatUsdFromCents(200), "2.00");
  assert.equal(formatUsdFromCents(540), "5.40");
  assert.equal(formatUsdFromCents(1200), "12.00");
  assert.equal(formatUsdFromCents(-40), "-0.40");
});

test("payment error codes map to Vietnamese and English, and anything else is generic", () => {
  assert.equal(paymentErrorMessage("PAYMENT_TOO_MANY_PENDING", "vi"), "Bạn đang có quá nhiều đơn chờ thanh toán. Hãy huỷ bớt đơn ở danh sách rồi thử lại.");
  assert.equal(paymentErrorMessage("PAYMENT_QUOTE_EXPIRED", "en"), "The quoted price has expired. Create a new order.");
  assert.equal(paymentErrorMessage("PAYMENT_NOT_APPROVED", "vi"), "Thanh toán chưa được duyệt. Hãy hoàn tất rồi thử lại.");
  assert.equal(paymentErrorMessage("PAYMENT_ORDER_NOT_FOUND", "en"), "Top-up order not found.");
  assert.equal(paymentErrorMessage("AI_CREDITS_DISABLED", "en"), "AI credits are turned off.");
  assert.equal(paymentErrorMessage("PAYMENT_PACK_UNKNOWN", "vi"), "Không thực hiện được thanh toán. Hãy thử lại.");
  assert.equal(paymentErrorMessage("NOPE", "en"), "The payment could not be completed. Please try again.");
});

test("the fake checkout stays on the router and a wallet link stays external", () => {
  assert.deepEqual(payNavigation("/dev/pay/ord_1"), { kind: "internal", to: "/dev/pay/ord_1" });
  assert.deepEqual(payNavigation("http://127.0.0.1:5173/dev/pay/ord_1?x=1"), { kind: "internal", to: "/dev/pay/ord_1?x=1" });
  assert.deepEqual(payNavigation("https://www.paypal.com/checkoutnow?session=abc"), { kind: "external", href: "https://www.paypal.com/checkoutnow?session=abc" });
  assert.equal(payNavigation(null), null);
  assert.equal(payNavigation(""), null);
});

test("a simulated payment reports the settled result, including a first grant and a duplicate replay", () => {
  assert.equal(simulateFeedbackKey("PAID", "GRANTED"), "PAID");
  assert.equal(simulateFeedbackKey("PAID", "DUPLICATE"), "DUPLICATE");
  assert.equal(simulateFeedbackKey("MISMATCH", "MISMATCH"), "MISMATCH");
  assert.equal(simulateFeedbackKey("FAILED", "FAILED"), "FAILED");
  assert.equal(simulateFeedbackKey("DUPLICATE", "GRANTED"), "PAID");
});
