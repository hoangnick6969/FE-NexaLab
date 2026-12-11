import { useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Copy, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { PageHeading } from "../../components/PageHeading";
import { Badge, Empty, ErrorBox, PageLoader } from "../../components/ui";
import { defineText, formatDateTime, formatNumber } from "../../i18n";
import { formatUsdFromCents, simulateFeedbackKey } from "./payment-view";
import {
  orderMethod,
  shownPaymentError,
  useOrder,
  useSimulatePayment,
  type OrderStatus,
  type PayChannel,
  type SimulateOutcome,
} from "./topup-api";
import "./credits.css";

const text = defineText({
  vi: {
    eyebrow: "MÔI TRƯỜNG GIẢ LẬP · THANH TOÁN",
    title: "Trang thanh toán giả lập",
    description: "Dùng để kiểm thử luồng quét QR hoặc liên kết thanh toán mà không cần ví thật.",
    loading: "Đang tải thông tin đơn hàng…",
    notFound: "Không tìm thấy đơn thanh toán.",
    orderId: "Mã đơn",
    credits: "Gói tín dụng",
    unit: "tín dụng",
    amount: "Số tiền",
    method: "Phương thức",
    status: "Trạng thái",
    createdAt: "Thời gian tạo",
    actionsHeading: "Chọn kết quả mô phỏng",
    paySuccess: "Thanh toán thành công",
    payMismatch: "Sai số tiền",
    payFailed: "Thất bại",
    payDuplicate: "Gửi trùng",
    sending: "Đang gửi…",
    backToCredits: "Quay lại Tín dụng AI",
    openDialogOnOrder: "Xem kết quả trong hộp thoại nạp",
    methods: {
      MOMO: "MoMo",
      PAYPAL: "PayPal",
      FAKE: "Thanh toán giả lập",
    } as Record<PayChannel, string>,
    statuses: {
      PAID: "Đã thanh toán",
      PENDING: "Đang chờ",
      FAILED: "Thất bại",
      EXPIRED: "Hết hạn",
      CANCELLED: "Đã huỷ",
      AMOUNT_MISMATCH: "Sai số tiền",
    } as Record<OrderStatus, string>,
    outcomes: {
      PAID: "Đã mô phỏng thanh toán thành công và cộng tín dụng.",
      FAILED: "Đã mô phỏng giao dịch thất bại.",
      MISMATCH: "Đã mô phỏng sai lệch số tiền; đơn bị đánh dấu cần xem lại.",
      DUPLICATE: "Đã gửi thông báo trùng lặp (idempotent); không cộng tín dụng thêm.",
    } as Record<SimulateOutcome, string>,
  },
  en: {
    eyebrow: "SANDBOX · PAYMENT SIMULATOR",
    title: "Simulated payment page",
    description: "Used to test QR and payment-link flows without a live wallet.",
    loading: "Loading order details…",
    notFound: "Payment order not found.",
    orderId: "Order ID",
    credits: "Credit pack",
    unit: "credits",
    amount: "Amount",
    method: "Method",
    status: "Status",
    createdAt: "Created",
    actionsHeading: "Choose a simulated outcome",
    paySuccess: "Thanh toán thành công",
    payMismatch: "Sai số tiền",
    payFailed: "Thất bại",
    payDuplicate: "Gửi trùng",
    sending: "Sending…",
    backToCredits: "Back to AI credits",
    openDialogOnOrder: "View result in top-up dialog",
    methods: {
      MOMO: "MoMo",
      PAYPAL: "PayPal",
      FAKE: "Simulated payment",
    } as Record<PayChannel, string>,
    statuses: {
      PAID: "Paid",
      PENDING: "Pending",
      FAILED: "Failed",
      EXPIRED: "Expired",
      CANCELLED: "Cancelled",
      AMOUNT_MISMATCH: "Amount mismatch",
    } as Record<OrderStatus, string>,
    outcomes: {
      PAID: "Simulated successful payment and credited balance.",
      FAILED: "Simulated failed payment.",
      MISMATCH: "Simulated amount mismatch; order flagged for review.",
      DUPLICATE: "Sent duplicate notification (idempotent); no extra credits added.",
    } as Record<SimulateOutcome, string>,
  },
});

export default function FakePayPage() {
  const t = text();
  const { orderId = "" } = useParams<{ orderId: string }>();
  const orderQuery = useOrder(orderId, { enabled: Boolean(orderId), pollWhilePending: false });
  const simulate = useSimulatePayment();
  const [feedback, setFeedback] = useState<string>("");

  const order = orderQuery.data;

  function trigger(outcome: SimulateOutcome) {
    if (!orderId || simulate.isPending) return;
    setFeedback("");
    simulate.mutate(
      { orderId, outcome },
      {
        onSuccess: (res, vars) => {
          setFeedback(t.outcomes[simulateFeedbackKey(vars.outcome, res.outcome)]);
        },
      },
    );
  }

  return (
    <section className="fakepay-page" aria-labelledby="fakepay-title">
      <PageHeading
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.description}
        action={
          <Link className="secondary fakepay-back-link" to="/credits">
            <ArrowLeft size={15} aria-hidden="true" />
            {t.backToCredits}
          </Link>
        }
      />

      <ErrorBox error={shownPaymentError(orderQuery.error || simulate.error)} />
      {orderQuery.isLoading && <PageLoader message={t.loading} />}
      {!orderQuery.isLoading && !order && !orderQuery.error && <Empty>{t.notFound}</Empty>}

      {order && (
        <div className="panel fakepay-card">
          <dl className="fakepay-summary" id="fakepay-title">
            <div>
              <dt>{t.orderId}</dt>
              <dd className="topup-mono">{order.id}</dd>
            </div>
            <div>
              <dt>{t.credits}</dt>
              <dd>
                <b>{formatNumber(order.credits)}</b> {t.unit}
              </dd>
            </div>
            <div>
              <dt>{t.amount}</dt>
              <dd>
                <b>{formatNumber(order.priceVnd)} ₫</b>
                {order.currency === "USD" && ` ($${formatUsdFromCents(order.amountMinor)})`}
              </dd>
            </div>
            <div>
              <dt>{t.method}</dt>
              <dd>{t.methods[orderMethod(order)]}</dd>
            </div>
            <div>
              <dt>{t.status}</dt>
              <dd>
                <Badge
                  tone={
                    order.status === "PAID"
                      ? "passed"
                      : order.status === "PENDING"
                        ? "partial"
                        : order.status === "FAILED" || order.status === "AMOUNT_MISMATCH"
                          ? "not_passed"
                          : "outline"
                  }
                >
                  {t.statuses[order.status] ?? order.status}
                </Badge>
              </dd>
            </div>
            <div>
              <dt>{t.createdAt}</dt>
              <dd>{formatDateTime(order.createdAt)}</dd>
            </div>
          </dl>

          <div className="fakepay-actions-block">
            <h2 className="fakepay-actions-title">{t.actionsHeading}</h2>
            <div className="fakepay-actions">
              <button
                type="button"
                className="primary"
                disabled={simulate.isPending}
                onClick={() => trigger("PAID")}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                {simulate.isPending ? t.sending : t.paySuccess}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={simulate.isPending}
                onClick={() => trigger("MISMATCH")}
              >
                <AlertTriangle size={16} aria-hidden="true" />
                {t.payMismatch}
              </button>
              <button
                type="button"
                className="danger"
                disabled={simulate.isPending}
                onClick={() => trigger("FAILED")}
              >
                <XCircle size={16} aria-hidden="true" />
                {t.payFailed}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={simulate.isPending}
                onClick={() => trigger("DUPLICATE")}
              >
                <Copy size={16} aria-hidden="true" />
                {t.payDuplicate}
              </button>
            </div>
          </div>

          {feedback && (
            <div className="notice fakepay-feedback" role="status">
              <span>{feedback}</span>
              <Link className="secondary fakepay-return-btn" to={`/credits?order=${encodeURIComponent(order.id)}`}>
                {t.openDialogOnOrder}
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
