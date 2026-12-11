import { AlertTriangle, Ban, CheckCircle2, Clock, QrCode, Trash2, XCircle } from "lucide-react";
import { Badge, Empty, ErrorBox, InlineLoader } from "../../components/ui";
import { defineText, formatDateTime, formatNumber } from "../../i18n";
import { formatUsdFromCents } from "./payment-view";
import {
  orderMethod,
  shownPaymentError,
  useCancelOrder,
  useMyOrders,
  type Order,
  type OrderStatus,
  type PayChannel,
} from "./topup-api";
import "./credits.css";

const text = defineText({
  vi: {
    title: "Lịch sử nạp",
    empty: "Chưa có giao dịch nạp tín dụng nào.",
    loading: "Đang tải lịch sử nạp…",
    when: "Thời gian",
    credits: "Tín dụng",
    amount: "Số tiền",
    method: "Phương thức",
    status: "Trạng thái",
    actions: "Thao tác",
    unit: "tín dụng",
    openQr: "Mở QR",
    cancel: "Huỷ",
    loadMore: "Xem thêm",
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
  },
  en: {
    title: "Top-up history",
    empty: "No credit top-up orders yet.",
    loading: "Loading top-up history…",
    when: "When",
    credits: "Credits",
    amount: "Amount",
    method: "Method",
    status: "Status",
    actions: "Actions",
    unit: "credits",
    openQr: "Open QR",
    cancel: "Cancel",
    loadMore: "Show more",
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
  },
});

function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const t = text();
  const label = t.statuses[status] ?? status;
  if (status === "PAID") {
    return (
      <Badge tone="passed">
        <span className="topup-status-pill">
          <CheckCircle2 size={12} aria-hidden="true" />
          {label}
        </span>
      </Badge>
    );
  }
  if (status === "PENDING") {
    return (
      <Badge tone="partial">
        <span className="topup-status-pill">
          <Clock size={12} aria-hidden="true" />
          {label}
        </span>
      </Badge>
    );
  }
  if (status === "FAILED" || status === "AMOUNT_MISMATCH") {
    const Icon = status === "AMOUNT_MISMATCH" ? AlertTriangle : XCircle;
    return (
      <Badge tone="not_passed">
        <span className="topup-status-pill">
          <Icon size={12} aria-hidden="true" />
          {label}
        </span>
      </Badge>
    );
  }
  const Icon = status === "CANCELLED" ? Ban : Clock;
  return (
    <Badge tone="outline">
      <span className="topup-status-pill">
        <Icon size={12} aria-hidden="true" />
        {label}
      </span>
    </Badge>
  );
}

export default function TopUpHistory({
  onOpenOrder,
}: {
  onOpenOrder?: (order: Order) => void;
}) {
  const t = text();
  const ordersQuery = useMyOrders();
  const cancelOrder = useCancelOrder();
  const rows = ordersQuery.data?.items ?? [];

  return (
    <section className="topup-history-section" aria-labelledby="topup-history-heading">
      <h2 id="topup-history-heading" className="credits-history-title">
        {t.title}
      </h2>
      <ErrorBox error={shownPaymentError(ordersQuery.error || cancelOrder.error)} />
      {ordersQuery.isLoading ? (
        <InlineLoader message={t.loading} />
      ) : rows.length === 0 ? (
        <Empty>{t.empty}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="credit-history topup-history-table" aria-label={t.title}>
            <thead>
              <tr>
                <th>{t.when}</th>
                <th>{t.credits}</th>
                <th className="num">{t.amount}</th>
                <th>{t.method}</th>
                <th>{t.status}</th>
                <th>{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((order) => (
                <tr key={order.id} data-status={order.status}>
                  <td>
                    {formatDateTime(order.createdAt)}
                    <small className="muted topup-mono">{order.id}</small>
                  </td>
                  <td>
                    <b>+{formatNumber(order.credits)}</b> {t.unit}
                  </td>
                  <td className="num">
                    {formatNumber(order.priceVnd)} ₫
                    {order.currency === "USD" && (
                      <small className="muted">${formatUsdFromCents(order.amountMinor)}</small>
                    )}
                  </td>
                  <td>{t.methods[orderMethod(order)]}</td>
                  <td>
                    <OrderStatusBadge status={order.status} />
                  </td>
                  <td>
                    {order.status === "PENDING" ? (
                      <div className="topup-history-actions">
                        {onOpenOrder && (
                          <button
                            type="button"
                            className="secondary topup-compact-btn"
                            onClick={() => onOpenOrder(order)}
                          >
                            <QrCode size={14} aria-hidden="true" />
                            {t.openQr}
                          </button>
                        )}
                        <button
                          type="button"
                          className="danger-text topup-compact-btn"
                          disabled={cancelOrder.isPending}
                          onClick={() => cancelOrder.mutate(order.id)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ordersQuery.hasNextPage && (
        <button type="button" className="secondary" disabled={ordersQuery.isFetchingNextPage} onClick={() => ordersQuery.fetchNextPage()}>
          {ordersQuery.isFetchingNextPage ? t.loading : t.loadMore}
        </button>
      )}
    </section>
  );
}
