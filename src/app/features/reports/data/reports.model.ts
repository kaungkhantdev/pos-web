// What the Reports screen shows; filled from GET /api/v1/reports?period= (reports.service.ts)
export type ReportType = 'daily' | 'monthly' | 'menu' | 'staff' | 'ingredients' | 'profit';
export type Period = 'today' | 'week' | 'month' | 'year';
export type ReportSection = 'overview' | 'top' | 'products' | 'staff' | 'ingredients' | 'profit';

export const REPORT_TYPES: { key: ReportType; label: string; icon: string }[] = [
  { key: 'daily', label: 'Daily Sales', icon: 'hgi-calendar-03' },
  { key: 'monthly', label: 'Monthly Sales', icon: 'hgi-calendar-04' },
  { key: 'menu', label: 'Menu Sales', icon: 'hgi-restaurant-01' },
  { key: 'staff', label: 'Staff Sales', icon: 'hgi-user-multiple-02' },
  { key: 'ingredients', label: 'Ingredient Usage', icon: 'hgi-package' },
  { key: 'profit', label: 'Profit', icon: 'hgi-coins-01' },
];

/** which sections each report shows */
export const LAYOUT: Record<ReportType, ReportSection[]> = {
  daily: ['overview', 'top', 'ingredients'],
  monthly: ['overview', 'top'],
  menu: ['products'],
  staff: ['staff'],
  ingredients: ['ingredients'],
  profit: ['profit'],
};

export const PERIODS: { key: Period; label: string; compare: string }[] = [
  { key: 'month', label: 'This Month', compare: 'vs last month' },
  { key: 'today', label: 'Today', compare: 'vs yesterday' },
  { key: 'week', label: 'This Week', compare: 'vs last week' },
  { key: 'year', label: 'This Year', compare: 'vs last year' },
];

export interface Summary {
  gross: number;
  grossChange: number; // % vs previous period
  profitChange: number;
  orders: number;
  ordersChange: number;
  avgChange: number;
}

export interface Trend {
  badge: string;
  labels: string[];
  values: number[];
}

export interface ProductSales {
  name: string;
  units: number;
  revenue: number;
}

export interface StaffSales {
  name: string;
  role: string;
  orders: number;
  sales: number;
}

export interface IngredientUsage {
  name: string;
  used: number;
  unit: string;
  cost: number;
}

// ---------- Profit (V13 cost tracking) ----------
// Profit (V13 cost tracking), worked out by pos-api over paid orders whose total_cost is set:
//   grossSales = Σ subtotal, discounts = Σ discount_amount, taxIncluded = Σ tax_amount when the
//   store's prices include tax (else 0), cost = Σ total_cost. Orders with total_cost NULL (sold
//   before V13) are counted in uncostedOrders and left out of every figure.
// Staff wages, rent etc. aren't recorded in the POS, so this is gross profit, not net profit.

export interface ProfitSummary {
  grossSales: number;
  discounts: number;
  taxIncluded: number;
  cost: number;
  orders: number;
  uncostedOrders: number;
}

/** per menu item: net sales exclude VAT; order discounts aren't split across items */
export interface ProfitItem {
  name: string;
  sold: number;
  netSales: number;
  cost: number;
}

export interface ProfitOrder {
  orderNo: string;
  at: string; // ISO, paid at
  type: string; // Dine-in · T6
  items: number;
  /** after discounts, excluding VAT */
  netSales: number;
  /** orders.total_cost */
  cost: number;
  tag?: { label: string; tone: string };
}

/** everything the Reports page shows for one period */
export interface ReportData {
  summary: Summary;
  dailyTrend: Trend;
  monthlyTrend: Trend;
  products: ProductSales[];
  staff: StaffSales[];
  ingredientUsage: IngredientUsage[];
  profit: ProfitSummary;
  profitItems: ProfitItem[];
  /** paid orders, newest first */
  profitOrders: ProfitOrder[];
}

export const EMPTY_REPORT: ReportData = {
  summary: { gross: 0, grossChange: 0, profitChange: 0, orders: 0, ordersChange: 0, avgChange: 0 },
  dailyTrend: { badge: 'Daily sales · Last 7 days', labels: [], values: [] },
  monthlyTrend: { badge: 'Monthly sales · This year', labels: [], values: [] },
  products: [],
  staff: [],
  ingredientUsage: [],
  profit: { grossSales: 0, discounts: 0, taxIncluded: 0, cost: 0, orders: 0, uncostedOrders: 0 },
  profitItems: [],
  profitOrders: [],
};
