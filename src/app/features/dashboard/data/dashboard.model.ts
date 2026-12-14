// What the Dashboard shows; filled from GET /api/v1/dashboard (dashboard.service.ts)
export interface Stat {
  label: string;
  value: string;
  icon?: string;
  svg?: string[];
  badge: string;
  badgeClass: string;
  trendUp?: boolean;
  link?: string;
}

export type RevenueRange = 'week' | 'month' | 'year';

export interface RevenueData {
  labels: string[];
  values: number[]; // ฿k
  head: string;
  change: number;
  tip: string;
}

export interface CategorySale {
  name: string;
  orders: number;
  color: string; // legend dot
  from: string; // gradient
  to: string;
}

export interface LowStockItem {
  name: string;
  sku: string;
  left: number;
}

export type PaidStatus = 'paid' | 'refunded';

export interface RecentOrder {
  id: string;
  customer: string;
  amount: number;
  status: PaidStatus;
  time: string;
}

export interface PopularItem {
  name: string;
  sold: number;
  revenue: number;
  icon: string;
  tone: string;
}
