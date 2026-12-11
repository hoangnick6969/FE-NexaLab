import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  ExternalLink,
  QrCode,
  RefreshCw,
  Smartphone,
  Trash2,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, ErrorBox, InlineLoader, Modal } from "../../components/ui";
import { defineText, formatNumber, formatTime } from "../../i18n";
import { idempotencyKey, isApiError } from "../../lib/api";
import { fetchMyCredits } from "./credits-api";
import { formatUsdFromCents, payNavigation } from "./payment-view";
import {
  availableMethods,
  createOrderPayload,
  orderMethod,
  shownPaymentError,
  useCancelOrder,
  useCaptureOrder,
  useCreateOrder,
  useCreditPacks,
  useMyOrders,
  useOrder,
  type Order,
  type PayChannel,
} from "./topup-api";
import "./credits.css";

const text = defineText({
  vi: {
    dialogTitle: "Nạp tín dụng AI",
    stepChooseLead: "Chọn gói tín dụng và phương thức thanh toán để tạo mã QR.",
    packsHeading: "Chọn gói tín dụng",
    unit: "tín dụng",
    approxUsd: (usd: string) => `≈ $${usd}`,
    methodHeading: "Phương thức thanh toán",
    noMethods: "Nạp tín dụng chưa mở: hệ thống chưa cấu hình cổng thanh toán. Hãy liên hệ quản trị viên.",
    methods: {
      MOMO: "MoMo",
      PAYPAL: "PayPal",
      FAKE: "Thanh toán giả lập",
    } as Record<PayChannel, string>,
    methodHints: {
      MOMO: "Quét mã QR hoặc mở ví MoMo (VND)",
      PAYPAL: "Thanh toán bằng USD, chốt tỷ giá trong 15 phút",
      FAKE: "Trang thanh toán thử nghiệm nội bộ",
    } as Record<PayChannel, string>,
    createQr: "Tạo mã QR",
    creatingQr: "Đang tạo mã QR…",
    pendingHeading: (count: number) => `Đơn đang chờ thanh toán (${count}/5)`,
    pendingCapWarning: "Đã đạt giới hạn 5 đơn đang chờ. Hãy huỷ bớt đơn cũ hoặc mở lại mã QR để hoàn tất.",
    resumeOrder: "Mở QR",
    cancelOrder: "Huỷ",
    cancelling: "Đang huỷ…",
    qrAlt: (credits: number) => `Mã QR nạp ${credits} tín dụng`,
    orderCode: "Mã đơn",
    amountLabel: "Số tiền",
    lockedRate: (rate: string, until: string) => `Tỷ giá chốt 1 USD = ${rate} ₫ đến ${until}`,
    countdownLabel: "Thời gian còn lại",
    openPayDesktop: "Mở trang thanh toán",
    openPayPhone: "Mở ứng dụng thanh toán",
    pollingLine: "Đang chờ xác nhận thanh toán… Hệ thống tự kiểm tra mỗi 3 giây.",
    capturingLine: "Đang xác nhận thanh toán PayPal…",
    cancelCurrent: "Huỷ đơn này",
    paidTitle: (credits: number) => `Đã cộng ${credits} tín dụng`,
    newBalance: (balance: number) => `Số dư khả dụng mới: ${formatNumber(balance)} tín dụng`,
    done: "Đóng",
    failedTitle: "Thanh toán không thành công",
    failedBody: "Giao dịch đã bị từ chối hoặc không thể hoàn tất. Thầy cô có thể tạo đơn mới để thử lại.",
    mismatchTitle: "Số tiền thanh toán không khớp",
    mismatchBody: "Số tiền nhận được khác với giá trị đơn hàng nên tín dụng chưa được cộng tự động. Quản trị viên sẽ kiểm tra lại giao dịch này.",
    expiredTitle: "Mã thanh toán đã hết hạn",
    expiredBody: "Nếu thầy cô vừa thanh toán xong, hãy bấm Kiểm tra lại để cập nhật kết quả giao dịch đến muộn.",
    cancelledTitle: "Đơn nạp đã bị huỷ",
    cancelledBody: "Đơn này đã được huỷ. Thầy cô có thể tạo đơn mới bất kỳ lúc nào.",
    checkAgain: "Kiểm tra lại",
    checkingAgain: "Đang kiểm tra…",
    createNew: "Tạo đơn mới",
    backToList: "Chọn gói khác",
    loadingOrder: "Đang tải thông tin đơn nạp…",
  },
  en: {
    dialogTitle: "Top up AI credits",
    stepChooseLead: "Choose a credit pack and payment method to generate a QR code.",
    packsHeading: "Choose a credit pack",
    unit: "credits",
    approxUsd: (usd: string) => `≈ $${usd}`,
    methodHeading: "Payment method",
    noMethods: "Top-up is not open yet: no payment gateway is set up. Please contact an administrator.",
    methods: {
      MOMO: "MoMo",
      PAYPAL: "PayPal",
      FAKE: "Simulated payment",
    } as Record<PayChannel, string>,
    methodHints: {
      MOMO: "Scan QR or open MoMo wallet (VND)",
      PAYPAL: "Pay in USD with a 15-minute locked exchange rate",
      FAKE: "Internal test payment page",
    } as Record<PayChannel, string>,
    createQr: "Create QR code",
    creatingQr: "Creating QR code…",
    pendingHeading: (count: number) => `Pending orders (${count}/5)`,
    pendingCapWarning: "You have reached the limit of 5 pending orders. Cancel an older order or reopen its QR code to finish.",
    resumeOrder: "Open QR",
    cancelOrder: "Cancel",
    cancelling: "Cancelling…",
    qrAlt: (credits: number) => `QR code for ${credits} credits top-up`,
    orderCode: "Order ID",
    amountLabel: "Amount",
    lockedRate: (rate: string, until: string) => `Locked rate: 1 USD = ${rate} ₫ until ${until}`,
    countdownLabel: "Time remaining",
    openPayDesktop: "Open payment page",
    openPayPhone: "Open payment app",
    pollingLine: "Waiting for payment confirmation… Checking every 3 seconds.",
    capturingLine: "Confirming PayPal payment…",
    cancelCurrent: "Cancel this order",
    paidTitle: (credits: number) => `Added ${credits} credits`,
    newBalance: (balance: number) => `New available balance: ${formatNumber(balance)} credits`,
    done: "Close",
    failedTitle: "Payment failed",
    failedBody: "The payment was declined or could not be completed. You can create a new order to try again.",
    mismatchTitle: "Payment amount mismatch",
    mismatchBody: "The received amount did not match the order total, so credits were not added automatically. An administrator will review this transaction.",
    expiredTitle: "Payment code expired",
    expiredBody: "If you have just completed payment, select Check again to poll for a late confirmation.",
    cancelledTitle: "Order cancelled",
    cancelledBody: "This order was cancelled. You can create a new order at any time.",
    checkAgain: "Check again",
    checkingAgain: "Checking…",
    createNew: "Create new order",
    backToList: "Choose another pack",
    loadingOrder: "Loading order details…",
  },
});

