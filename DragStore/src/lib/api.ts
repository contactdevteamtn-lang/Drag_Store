import type {
  ActivityLog,
  AdminStats,
  BackupInfo,
  Category,
  Customer,
  CustomerDetail,
  RelayScan,
  StoreAlert,
  PaymentMethod,
  Product,
  Profile,
  Role,
  Sale,
  SessionUser,
  StockMovement,
  StoreSettings,
  User,
} from "@/lib/types";

/** Error returned by the API: `code` is stable (e.g. DUPLICATE_BARCODE), `message` is human-readable. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Called on any 401 so the UI can drop the session (set by the session store). */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

/**
 * API base URL. Empty (default): same origin, `/api` (served by the backend or the Vite proxy).
 * Interface hosted elsewhere (Vercel…): VITE_API_URL=https://my-api.onrender.com — with or
 * without the trailing `/api`.
 */
function apiBase(raw: string | undefined): string {
  const url = (raw ?? "").trim().replace(/\/+$/, "");
  if (!url) return "/api";
  return url.endsWith("/api") ? url : `${url}/api`;
}

const BASE = apiBase(import.meta.env["VITE_API_URL"] as string | undefined);

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      signal: signal ?? null,
      credentials: "include", // httpOnly session cookie; never readable from JS
      headers:
        body === undefined
          ? { Accept: "application/json" }
          : { Accept: "application/json", "Content-Type": "application/json" },
      body: body === undefined ? null : JSON.stringify(body),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError(0, "NETWORK_ERROR", "Serveur injoignable");
  }
  if (res.status === 204) return undefined as T;
  // A 200 that is not JSON means the request did not reach the API (e.g. a static host such as
  // Vercel answered with index.html because VITE_API_URL was missing at build time).
  if (res.ok && !res.headers.get("content-type")?.includes("application/json")) {
    throw new ApiError(0, "NOT_AN_API", "Serveur injoignable (l'adresse de l'API est incorrecte)");
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    if (res.status === 401 && path !== "/auth/login") onUnauthorized?.();
    throw new ApiError(res.status, err?.code ?? "HTTP_ERROR", err?.message ?? `HTTP ${res.status}`);
  }
  return data as T;
}

const get = <T>(path: string) => request<T>("GET", path);
const post = <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {});
const put = <T>(path: string, body: unknown) => request<T>("PUT", path, body);
const del = (path: string) => request<void>("DELETE", path);

/** Pick a profile on the login screen (userId) or type an identifier (username). */
export type LoginTarget = { userId: number } | { username: string };

export type ProductInput = Omit<Product, "id" | "createdAt" | "updatedAt">;
export type SettingsInput = Pick<
  StoreSettings,
  | "name"
  | "address"
  | "city"
  | "phone"
  | "email"
  | "taxId"
  | "tradeRegister"
  | "timbre"
  | "applyTimbre"
  | "invoicePrefix"
  | "ticketFooter"
  | "sellerMaxDiscountPct"
  | "creditAlertAmount"
  | "creditAlertDays"
>;
export interface CustomerInput {
  name: string;
  phone: string;
  note: string;
  creditLimit: number;
  active: boolean;
}
export interface UserInput {
  username: string;
  displayName: string;
  role: Role;
  secret?: string | undefined;
  hue: number;
  active: boolean;
}
export interface CheckoutInput {
  lines: { productId: number; qty: number; discountPct: number }[];
  globalDiscountPct: number;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  customerId?: number | undefined;
}

export const api = {
  auth: {
    profiles: () => get<Profile[]>("/auth/profiles"),
    /** Public: store name and the login picture chosen by the admin (null = default illustration). */
    branding: () => get<{ name: string; loginImage: string | null }>("/auth/branding"),
    login: (who: LoginTarget, secret: string) =>
      post<SessionUser>("/auth/login", { ...who, secret }),
    logout: () => post<void>("/auth/logout"),
    /** The signed-in user, or undefined (204) when there is no session. */
    me: () => get<SessionUser | undefined>("/auth/me"),
  },
  settings: {
    get: () => get<StoreSettings>("/settings"),
    update: (data: SettingsInput) => put<StoreSettings>("/settings", data),
    setLoginImage: (image: string | null) => put<void>("/settings/login-image", { image }),
  },
  categories: { list: () => get<Category[]>("/categories") },
  products: {
    list: (activeOnly = false) => get<Product[]>(`/products${activeOnly ? "?active=1" : ""}`),
    byBarcode: (code: string) => get<Product>(`/products/barcode/${encodeURIComponent(code)}`),
    create: (data: ProductInput) => post<Product>("/products", data),
    update: (id: number, data: ProductInput) => put<Product>(`/products/${id}`, data),
    remove: (id: number) => del(`/products/${id}`),
    movements: (id: number) => get<StockMovement[]>(`/products/${id}/movements`),
    adjustStock: (
      id: number,
      data: { type: "restock" | "adjustment"; qty: number; note: string },
    ) => post<Product>(`/products/${id}/stock`, data),
  },
  sales: {
    list: (from: number, to: number) =>
      get<Sale[]>(`/sales?from=${Math.floor(from)}&to=${Math.floor(to)}`),
    get: (id: number) => get<Sale>(`/sales/${id}`),
    create: (data: CheckoutInput) => post<Sale>("/sales", data),
    cancel: (id: number, reason: string) => post<Sale>(`/sales/${id}/cancel`, { reason }),
  },
  users: {
    list: () => get<User[]>("/users"),
    create: (data: UserInput) => post<User>("/users", data),
    update: (id: number, data: UserInput) => put<User>(`/users/${id}`, data),
    remove: (id: number) => del(`/users/${id}`),
  },
  customers: {
    list: () => get<Customer[]>("/customers"),
    get: (id: number) => get<CustomerDetail>(`/customers/${id}`),
    create: (data: CustomerInput) => post<Customer>("/customers", data),
    update: (id: number, data: CustomerInput) => put<Customer>(`/customers/${id}`, data),
    remove: (id: number) => del(`/customers/${id}`),
    pay: (id: number, data: { amount: number; method: "cash" | "card"; note: string }) =>
      post<CustomerDetail>(`/customers/${id}/payments`, data),
    removePayment: (id: number, paymentId: number) =>
      request<CustomerDetail>("DELETE", `/customers/${id}/payments/${paymentId}`),
  },
  alerts: { list: () => get<StoreAlert[]>("/alerts") },
  serverInfo: () => get<{ addresses: string[] }>("/server-info"),
  scanRelay: {
    open: () => post<{ code: string; expiresAt: number }>("/scan-relay"),
    check: (code: string) => get<{ ok: true }>(`/scan-relay/${code}`),
    send: (code: string, barcode: string) => post<void>(`/scan-relay/${code}/scans`, { barcode }),
    poll: (code: string, after: number, signal?: AbortSignal, wait = 25) =>
      request<{ seq: number; scans: RelayScan[] }>(
        "GET",
        `/scan-relay/${code}/scans?after=${after}&wait=${wait}`,
        undefined,
        signal,
      ),
    close: (code: string) => del(`/scan-relay/${code}`),
  },
  activity: { list: (limit = 60) => get<ActivityLog[]>(`/activity?limit=${limit}`) },
  admin: {
    stats: () => get<AdminStats>("/admin/stats"),
    wipe: () => post<void>("/admin/wipe"),
    resetDemo: () => post<void>("/admin/reset-demo"),
    backups: () => get<BackupInfo[]>("/admin/backups"),
    backupNow: () => post<BackupInfo>("/admin/backups"),
  },
};
