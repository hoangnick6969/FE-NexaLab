import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

export type PaymentProvider = "MOMO" | "PAYPAL" | "FAKE";
export type OrderStatus = "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED" | "AMOUNT_MISMATCH";

export interface AdminMonthlyRevenue {
  month: number;
  revenueVnd: number;
  paidOrders: number;
  creditsSold: number;
  usdCents: number;
}

export interface AdminPaymentSummaryResponse {
  year: number;
  months: AdminMonthlyRevenue[];
  totals: { revenueVnd: number; paidOrders: number; creditsSold: number; usdCents: number };
  currentMonth: { revenueVnd: number; previousRevenueVnd: number; changePct: number | null };
  needsReviewCount: number;
}

export interface AdminPaymentOrderRow {
  id: string;
  createdAt: string;
  paidAt: string | null;
  teacher: { id: string; fullName: string; email: string };
  packId: string;
  credits: number;
  priceVnd: number;
  provider: PaymentProvider;
  currency: "VND" | "USD";
  amountMinor: number;
  status: OrderStatus;
  providerTxnId: string | null;
  creditTransactionId: string | null;
}

export interface AdminPaymentOrdersResponse {
  items: AdminPaymentOrderRow[];
  nextCursor: string | null;
}

export type PaymentEventOutcome = "UNMATCHED" | "MISMATCH" | "REJECTED_SIGNATURE";

/** Review rows are id, order, gateway, outcome and time. The route does not return a payload, teacher or amounts. */
export interface AdminPaymentEvent {
  id: string;
  orderId: string | null;
  provider: PaymentProvider;
  outcome: PaymentEventOutcome;
  receivedAt: string;
}

export interface AdminPaymentEventsResponse {
  items: AdminPaymentEvent[];
  nextCursor: string | null;
}

export interface PaymentOrderFilters {
  month?: string;
  status?: string;
  provider?: string;
  q?: string;
  cursor?: string;
}

export function paymentOrdersQuery(filters: PaymentOrderFilters, cursor?: string) {
  const params = new URLSearchParams();
  if (filters.month) params.set("month", filters.month);
  if (filters.status) params.set("status", filters.status);
  if (filters.provider) params.set("provider", filters.provider);
  if (filters.q) params.set("q", filters.q);
  if (cursor) params.set("cursor", cursor);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function usePaymentSummary(year: number) {
  return useQuery({
    queryKey: ["admin", "payments", "summary", year],
    queryFn: () => api<AdminPaymentSummaryResponse>(`/admin/payments/summary?year=${year}`),
  });
}

export function usePaymentOrders(filters: PaymentOrderFilters) {
  const rest: PaymentOrderFilters = { month: filters.month, status: filters.status, provider: filters.provider, q: filters.q };
  return useInfiniteQuery({
    queryKey: ["admin", "payments", "orders", rest],
    queryFn: ({ pageParam }) => api<AdminPaymentOrdersResponse>(`/admin/payments/orders${paymentOrdersQuery(rest, pageParam)}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function usePaymentEvents(outcome = "") {
  return useInfiniteQuery({
    queryKey: ["admin", "payments", "events", outcome],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (outcome) params.set("outcome", outcome);
      if (pageParam) params.set("cursor", pageParam);
      const text = params.toString();
      return api<AdminPaymentEventsResponse>(`/admin/payments/events${text ? `?${text}` : ""}`);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
