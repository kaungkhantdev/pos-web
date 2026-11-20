// TODO: replace with data/reports.service.ts → GET /api/reports/{type}?from=&to=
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

export const SUMMARY: Record<Period, Summary> = {
  today: {
    gross: 24580,
    grossChange: 12.5,
    profitChange: 2.4,
    orders: 146,
    ordersChange: 6.0,
    avgChange: 4.1,
  },
  week: {
    gross: 168400,
    grossChange: 7.2,
    profitChange: 4.8,
    orders: 1036,
    ordersChange: 5.5,
    avgChange: 1.6,
  },
  month: {
    gross: 612940,
    grossChange: 5.4,
    profitChange: 3.1,
    orders: 3842,
    ordersChange: 8.1,
    avgChange: -1.2,
  },
  year: {
    gross: 6840200,
    grossChange: 14.9,
    profitChange: 11.2,
    orders: 43120,
    ordersChange: 12.7,
    avgChange: 1.9,
  },
};

export const DAILY_TREND = {
  badge: 'Daily sales · Last 7 days',
  labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  values: [13500, 19500, 16500, 27000, 21000, 24000, 18000],
};

export const MONTHLY_TREND = {
  badge: 'Monthly sales · This year',
  labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  values: [
    480200, 512400, 498100, 530600, 601300, 575800, 612940, 588000, 556400, 571900, 598300, 614300,
  ],
};

// Month figures; other periods are scaled from these
export const PRODUCTS = [
  { name: 'Chicken Rice Set', units: 412, revenue: 49440 },
  { name: 'Salmon Nigiri', units: 388, revenue: 31040 },
  { name: 'Iced Coffee', units: 356, revenue: 19580 },
  { name: 'Pad Thai', units: 301, revenue: 33110 },
  { name: 'Green Curry', units: 264, revenue: 31680 },
  { name: 'Spring Rolls', units: 240, revenue: 21600 },
  { name: 'Tom Yum Goong', units: 198, revenue: 27720 },
  { name: 'Mango Sticky Rice', units: 152, revenue: 18240 },
];

export const STAFF = [
  { name: 'Nok Phan', role: 'Cashier', orders: 642, sales: 98240 },
  { name: 'Aran Kit', role: 'Waiter', orders: 518, sales: 82910 },
  { name: 'Mali Thong', role: 'Cashier', orders: 476, sales: 71330 },
  { name: 'Ploy Suk', role: 'Waiter', orders: 402, sales: 64150 },
  { name: 'Dao Rung', role: 'Cashier', orders: 288, sales: 45870 },
];

export const INGREDIENT_USAGE = [
  { name: 'Chicken Breast', used: 128, unit: 'kg', cost: 12800 },
  { name: 'Salmon Fillet', used: 76, unit: 'kg', cost: 22800 },
  { name: 'Coffee Beans', used: 54, unit: 'kg', cost: 9720 },
  { name: 'Jasmine Rice', used: 210, unit: 'kg', cost: 8400 },
];

// ---------- Profit (V13 cost tracking) ----------
// TODO: GET /api/reports/profit?from=&to= — sums over paid orders whose total_cost is set:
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

/** month figures; other periods are scaled from these */
export const PROFIT: ProfitSummary = {
  grossSales: 611040,
  discounts: 18330,
  taxIncluded: 38775,
  cost: 166180,
  orders: 3830,
  uncostedOrders: 12,
};

/** month, per menu item: net sales exclude VAT; order discounts aren't split across items */
export const PROFIT_ITEMS = [
  { name: 'Chicken Rice Set', sold: 412, netSales: 46206, cost: 12195 },
  { name: 'Salmon Nigiri', sold: 388, netSales: 29009, cost: 11019 },
  { name: 'Iced Coffee', sold: 356, netSales: 18299, cost: 7796 },
  { name: 'Pad Thai', sold: 301, netSales: 30944, cost: 13244 },
  { name: 'Green Curry', sold: 264, netSales: 29607, cost: 6310 },
  { name: 'Mango Sticky Rice', sold: 152, netSales: 17047, cost: 6840 },
];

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

/** today's paid orders, newest first */
export const PROFIT_ORDERS: ProfitOrder[] = [
  { orderNo: 'ORD-1042', at: '2026-07-07T12:31:00', type: 'Dine-in · T6', items: 4, netSales: 645, cost: 172.4 },
  { orderNo: 'ORD-1041', at: '2026-07-07T12:18:00', type: 'Takeaway', items: 2, netSales: 205.61, cost: 49.6 },
  { orderNo: 'ORD-1040', at: '2026-07-07T12:05:00', type: 'Dine-in · T2', items: 3, netSales: 280.37, cost: 116.2 },
  { orderNo: 'ORD-1039', at: '2026-07-07T11:52:00', type: 'Delivery', items: 5, netSales: 514.02, cost: 139.8 },
  {
    orderNo: 'ORD-1038', at: '2026-07-07T11:40:00', type: 'Dine-in · T4', items: 6, netSales: 280.37, cost: 168.9,
    tag: { label: '50% off', tone: 'bg-amber-50 text-amber-700' },
  },
  { orderNo: 'ORD-1037', at: '2026-07-07T11:26:00', type: 'Takeaway', items: 1, netSales: 112.15, cost: 29.6 },
  {
    orderNo: 'ORD-1036', at: '2026-07-07T11:10:00', type: 'Dine-in · T9', items: 2, netSales: 0, cost: 54,
    tag: { label: 'Comped', tone: 'bg-red-50 text-red-600' },
  },
];
