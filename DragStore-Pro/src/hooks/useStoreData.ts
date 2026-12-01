import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Category } from "@/lib/types";
import { useIsAdmin, useSession } from "@/store/session";

/** Query keys in one place so mutations can invalidate precisely. */
export const qk = {
  settings: ["settings"] as const,
  categories: ["categories"] as const,
  products: ["products"] as const,
  sales: ["sales"] as const,
  sale: (id: number) => ["sales", "detail", id] as const,
  movements: (productId: number) => ["products", "movements", productId] as const,
  users: ["users"] as const,
  activity: ["activity"] as const,
  stats: ["admin", "stats"] as const,
  profiles: ["profiles"] as const,
  customers: ["customers"] as const,
  customer: (id: number) => ["customers", "detail", id] as const,
  alerts: ["alerts"] as const,
  branding: ["branding"] as const,
};

const useAuthed = () => useSession((s) => s.user != null);

export function useSettings() {
  return useQuery({ queryKey: qk.settings, queryFn: api.settings.get, enabled: useAuthed() }).data;
}

export function useCategories() {
  const list =
    useQuery({
      queryKey: qk.categories,
      queryFn: api.categories.list,
      enabled: useAuthed(),
      staleTime: 5 * 60_000,
    }).data ?? [];
  const byId = new Map<string, Category>(list.map((c) => [c.id, c]));
  return { list, byId };
}

/** Polls so stock levels stay in sync across several tills. */
export function useProducts() {
  return (
    useQuery({
      queryKey: qk.products,
      queryFn: () => api.products.list(),
      enabled: useAuthed(),
      refetchInterval: 30_000,
    }).data ?? []
  );
}

export function useSales(from: number, to: number) {
  const valid = Number.isFinite(from) && Number.isFinite(to) && from <= to;
  return (
    useQuery({
      queryKey: [...qk.sales, "range", from, to],
      queryFn: () => api.sales.list(from, to),
      enabled: useAuthed() && valid,
      placeholderData: keepPreviousData,
    }).data ?? []
  );
}

export function useSale(id: number | null) {
  return (
    useQuery({
      queryKey: qk.sale(id ?? -1),
      queryFn: () => api.sales.get(id!),
      enabled: useAuthed() && id != null,
    }).data ?? null
  );
}

export function useMovements(productId: number | undefined) {
  return (
    useQuery({
      queryKey: qk.movements(productId ?? -1),
      queryFn: () => api.products.movements(productId!),
      enabled: useIsAdmin() && productId != null,
    }).data ?? []
  );
}

export function useUsers() {
  return (
    useQuery({ queryKey: qk.users, queryFn: api.users.list, enabled: useIsAdmin() }).data ?? []
  );
}

export function useActivity() {
  return (
    useQuery({ queryKey: qk.activity, queryFn: () => api.activity.list(60), enabled: useIsAdmin() })
      .data ?? []
  );
}

export function useAdminStats() {
  return useQuery({ queryKey: qk.stats, queryFn: api.admin.stats, enabled: useIsAdmin() }).data;
}

export function useProfiles() {
  // One quick retry only: the login screen must show "server down" fast, not after ~3 s of backoff.
  return useQuery({ queryKey: qk.profiles, queryFn: api.auth.profiles, retry: 1, retryDelay: 500 });
}

export function useCustomersQuery() {
  return useQuery({ queryKey: qk.customers, queryFn: api.customers.list, enabled: useAuthed() });
}

export function useCustomers() {
  return useCustomersQuery().data ?? [];
}

export function useCustomerDetail(id: number | null) {
  return useQuery({
    queryKey: qk.customer(id ?? -1),
    queryFn: () => api.customers.get(id!),
    enabled: useAuthed() && id != null,
  });
}

/** Stock and credit notifications; refreshed every minute and after each sale. */
export function useAlerts() {
  return (
    useQuery({
      queryKey: qk.alerts,
      queryFn: api.alerts.list,
      enabled: useAuthed(),
      refetchInterval: 60_000,
    }).data ?? []
  );
}

/** Login-screen branding (public, works before sign-in). */
export function useBranding() {
  return useQuery({
    queryKey: qk.branding,
    queryFn: api.auth.branding,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
