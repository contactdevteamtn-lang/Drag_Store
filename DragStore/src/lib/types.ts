/**
 * Domain types returned by the DragStore API (see backend/src/lib/types.ts).
 * All monetary values are integers in millimes (1 DT = 1000 millimes).
 */
export type Millimes = number;
export type Role = "admin" | "seller";
export type VatRate = 0 | 7 | 13 | 19;
export const VAT_RATES: VatRate[] = [0, 7, 13, 19];

export interface StoreSettings {
  id: "store";
  name: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  taxId: string; // Matricule fiscal
  tradeRegister: string; // Registre de commerce
  timbre: Millimes;
  applyTimbre: boolean;
  invoicePrefix: string;
  invoiceYear: number;
  invoiceSeq: number;
  ticketFooter: string;
  /** Max discount (%) a seller may grant, per line or global. */
  sellerMaxDiscountPct: number;
  /** Notify when a customer owes at least this amount... */
  creditAlertAmount: Millimes;
  /** ...unpaid for at least this many days. */
  creditAlertDays: number;
  seededAt: number;
}

export type CategoryIcon =
  | "spray"
  | "washing"
  | "sparkles"
  | "bath"
  | "brush"
  | "paint"
  | "bug"
  | "paper"
  | "wheat"
  | "soda"
  | "milk"
  | "cookie"
  | "baby";

export interface Category {
  id: string;
  name: string;
  nameAr: string;
  hue: number; // oklch hue used for the product visuals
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
  purchasePrice: Millimes; // HT — always 0 for sellers (redacted by the server)
  salePrice: Millimes; // TTC
  vatRate: VatRate;
  stock: number;
  minStock: number;
  image?: string | undefined; // small data URL (WebP, 320 px max)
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
  unitPrice: Millimes; // TTC
  discountPct: number;
  vatRate: VatRate;
  purchasePrice: Millimes;
  total: Millimes; // TTC after all discounts
}

export interface VatLine {
  rate: VatRate;
  base: Millimes;
  amount: Millimes;
}

export type PaymentMethod = "cash" | "card" | "credit";
export type SaleStatus = "paid" | "cancelled";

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
  /** Cash handed over (cash sale) or down payment (credit sale). */
  cashReceived: Millimes;
  change: Millimes;
  /** Amount put on the customer's account (credit sales). */
  creditAmount: Millimes;
  customerId?: number | undefined;
  customerName?: string | undefined;
  status: SaleStatus;
  cancelledAt?: number | undefined;
  cancelledBy?: string | undefined;
  cancelReason?: string | undefined;
}

export type MovementType = "initial" | "sale" | "restock" | "adjustment" | "cancel";

export interface StockMovement {
  id: number;
  productId: number;
  date: number;
  type: MovementType;
  qty: number; // signed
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

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  hue: number;
}

/** Login-screen profile (public endpoint: no username, no secret). */
export interface Profile {
  id: number;
  displayName: string;
  role: Role;
  hue: number;
}

export interface BackupInfo {
  file: string;
  date: number;
  size: number;
}

export interface AdminStats {
  products: number;
  sales: number;
  movements: number;
  customers: number;
  demoResetAllowed: boolean;
  lastBackup: BackupInfo | null;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  note: string;
  /** 0 = no limit */
  creditLimit: Millimes;
  active: boolean;
  createdAt: number;
  /** What the customer owes (credit sales minus payments). */
  balance: Millimes;
  /** Oldest credit sale not yet covered by payments. */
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

export interface CustomerSaleSummary {
  id: number;
  number: string;
  date: number;
  totalTTC: Millimes;
  cashReceived: Millimes;
  creditAmount: Millimes;
  status: SaleStatus;
  userName: string;
}

export interface CustomerDetail {
  customer: Customer;
  sales: CustomerSaleSummary[];
  payments: CustomerPayment[];
}

export type AlertKind = "out_of_stock" | "low_stock" | "credit";

export interface StoreAlert {
  id: string;
  kind: AlertKind;
  severity: "critical" | "warning";
  refId: number;
  title: string;
  value: number;
  threshold: number;
  since?: number | undefined;
}

export interface RelayScan {
  seq: number;
  code: string;
  at: number;
  from: string;
}
