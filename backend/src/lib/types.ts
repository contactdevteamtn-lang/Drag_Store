/**
 * Domain types shared by the API. Shapes mirror the frontend's `src/lib/types.ts`.
 * All monetary values are integers in millimes (1 DT = 1000 millimes).
 */
export type Millimes = number;
export type Role = "admin" | "seller";
export type VatRate = 0 | 7 | 13 | 19;
export const VAT_RATES = [0, 7, 13, 19] as const;
export type PaymentMethod = "cash" | "card" | "credit";
export const PAYMENT_METHODS = ["cash", "card", "credit"] as const;
export type SaleStatus = "paid" | "cancelled";
export type MovementType = "initial" | "sale" | "restock" | "adjustment" | "cancel";
export const CATEGORY_ICONS = [
  "spray",
  "washing",
  "sparkles",
  "bath",
  "brush",
  "paint",
  "bug",
  "paper",
  "wheat",
  "soda",
  "milk",
  "cookie",
  "baby",
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

export interface StoreSettings {
  id: "store";
  name: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  taxId: string;
  tradeRegister: string;
  timbre: Millimes;
  applyTimbre: boolean;
  invoicePrefix: string;
  invoiceYear: number;
  invoiceSeq: number;
  ticketFooter: string;
  /** Max discount (line or global, %) a seller may grant. Admins are not capped. */
  sellerMaxDiscountPct: number;
  /** A customer balance at or above this amount (millimes)... */
  creditAlertAmount: Millimes;
  /** ...unpaid for at least this many days raises a notification. */
  creditAlertDays: number;
  seededAt: number;
}

export interface Category {
  id: string;
  name: string;
  nameAr: string;
  hue: number;
  icon: CategoryIcon;
}

export interface Product {
  id: number;
  barcode: string;
  name: string;
  nameAr: string;
  brand: string;
  format: string;
  categoryId: string;
  purchasePrice: Millimes;
  salePrice: Millimes;
  vatRate: VatRate;
  stock: number;
  minStock: number;
  image?: string | undefined;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  hue: number;
  active: boolean;
  createdAt: number;
}

export interface SaleLine {
  productId: number;
  barcode: string;
  name: string;
  nameAr: string;
  categoryId: string;
  qty: number;
  unitPrice: Millimes;
  discountPct: number;
  vatRate: VatRate;
  purchasePrice: Millimes;
  total: Millimes;
}

export interface VatLine {
  rate: VatRate;
  base: Millimes;
  amount: Millimes;
}

export interface Sale {
  id: number;
  number: string;
  date: number;
  userId: number;
  userName: string;
  lines: SaleLine[];
  itemsCount: number;
  gross: Millimes;
  discountTotal: Millimes;
  globalDiscountPct: number;
  totalHT: Millimes;
  totalVAT: Millimes;
  vatBreakdown: VatLine[];
  timbre: Millimes;
  totalTTC: Millimes;
  cost: Millimes;
  paymentMethod: PaymentMethod;
  /** Cash received (cash), or the down payment taken on a credit sale. */
  cashReceived: Millimes;
  change: Millimes;
  /** Amount left on the customer's account (credit sales only). */
  creditAmount: Millimes;
  customerId?: number | undefined;
  customerName?: string | undefined;
  status: SaleStatus;
  cancelledAt?: number | undefined;
  cancelledBy?: string | undefined;
  cancelReason?: string | undefined;
}

export interface StockMovement {
  id: number;
  productId: number;
  date: number;
  type: MovementType;
  qty: number;
  reference: string;
  userName: string;
}

export interface ActivityLog {
  id: number;
  date: number;
  userName: string;
  action: string;
  details: string;
}

/** The authenticated user attached to a request. */
export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  hue: number;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  note: string;
  /** 0 = no limit. */
  creditLimit: Millimes;
  active: boolean;
  createdAt: number;
  /** Credit sales (not cancelled) minus payments. Positive = the customer owes the store. */
  balance: Millimes;
  /** Date of the oldest credit sale not yet covered by payments (FIFO), or null when nothing is owed. */
  unpaidSince: number | null;
  lastPaymentAt: number | null;
}

export interface CustomerPayment {
  id: number;
  customerId: number;
  date: number;
  amount: Millimes;
  method: "cash" | "card";
  note: string;
  userName: string;
}

export type AlertKind = "out_of_stock" | "low_stock" | "credit";

export interface Alert {
  id: string;
  kind: AlertKind;
  severity: "critical" | "warning";
  /** productId or customerId */
  refId: number;
  title: string;
  /** stock / minStock for stock alerts, balance / days for credit alerts */
  value: number;
  threshold: number;
  since?: number | undefined;
}
