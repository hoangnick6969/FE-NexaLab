import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleSlash,
  Clock,
  Coins,
  Download,
  Minus,
  ReceiptText,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
} from "lucide-react";
import { Badge, ErrorBox, Field } from "../../components/ui";
import { defineText, formatNumber } from "../../i18n";
import { downloadFile } from "../../lib/api";
import { LoadMore, QueryState, rowsOf, when } from "./admin-ui";
import { UserDetail } from "./Users";
import {
  paymentOrdersQuery,
  usePaymentEvents,
  usePaymentOrders,
  usePaymentSummary,
  type AdminPaymentEvent,
  type AdminPaymentOrderRow,
  type OrderStatus,
  type PaymentOrderFilters,
} from "./revenue-api";
import "./admin-revenue.css";

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const text = defineText({
  vi: {
    title: "Doanh thu nạp tín dụng",
    lead: "Chỉ tính các đơn đã thanh toán qua cổng thanh toán; quà khởi đầu và tín dụng do quản trị viên cấp không được tính.",
    year: "Năm",
    kpiMonth: "Doanh thu tháng này",
    kpiPaid: "Đơn đã thanh toán",
    kpiCredits: "Tín dụng đã bán",
    kpiReview: "Cần xem lại",
    inYear: (year: number) => `Trong năm ${year}`,
    reviewHint: "Sai số tiền + giao dịch không khớp đơn",
    changeUp: (pct: string) => `+${pct}% so với tháng trước`,
    changeDown: (pct: string) => `${pct}% so với tháng trước`,
    changeFlat: "Không đổi so với tháng trước",
    changeNone: "Tháng trước chưa có doanh thu",
    chartTitle: (year: number) => `Doanh thu theo tháng, ${year}`,
    chartTable: (year: number) => `Bảng doanh thu theo tháng năm ${year}`,
    monthShort: (m: number) => `T${m}`,
    monthLong: (m: number, y: number) => `Tháng ${m}/${y}`,
    month: "Tháng",
    revenue: "Doanh thu",
    paidOrders: "Đơn đã thanh toán",
    creditsSold: "Tín dụng đã bán",
    ordersTitle: "Đơn nạp tín dụng",
    filters: "Lọc đơn nạp",
    status: "Trạng thái",
    gateway: "Cổng",
    search: "Tìm kiếm (mã đơn, giáo viên, mã giao dịch)",
    all: "Tất cả",
    exportCsv: "Xuất CSV",
    orderId: "Mã đơn",
    teacher: "Giáo viên",
    pack: "Gói",
    amount: "Số tiền",
    createdAt: "Tạo lúc",
    paidAt: "Thanh toán lúc",
    txn: "Mã giao dịch",
    creditsUnit: (n: string) => `${n} tín dụng`,
    openTeacher: (name: string) => `Mở hồ sơ của ${name}`,
    reviewTitle: "Cần xem lại",
    reviewLead: "Thông báo thanh toán bị sai số tiền, không khớp đơn nào, hoặc sai chữ ký. Không có thông báo nào ở đây được tự động cộng tín dụng.",
    occurredAt: "Thời điểm",
    outcome: "Kết quả",
    exporting: "Đang xuất…",
    statuses: {
      PENDING: "Đang chờ",
      PAID: "Đã thanh toán",
      FAILED: "Thất bại",
      EXPIRED: "Hết hạn",
      CANCELLED: "Đã huỷ",
      AMOUNT_MISMATCH: "Sai số tiền",
    } as Record<OrderStatus, string>,
    gateways: { MOMO: "MoMo", PAYPAL: "PayPal", FAKE: "Giả lập" } as Record<string, string>,
    outcomes: {
      AMOUNT_MISMATCH: "Sai số tiền",
      MISMATCH: "Sai số tiền",
      UNMATCHED: "Không khớp đơn",
      REJECTED_SIGNATURE: "Sai chữ ký",
    } as Record<string, string>,
  },
  en: {
    title: "Credit top-up revenue",
    lead: "Counts only orders paid through a payment gateway; starter gifts and administrator grants are not included.",
    year: "Year",
    kpiMonth: "Revenue this month",
    kpiPaid: "Paid orders",
    kpiCredits: "Credits sold",
    kpiReview: "Needs review",
    inYear: (year: number) => `In ${year}`,
    reviewHint: "Amount mismatches + unmatched payments",
    changeUp: (pct: string) => `+${pct}% vs last month`,
    changeDown: (pct: string) => `${pct}% vs last month`,
    changeFlat: "Unchanged vs last month",
    changeNone: "No revenue last month",
    chartTitle: (year: number) => `Monthly revenue, ${year}`,
    chartTable: (year: number) => `Monthly revenue table for ${year}`,
    monthShort: (m: number) => EN_MONTHS[m - 1] ?? String(m),
    monthLong: (m: number, y: number) => `${EN_MONTHS[m - 1] ?? m} ${y}`,
    month: "Month",
    revenue: "Revenue",
    paidOrders: "Paid orders",
    creditsSold: "Credits sold",
    ordersTitle: "Credit top-up orders",
    filters: "Filter orders",
    status: "Status",
    gateway: "Gateway",
    search: "Search (order id, teacher, transaction id)",
    all: "All",
    exportCsv: "Export CSV",
    orderId: "Order id",
    teacher: "Teacher",
    pack: "Pack",
    amount: "Amount",
    createdAt: "Created",
    paidAt: "Paid",
    txn: "Transaction id",
    creditsUnit: (n: string) => `${n} credits`,
    openTeacher: (name: string) => `Open ${name}'s account`,
    reviewTitle: "Needs review",
    reviewLead: "Payment notifications with a wrong amount, no matching order, or an invalid signature. None of these granted credits automatically.",
    occurredAt: "Time",
    outcome: "Outcome",
    exporting: "Exporting…",
    statuses: {
      PENDING: "Pending",
      PAID: "Paid",
      FAILED: "Failed",
      EXPIRED: "Expired",
      CANCELLED: "Cancelled",
      AMOUNT_MISMATCH: "Amount mismatch",
    },
    gateways: { MOMO: "MoMo", PAYPAL: "PayPal", FAKE: "Simulated" },
    outcomes: {
      AMOUNT_MISMATCH: "Amount mismatch",
      MISMATCH: "Amount mismatch",
      UNMATCHED: "No matching order",
      REJECTED_SIGNATURE: "Invalid signature",
    },
  },
});