export interface TopUpDialogProps {
  open: boolean;
  onClose: () => void;
  initialOrderId?: string | null;
  paypalReturn?: boolean;
  onOrderPaid?: (order: Order) => void;
}

function usePhoneLayout(): boolean {
  const [isPhone, setIsPhone] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(pointer: coarse), (max-width: 767px)");
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isPhone;
}

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function TopUpDialog({
  open,
  onClose,
  initialOrderId = null,
  paypalReturn = false,
  onOrderPaid,
}: TopUpDialogProps) {
  if (!open) return null;
  return (
    <TopUpDialogInner
      onClose={onClose}
      initialOrderId={initialOrderId}
      paypalReturn={paypalReturn}
      onOrderPaid={onOrderPaid}
    />
  );
}

function TopUpDialogInner({
  onClose,
  initialOrderId,
  paypalReturn,
  onOrderPaid,
}: Omit<TopUpDialogProps, "open">) {
  const t = text();
  const isPhone = usePhoneLayout();
  const packsQuery = useCreditPacks();
  const myOrdersQuery = useMyOrders();
  const createOrder = useCreateOrder();
  const cancelOrder = useCancelOrder();
  const captureOrder = useCaptureOrder();

  const [selectedPackId, setSelectedPackId] = useState<string>("");
  const [selectedMethod, setSelectedMethod] = useState<PayChannel>("MOMO");
  const [activeOrderId, setActiveOrderId] = useState<string | null>(initialOrderId ?? null);
  const [createdOrderSnapshot, setCreatedOrderSnapshot] = useState<Order | null>(null);
  const [gracePollUntil, setGracePollUntil] = useState<number>(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const attemptKeyRef = useRef<string | null>(null);
  const capturedOrderRef = useRef<string | null>(null);
  const notifiedPaidRef = useRef<string | null>(null);

  const packs = packsQuery.data?.packs ?? [];
  const methods = availableMethods(packsQuery.data);
  const effectivePackId = selectedPackId || packs[0]?.id || "";
  const effectiveMethod: PayChannel = methods.includes(selectedMethod) ? selectedMethod : methods[0] ?? "MOMO";

  const orderQuery = useOrder(activeOrderId, {
    enabled: Boolean(activeOrderId),
    pollWhilePending: true,
    gracePollUntil,
  });

  const polledOrder = orderQuery.data;
  const activeOrder = polledOrder
    ? {
        ...polledOrder,
        qrDataUrl: polledOrder.qrDataUrl ?? (createdOrderSnapshot?.id === polledOrder.id ? createdOrderSnapshot.qrDataUrl : undefined),
        payUrl: polledOrder.payUrl ?? (createdOrderSnapshot?.id === polledOrder.id ? createdOrderSnapshot.payUrl : null),
      }
    : createdOrderSnapshot?.id === activeOrderId
      ? createdOrderSnapshot
      : null;

  useEffect(() => {
    if (initialOrderId) setActiveOrderId(initialOrderId);
  }, [initialOrderId]);

  useEffect(() => {
    if (!paypalReturn || !initialOrderId) return;
    if (capturedOrderRef.current === initialOrderId) return;
    capturedOrderRef.current = initialOrderId;
    captureOrder.mutate(initialOrderId);
  }, [paypalReturn, initialOrderId, captureOrder]);

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== "PENDING") return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeOrder]);

  useEffect(() => {
    if (activeOrder?.status === "PAID" && notifiedPaidRef.current !== activeOrder.id) {
      notifiedPaidRef.current = activeOrder.id;
      onOrderPaid?.(activeOrder);
    }
  }, [activeOrder, onOrderPaid]);

  const pendingOrders = useMemo(
    () => (myOrdersQuery.data?.items ?? []).filter((item) => item.status === "PENDING"),
    [myOrdersQuery.data],
  );
  const capReached = pendingOrders.length >= 5 || isApiError(createOrder.error, "PAYMENT_TOO_MANY_PENDING");

  function resetToSelect() {
    setActiveOrderId(null);
    setCreatedOrderSnapshot(null);
    setGracePollUntil(0);
    createOrder.reset();
    captureOrder.reset();
    attemptKeyRef.current = null;
  }

  function handleCreateOrder() {
    if (!effectivePackId || createOrder.isPending) return;
    attemptKeyRef.current ??= idempotencyKey();
    createOrder.mutate(createOrderPayload(effectivePackId, effectiveMethod, attemptKeyRef.current), {
      onSuccess: (order) => {
        attemptKeyRef.current = null;
        setCreatedOrderSnapshot(order);
        setActiveOrderId(order.id);
        setNowMs(Date.now());
      },
    });
  }

  const paidBalance = useQuery({
    queryKey: ["my-credits", "balance"],
    queryFn: () => fetchMyCredits(),
    enabled: activeOrder?.status === "PAID",
  });
  const payLink = payNavigation(activeOrder?.payUrl);
  const remainingMs = activeOrder ? new Date(activeOrder.expiresAt).getTime() - nowMs : 0;
  const isExpired = activeOrder ? activeOrder.status === "EXPIRED" || (activeOrder.status === "PENDING" && remainingMs <= 0) : false;
  const effectiveStatus = activeOrder ? (isExpired && activeOrder.status === "PENDING" ? "EXPIRED" : activeOrder.status) : null;

  return (
    <Modal title={t.dialogTitle} onClose={onClose}>
      <div className="topup-dialog">
        {!activeOrderId ? (
          <>
            <p className="tiny muted">{t.stepChooseLead}</p>
            <ErrorBox error={shownPaymentError(packsQuery.error)} />
            {packsQuery.isLoading && <InlineLoader />}

            {packs.length > 0 && (
              <div className="topup-section">
                <span className="topup-label">{t.packsHeading}</span>
                <div className="topup-packs" role="radiogroup" aria-label={t.packsHeading}>
                  {packs.map((pack) => {
                    const selected = pack.id === effectivePackId;
                    const usdValue = formatUsdFromCents(pack.usd.amountCents);
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`topup-pack-card${selected ? " is-selected" : ""}`}
                        onClick={() => { attemptKeyRef.current = null; setSelectedPackId(pack.id); }}
                      >
                        <span className="topup-pack-credits">
                          <Coins size={16} aria-hidden="true" />
                          <b>{formatNumber(pack.credits)}</b> {t.unit}
                        </span>
                        <span className="topup-pack-price">{formatNumber(pack.priceVnd)} ₫</span>
                        <small className="topup-pack-usd">{t.approxUsd(usdValue)}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {methods.length > 0 && (
              <div className="topup-section">
                <span className="topup-label">{t.methodHeading}</span>
                <div className="topup-methods" role="radiogroup" aria-label={t.methodHeading}>
                  {methods.map((method) => {
                    const selected = method === effectiveMethod;
                    return (
                      <button
                        key={method}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`topup-method-btn${selected ? " is-selected" : ""}`}
                        onClick={() => { attemptKeyRef.current = null; setSelectedMethod(method); }}
                      >
                        <b>{t.methods[method]}</b>
                        <small>{t.methodHints[method]}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {packsQuery.isSuccess && methods.length === 0 && <p className="notice">{t.noMethods}</p>}

            <ErrorBox error={shownPaymentError(createOrder.error)} />

            {(capReached || pendingOrders.length > 0) && (
              <div className={`topup-pending-box${capReached ? " is-cap" : ""}`}>
                <div className="topup-pending-head">
                  <b>{t.pendingHeading(pendingOrders.length)}</b>
                  {capReached && <span className="topup-cap-note">{t.pendingCapWarning}</span>}
                </div>
                <ul className="topup-pending-list">
                  {pendingOrders.map((item) => (
                    <li key={item.id} className="topup-pending-row">
                      <div className="topup-pending-info">
                        <span>
                          <b>{formatNumber(item.credits)} {t.unit}</b> · {formatNumber(item.priceVnd)} ₫ · {t.methods[orderMethod(item)]}
                        </span>
                        <small className="muted">
                          {item.id} · {formatTime(item.expiresAt, { hour: "2-digit", minute: "2-digit" })}
                        </small>
                      </div>
                      <div className="topup-pending-actions">
                        <button
                          type="button"
                          className="secondary topup-compact-btn"
                          onClick={() => {
                            setCreatedOrderSnapshot(item);
                            setActiveOrderId(item.id);
                            setNowMs(Date.now());
                          }}
                        >
                          <QrCode size={14} aria-hidden="true" /> {t.resumeOrder}
                        </button>
                        <button
                          type="button"
                          className="danger-text topup-compact-btn"
                          disabled={cancelOrder.isPending}
                          onClick={() => cancelOrder.mutate(item.id)}
                        >
                          <Trash2 size={14} aria-hidden="true" /> {t.cancelOrder}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="button-row topup-footer-actions">
              <button type="button" className="secondary" onClick={onClose}>
                {t.done}
              </button>
              <button
                type="button"
                className="primary"
                disabled={!effectivePackId || methods.length === 0 || createOrder.isPending || pendingOrders.length >= 5}
                onClick={handleCreateOrder}
              >
                <QrCode size={16} aria-hidden="true" />
                {createOrder.isPending ? t.creatingQr : t.createQr}
              </button>
            </div>
          </>
        ) : (
          <div className="topup-order-view">
            {orderQuery.isLoading && !activeOrder && <InlineLoader message={t.loadingOrder} />}
            <ErrorBox error={shownPaymentError(orderQuery.error || captureOrder.error || cancelOrder.error)} />

            {captureOrder.isPending && <InlineLoader message={t.capturingLine} />}

            {activeOrder && effectiveStatus === "PENDING" && (
              <>
                <div className="topup-order-summary">
                  <div>
                    <small className="muted">{t.orderCode}</small>
                    <b className="topup-mono">{activeOrder.id}</b>
                  </div>
                  <div>
                    <small className="muted">{t.amountLabel}</small>
                    <b>
                      {formatNumber(activeOrder.priceVnd)} ₫
                      {activeOrder.currency === "USD" && ` ($${formatUsdFromCents(activeOrder.amountMinor)})`}
                    </b>
                  </div>
                  <div>
                    <small className="muted">{t.countdownLabel}</small>
                    <b className="topup-countdown">{formatCountdown(remainingMs)}</b>
                  </div>
                </div>

                {activeOrder.currency === "USD" && activeOrder.rateVndPerUsd && (
                  <p className="topup-rate-line">
                    {t.lockedRate(
                      formatNumber(activeOrder.rateVndPerUsd),
                      formatTime(activeOrder.expiresAt, { hour: "2-digit", minute: "2-digit" }),
                    )}
                  </p>
                )}

                <div className="topup-qr-stage">
                  {activeOrder.qrDataUrl && (
                    <div className="topup-qr-box">
                      <img
                        src={activeOrder.qrDataUrl}
                        alt={t.qrAlt(activeOrder.credits)}
                        width={220}
                        height={220}
                        className="topup-qr-img"
                      />
                    </div>
                  )}
                  <div className="topup-pay-cta">
                    {payLink?.kind === "internal" ? (
                      <Link to={payLink.to} className="primary topup-pay-link" onClick={onClose}>
                        {isPhone ? <Smartphone size={16} aria-hidden="true" /> : <ExternalLink size={16} aria-hidden="true" />}
                        {isPhone ? t.openPayPhone : t.openPayDesktop}
                      </Link>
                    ) : payLink?.kind === "external" ? (
                      <a className="primary topup-pay-link" href={payLink.href} target="_blank" rel="noopener noreferrer">
                        {isPhone ? <Smartphone size={16} aria-hidden="true" /> : <ExternalLink size={16} aria-hidden="true" />}
                        {isPhone ? t.openPayPhone : t.openPayDesktop}
                      </a>
                    ) : null}
                    <p className="tiny muted topup-method-pill">
                      <Badge tone="outline">{t.methods[orderMethod(activeOrder)]}</Badge>
                      <span>{formatNumber(activeOrder.credits)} {t.unit}</span>
                    </p>
                  </div>
                </div>

                <p className="notice topup-poll-status" role="status">
                  <RefreshCw size={14} className="spin" aria-hidden="true" />
                  <span>{t.pollingLine}</span>
                </p>

                <div className="button-row topup-footer-actions">
                  <button
                    type="button"
                    className="danger-text"
                    disabled={cancelOrder.isPending}
                    onClick={() => cancelOrder.mutate(activeOrder.id)}
                  >
                    {cancelOrder.isPending ? t.cancelling : t.cancelCurrent}
                  </button>
                  <button type="button" className="secondary" onClick={resetToSelect}>
                    {t.backToList}
                  </button>
                </div>
              </>
            )}

            {activeOrder && effectiveStatus === "PAID" && (
              <div className="topup-outcome is-paid" role="status">
                <CheckCircle2 size={32} aria-hidden="true" />
                <h3>{t.paidTitle(activeOrder.credits)}</h3>
                {paidBalance.data && <p>{t.newBalance(paidBalance.data.available)}</p>}
                <div className="button-row">
                  <button type="button" className="primary" onClick={onClose}>
                    {t.done}
                  </button>
                </div>
              </div>
            )}

            {activeOrder && effectiveStatus === "FAILED" && (
              <div className="topup-outcome is-failed" role="alert">
                <XCircle size={32} aria-hidden="true" />
                <h3>{t.failedTitle}</h3>
                <p className="muted">{t.failedBody}</p>
                <div className="button-row">
                  <button type="button" className="primary" onClick={resetToSelect}>
                    {t.createNew}
                  </button>
                </div>
              </div>
            )}

            {activeOrder && effectiveStatus === "AMOUNT_MISMATCH" && (
              <div className="topup-outcome is-mismatch" role="alert">
                <AlertTriangle size={32} aria-hidden="true" />
                <h3>{t.mismatchTitle}</h3>
                <p className="muted">{t.mismatchBody}</p>
                <div className="button-row">
                  <button type="button" className="primary" onClick={resetToSelect}>
                    {t.createNew}
                  </button>
                </div>
              </div>
            )}

            {activeOrder && effectiveStatus === "EXPIRED" && (
              <div className="topup-outcome is-expired" role="status">
                <Clock size={32} aria-hidden="true" />
                <h3>{t.expiredTitle}</h3>
                <p className="muted">{t.expiredBody}</p>
                <div className="button-row">
                  <button
                    type="button"
                    className="secondary"
                    disabled={orderQuery.isFetching}
                    onClick={() => {
                      setGracePollUntil(Date.now() + 2 * 60 * 1000);
                      void orderQuery.refetch();
                    }}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    {orderQuery.isFetching ? t.checkingAgain : t.checkAgain}
                  </button>
                  <button type="button" className="primary" onClick={resetToSelect}>
                    {t.createNew}
                  </button>
                </div>
              </div>
            )}

            {activeOrder && effectiveStatus === "CANCELLED" && (
              <div className="topup-outcome is-cancelled" role="status">
                <XCircle size={32} aria-hidden="true" />
                <h3>{t.cancelledTitle}</h3>
                <p className="muted">{t.cancelledBody}</p>
                <div className="button-row">
                  <button type="button" className="primary" onClick={resetToSelect}>
                    {t.createNew}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
