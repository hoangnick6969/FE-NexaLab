import { useEffect, useRef } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, isApiError, mutate } from "../../lib/api";
import { getLocale } from "../../i18n";
import { isKnownPaymentError, orderPollInterval, paymentErrorText, type SimulateOutcome } from "./payment-view";

export type { SimulateOutcome } from "./payment-view";

export type PaymentProvider = "MOMO" | "PAYPAL" | "FAKE";
export type PayChannel = PaymentProvider;
export type OrderStatus = "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED" | "AMOUNT_MISMATCH";

export interface CreditPack {
  id: string;
  credits: number;
  priceVnd: number;
  usd: { amountCents: number; rateVndPerUsd: number };
}

export interface CreditPacksResponse {
  enabled: boolean;
  packs: CreditPack[];
  providers: PaymentProvider[];
  mode: "fake" | "sandbox";
}

export interface Order {
  id: string;
  packId: string;
  credits: number;
  priceVnd: number;
  provider: PaymentProvider;
  status: OrderStatus;
  currency: "VND" | "USD";
  amountMinor: number;
  rateVndPerUsd: number | null;
  expiresAt: string;
  paidAt: string | null;
  payUrl: string | null;
  qrDataUrl?: string;
  createdAt: string;
}

export interface MyOrdersResponse {
  items: Order[];
  nextCursor: string | null;
}

export interface SimulatePaymentResult {
  outcome: string;
  order: Order;
}

/** Known payment codes use the screen copy; other payment failures use the generic line. Network errors stay as-is. */
export function shownPaymentError(error: unknown): unknown {
  if (!isApiError(error) || error.code === "NETWORK_ERROR") return error;
  const copy = paymentErrorText();
  const message = isKnownPaymentError(error.code) ? copy[error.code] : copy.generic;
  return new ApiError(error.status, error.code, message, error.details);
}

export function availableMethods(data: CreditPacksResponse | undefined): PaymentProvider[] {
  return data?.providers ?? [];
}

export function orderMethod(order: Order): PaymentProvider {
  return order.provider;
}

/** `idempotencyKey` is the header, not part of the body (the create route is strict). */
export function createOrderPayload(packId: string, method: PaymentProvider, idempotencyKey?: string) {
  return { packId, provider: method, idempotencyKey };
}

const enc = encodeURIComponent;

export function useCreditPacks() {
  return useQuery({
    queryKey: ["topup", "packs"],
    queryFn: () => api<CreditPacksResponse>("/credit-packs"),
    staleTime: 60_000,
  });
}

export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { packId: string; provider: PaymentProvider; idempotencyKey?: string }) => {
      const { idempotencyKey: key, ...body } = input;
      return mutate<Order>("/me/credit-orders", "POST", body, key);
    },
    onSuccess: (order) => {
      qc.setQueryData(["topup", "order", order.id], order);
      void qc.invalidateQueries({ queryKey: ["topup", "orders"] });
    },
    onError: (error) => {
      if (isApiError(error, "PAYMENT_TOO_MANY_PENDING")) void qc.invalidateQueries({ queryKey: ["topup", "orders"] });
    },
  });
}

export function useOrder(
  id: string | null | undefined,
  options?: { enabled?: boolean; pollWhilePending?: boolean; gracePollUntil?: number },
) {
  const qc = useQueryClient();
  const enabled = Boolean(id) && (options?.enabled ?? true);
  const pollWhilePending = options?.pollWhilePending ?? true;
  const gracePollUntil = options?.gracePollUntil ?? 0;
  const query = useQuery({
    queryKey: ["topup", "order", id],
    enabled,
    queryFn: () => api<Order>(`/me/credit-orders/${enc(id!)}`),
    refetchInterval: (current) => (pollWhilePending ? orderPollInterval(current.state.data?.status, gracePollUntil, Date.now()) : false),
    refetchIntervalInBackground: false,
  });
  const refetch = query.refetch;
  useEffect(() => {
    if (!enabled || !id) return;
    const onCheck = () => {
      if (document.visibilityState === "hidden") return;
      void refetch();
    };
    document.addEventListener("visibilitychange", onCheck);
    window.addEventListener("focus", onCheck);
    return () => {
      document.removeEventListener("visibilitychange", onCheck);
      window.removeEventListener("focus", onCheck);
    };
  }, [enabled, id, refetch]);
  const paidId = query.data?.status === "PAID" ? query.data.id : null;
  const credited = useRef<string | null>(null);
  useEffect(() => {
    if (!paidId || credited.current === paidId) return;
    credited.current = paidId;
    void qc.invalidateQueries({ queryKey: ["my-credits"] });
  }, [paidId, qc]);
  return query;
}

export function useMyOrders(cursor?: string | null) {
  const query = useInfiniteQuery({
    queryKey: ["topup", "orders"],
    queryFn: ({ pageParam }) => api<MyOrdersResponse>(`/me/credit-orders${pageParam ? `?cursor=${enc(pageParam)}` : ""}`),
    initialPageParam: (cursor ?? null) as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  return {
    ...query,
    data: query.data ? { items, nextCursor: query.data.pages[query.data.pages.length - 1]?.nextCursor ?? null } : undefined,
  };
}

function rememberOrder(qc: ReturnType<typeof useQueryClient>, order: Order) {
  qc.setQueryData(["topup", "order", order.id], (prev: Order | undefined) => ({ ...order, qrDataUrl: order.qrDataUrl ?? prev?.qrDataUrl }));
  void qc.invalidateQueries({ queryKey: ["topup", "orders"] });
  if (order.status === "PAID") void qc.invalidateQueries({ queryKey: ["my-credits"] });
}

export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => api<Order>(`/me/credit-orders/${enc(orderId)}/cancel`, "POST", {}),
    onSuccess: (order) => rememberOrder(qc, order),
  });
}

export function useCaptureOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => api<Order>(`/me/credit-orders/${enc(orderId)}/capture`, "POST", {}),
    onSuccess: (order) => rememberOrder(qc, order),
  });
}

export function useSimulatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, outcome }: { orderId: string; outcome: SimulateOutcome }) =>
      api<SimulatePaymentResult>(`/dev/payments/${enc(orderId)}/simulate`, "POST", { outcome }),
    onSuccess: (res) => rememberOrder(qc, res.order),
  });
}