const STATUS_ORDER: OrderStatus[] = ["PAID", "PENDING", "AMOUNT_MISMATCH", "FAILED", "EXPIRED", "CANCELLED"];
const GATEWAYS = ["MOMO", "PAYPAL", "FAKE"];

/** VND with the đồng sign; integers only. */
const vnd = (value: number) => `${formatNumber(value)} ₫`;
/** USD from integer cents without floats (R-8). */
const usd = (cents: number) => `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

function OrderStatusBadge({ status, label }: { status: OrderStatus; label: string }) {
  const map: Record<OrderStatus, [string, JSX.Element]> = {
    PAID: ["passed", <CheckCircle2 size={13} aria-hidden key="i" />],
    PENDING: ["outline", <Clock size={13} aria-hidden key="i" />],
    AMOUNT_MISMATCH: ["not_passed", <AlertTriangle size={13} aria-hidden key="i" />],
    FAILED: ["not_passed", <XCircle size={13} aria-hidden key="i" />],
    EXPIRED: ["outline", <CircleSlash size={13} aria-hidden key="i" />],
    CANCELLED: ["outline", <Ban size={13} aria-hidden key="i" />],
  };
  const [tone, icon] = map[status] ?? ["outline", null];
  return (
    <Badge tone={tone}>
      <span className="admin-status">
        {icon}
        {label}
      </span>
    </Badge>
  );
}

function OutcomeBadge({ outcome, label }: { outcome: string; label: string }) {
  const icon = outcome === "REJECTED_SIGNATURE" ? <ShieldAlert size={13} aria-hidden /> : <AlertTriangle size={13} aria-hidden />;
  return (
    <Badge tone={outcome === "UNMATCHED" ? "partial" : "not_passed"}>
      <span className="admin-status">
        {icon}
        {label}
      </span>
    </Badge>
  );
}

function vnYearMonth(date = new Date()) {
  const formatted = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" }).format(date);
  const [year, month] = formatted.split("-");
  return { year: Number(year), month: `${year}-${month}` };
}

/** Admin revenue (F3). Figures come from the payment admin routes; the CSV is the server file. */
export default function AdminRevenue() {
  const t = text();
  const now = vnYearMonth();
  const years = [now.year, now.year - 1, now.year - 2];
  const [year, setYear] = useState(now.year);
  const [filters, setFilters] = useState<Required<Omit<PaymentOrderFilters, "cursor">>>({ month: now.month, status: "", provider: "", q: "" });
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);

  const summary = usePaymentSummary(year);
  const orderFilters = useMemo(() => {
    const out: PaymentOrderFilters = {};
    if (filters.month.trim()) out.month = filters.month.trim();
    if (filters.status.trim()) out.status = filters.status.trim();
    if (filters.provider.trim()) out.provider = filters.provider.trim();
    if (filters.q.trim()) out.q = filters.q.trim();
    return out;
  }, [filters]);
  const orders = usePaymentOrders(orderFilters);
  const events = usePaymentEvents();
  const rows = rowsOf(orders) as AdminPaymentOrderRow[];
  const eventRows = rowsOf(events) as AdminPaymentEvent[];

  const s = summary.data;
  const maxRevenue = Math.max(1, ...(s?.months ?? []).map((m) => m.revenueVnd));
  const change = s?.currentMonth.changePct ?? null;
  const changeText =
    change === null ? t.changeNone : change > 0 ? t.changeUp(formatNumber(change)) : change < 0 ? t.changeDown(formatNumber(change)) : t.changeFlat;
  const ChangeIcon = change === null || change === 0 ? Minus : change > 0 ? TrendingUp : TrendingDown;

  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    return { value: `${year}-${String(m).padStart(2, "0")}`, label: t.monthLong(m, year) };
  });

  const setYearAndResetMonth = (next: number) => {
    setYear(next);
    setFilters((f) => (f.month.startsWith(`${next}-`) ? f : { ...f, month: `${next}-01` }));
  };

  const exportCsv = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await downloadFile(`/admin/payments/orders.csv${paymentOrdersQuery(orderFilters)}`, "doanh-thu.csv");
    } catch (error) {
      setExportError(error);
    } finally {
      setExporting(false);
    }
  };

  const teacherButton = (teacher: { id: string; fullName: string; email: string }) => (
    <button type="button" className="text-button rev-teacher" onClick={() => setTeacherId(teacher.id)} aria-label={t.openTeacher(teacher.fullName)}>
      <span>{teacher.fullName}</span>
      <small className="muted">{teacher.email}</small>
    </button>
  );

  return (
    <div className="rev">
      <section className="panel rev-summary" aria-labelledby="rev-title">
        <div className="admin-head">
          <div>
            <h2 id="rev-title">{t.title}</h2>
            <p className="tiny muted rev-lead">{t.lead}</p>
          </div>
          <label className="field rev-year">
            <span>{t.year}</span>
            <select value={year} onChange={(e) => setYearAndResetMonth(Number(e.target.value))}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        </div>

        <QueryState query={summary}>
          {s && (
            <>
              <div className="rev-kpis">
                <div className="rev-kpi">
                  <span className="rev-kpi-label">
                    <Wallet size={15} aria-hidden /> {t.kpiMonth}
                  </span>
                  <strong>{vnd(s.currentMonth.revenueVnd)}</strong>
                  <span className={`rev-change${change === null ? " is-none" : change > 0 ? " is-up" : change < 0 ? " is-down" : ""}`}>
                    <ChangeIcon size={13} aria-hidden /> {changeText}
                  </span>
                </div>
                <div className="rev-kpi">
                  <span className="rev-kpi-label">
                    <ReceiptText size={15} aria-hidden /> {t.kpiPaid}
                  </span>
                  <strong>{formatNumber(s.totals.paidOrders)}</strong>
                  <span className="tiny muted">{t.inYear(s.year)}</span>
                </div>
                <div className="rev-kpi">
                  <span className="rev-kpi-label">
                    <Coins size={15} aria-hidden /> {t.kpiCredits}
                  </span>
                  <strong>{formatNumber(s.totals.creditsSold)}</strong>
                  <span className="tiny muted">{t.inYear(s.year)}</span>
                </div>
                <div className={`rev-kpi${s.needsReviewCount > 0 ? " is-alert" : ""}`}>
                  <span className="rev-kpi-label">
                    <AlertTriangle size={15} aria-hidden /> {t.kpiReview}
                  </span>
                  <strong>{formatNumber(s.needsReviewCount)}</strong>
                  <span className="tiny muted">{t.reviewHint}</span>
                </div>
              </div>

              <figure className="rev-chart">
                <figcaption className="rev-chart-title">{t.chartTitle(s.year)}</figcaption>
                <div className="rev-bars" aria-hidden="true">
                  {s.months.map((m) => {
                    const pct = Math.round((m.revenueVnd / maxRevenue) * 100);
                    return (
                      <div className="rev-bar-col" key={m.month} title={`${t.monthLong(m.month, s.year)}: ${vnd(m.revenueVnd)}`}>
                        <div className="rev-bar-track">
                          <div className={`rev-bar${m.revenueVnd === 0 ? " is-zero" : ""}`} style={{ height: `${Math.max(pct, m.revenueVnd > 0 ? 2 : 0)}%` }} />
                        </div>
                        <span className="rev-bar-label">{t.monthShort(m.month)}</span>
                      </div>
                    );
                  })}
                </div>
                <table className="visually-hidden">
                  <caption>{t.chartTable(s.year)}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t.month}</th>
                      <th scope="col">{t.revenue}</th>
                      <th scope="col">{t.paidOrders}</th>
                      <th scope="col">{t.creditsSold}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.months.map((m) => (
                      <tr key={m.month}>
                        <th scope="row">{t.monthLong(m.month, s.year)}</th>
                        <td>{vnd(m.revenueVnd)}</td>
                        <td>{formatNumber(m.paidOrders)}</td>
                        <td>{formatNumber(m.creditsSold)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </figure>
            </>
          )}
        </QueryState>
      </section>

      <section className="panel rev-orders" aria-labelledby="rev-orders-title">
        <div className="admin-head">
          <h2 id="rev-orders-title">{t.ordersTitle}</h2>
          <button type="button" className="secondary rev-export" onClick={() => void exportCsv()} disabled={exporting}>
            <Download size={15} aria-hidden /> {exporting ? t.exporting : t.exportCsv}
          </button>
        </div>
        <ErrorBox error={exportError} />
        <form className="admin-filters" onSubmit={(e) => e.preventDefault()} aria-label={t.filters}>
          <label className="field">
            <span>{t.month}</span>
            <select value={filters.month} onChange={(e) => setFilters({ ...filters, month: e.target.value })}>
              {monthOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t.status}</span>
            <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">{t.all}</option>
              {STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  {t.statuses[st]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t.gateway}</span>
            <select value={filters.provider} onChange={(e) => setFilters({ ...filters, provider: e.target.value })}>
              <option value="">{t.all}</option>
              {GATEWAYS.map((g) => (
                <option key={g} value={g}>
                  {t.gateways[g]}
                </option>
              ))}
            </select>
          </label>
          <Field label={t.search} type="search" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        </form>
        <QueryState query={orders} empty={!orders.isLoading && rows.length === 0}>
          <div className="rev-table-wrap">
            <table className="rev-table">
              <thead>
                <tr>
                  <th scope="col">{t.orderId}</th>
                  <th scope="col">{t.teacher}</th>
                  <th scope="col">{t.pack}</th>
                  <th scope="col">{t.amount}</th>
                  <th scope="col">{t.gateway}</th>
                  <th scope="col">{t.status}</th>
                  <th scope="col">{t.createdAt}</th>
                  <th scope="col">{t.paidAt}</th>
                  <th scope="col">{t.txn}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td data-label={t.orderId} className="rev-mono">{r.id}</td>
                    <td data-label={t.teacher}>{teacherButton(r.teacher)}</td>
                    <td data-label={t.pack}>{t.creditsUnit(formatNumber(r.credits))}</td>
                    <td data-label={t.amount} className="rev-num">
                      <span>
                        {vnd(r.priceVnd)}
                        {r.currency === "USD" && <small className="muted rev-sub">{usd(r.amountMinor)}</small>}
                      </span>
                    </td>
                    <td data-label={t.gateway}>{t.gateways[r.provider] ?? r.provider}</td>
                    <td data-label={t.status}>
                      <OrderStatusBadge status={r.status} label={t.statuses[r.status] ?? r.status} />
                    </td>
                    <td data-label={t.createdAt}>{when(r.createdAt)}</td>
                    <td data-label={t.paidAt}>{when(r.paidAt)}</td>
                    <td data-label={t.txn} className="rev-mono">{r.providerTxnId ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <LoadMore query={orders} />
        </QueryState>
      </section>

      <section className="panel rev-review" aria-labelledby="rev-review-title">
        <div className="admin-head">
          <h2 id="rev-review-title">
            {t.reviewTitle} {eventRows.length > 0 && <Badge tone="not_passed">{formatNumber(eventRows.length)}</Badge>}
          </h2>
        </div>
        <p className="tiny muted rev-lead">{t.reviewLead}</p>
        <QueryState query={events} empty={!events.isLoading && eventRows.length === 0}>
          <div className="rev-table-wrap">
            <table className="rev-table">
              <thead>
                <tr>
                  <th scope="col">{t.occurredAt}</th>
                  <th scope="col">{t.outcome}</th>
                  <th scope="col">{t.gateway}</th>
                  <th scope="col">{t.orderId}</th>
                </tr>
              </thead>
              <tbody>
                {eventRows.map((e) => (
                  <tr key={e.id}>
                    <td data-label={t.occurredAt}>{when(e.receivedAt)}</td>
                    <td data-label={t.outcome}>
                      <OutcomeBadge outcome={e.outcome} label={t.outcomes[e.outcome] ?? e.outcome} />
                    </td>
                    <td data-label={t.gateway}>{t.gateways[e.provider] ?? e.provider}</td>
                    <td data-label={t.orderId} className="rev-mono">{e.orderId ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <LoadMore query={events} />
        </QueryState>
      </section>

      {teacherId && <UserDetail id={teacherId} onClose={() => setTeacherId(null)} />}
    </div>
  );
}
