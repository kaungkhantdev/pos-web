import { Component, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  EMPTY_REPORT,
  LAYOUT,
  PERIODS,
  Period,
  REPORT_TYPES,
  ReportData,
  ReportType,
} from '../../data/reports.model';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { TrendChart } from '../../../../shared/components/trend-chart/trend-chart/trend-chart';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { ReportsService } from '../../data/reports.service';

const DAY = 86_400_000;

/** margins under this are shown in amber in the profit tables */
export const LOW_MARGIN = 60;

/** pill colour for a margin, by the rounded number shown (so 59.9% and 60.2% both read "60%" alike) */
export function marginTone(margin: number) {
  const m = Math.round(margin);
  if (m < 0) return 'bg-red-50 text-red-600';
  return m < LOW_MARGIN ? 'bg-amber-50 text-amber-700' : 'bg-green-50 text-green-700';
}
const TONES = [
  'bg-[#00c066]/10 text-[#00994f]',
  'bg-blue-50 text-blue-500',
  'bg-amber-50 text-amber-500',
  'bg-purple-50 text-purple-500',
];

/** current and previous date range for a period */
function periodRange(p: Period, now = new Date()) {
  const y = now.getFullYear(),
    m = now.getMonth(),
    d = now.getDate();
  switch (p) {
    case 'today':
      return {
        from: new Date(y, m, d),
        to: new Date(y, m, d),
        prevFrom: new Date(y, m, d - 1),
        prevTo: new Date(y, m, d - 1),
      };
    case 'week': {
      const start = d - ((now.getDay() + 6) % 7); // Monday
      return {
        from: new Date(y, m, start),
        to: new Date(y, m, start + 6),
        prevFrom: new Date(y, m, start - 7),
        prevTo: new Date(y, m, start - 1),
      };
    }
    case 'month':
      return {
        from: new Date(y, m, 1),
        to: new Date(y, m + 1, 0),
        prevFrom: new Date(y, m - 1, 1),
        prevTo: new Date(y, m, 0),
      };
    case 'year':
      return {
        from: new Date(y, 0, 1),
        to: new Date(y, 11, 31),
        prevFrom: new Date(y - 1, 0, 1),
        prevTo: new Date(y - 1, 11, 31),
      };
  }
}

@Component({
  selector: 'app-reports',
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, RouterLink, HeaderTools, TrendChart, BahtPipe],
  templateUrl: './reports.html',
  host: { class: 'block' },
})
export class Reports {
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private reportsService = inject(ReportsService);

  types = REPORT_TYPES;
  periods = PERIODS;
  updatedAt = new Date();

  report = signal<ReportType>('daily');
  period = signal<Period>('month');

  layout = computed(() => LAYOUT[this.report()]);
  reportLabel = computed(() => REPORT_TYPES.find((t) => t.key === this.report())!.label);
  periodInfo = computed(() => PERIODS.find((p) => p.key === this.period())!);
  range = computed(() => periodRange(this.period()));
  days = computed(() => Math.round((+this.range().to - +this.range().from) / DAY) + 1);

  /** GET /api/v1/reports?period=: figures for the chosen period, reloaded when it changes */
  readonly report$ = rxResource({
    params: () => this.period(),
    stream: ({ params }) => this.reportsService.get(params),
  });
  data = computed<ReportData>(() =>
    this.report$.hasValue() ? this.report$.value() : EMPTY_REPORT,
  );
  loading = this.report$.isLoading;

  // ---------- Overview ----------
  trend = computed(() =>
    this.report() === 'monthly' ? this.data().monthlyTrend : this.data().dailyTrend,
  );
  summary = computed(() => {
    const s = this.data().summary;
    return {
      ...s,
      profit: this.profit().profit,
      margin: this.profit().margin,
      avg: s.orders ? s.gross / s.orders : 0,
      perDay: s.orders / this.days(),
    };
  });

  // ---------- Lists ----------
  products = computed(() => [...this.data().products].sort((a, b) => b.units - a.units));
  maxUnits = computed(() => this.products()[0]?.units || 1);

  staff = computed(() => [...this.data().staff].sort((a, b) => b.sales - a.sales));
  maxSales = computed(() => this.staff()[0]?.sales || 1);

  ingredients = computed(() => {
    const rows = [...this.data().ingredientUsage].sort((a, b) => b.cost - a.cost);
    const total = rows.reduce((s, r) => s + r.cost, 0);
    return { total, rows: rows.map((r) => ({ ...r, share: total ? (r.cost / total) * 100 : 0 })) };
  });

  // ---------- Profit ----------
  // Gross profit = net sales (after discounts, excluding VAT) − cost of goods (orders.total_cost).
  profit = computed(() => {
    const sums = this.data().profit;
    const gross = sums.grossSales;
    const discounts = sums.discounts;
    const tax = sums.taxIncluded;
    const cost = sums.cost;
    const net = gross - discounts - tax;
    const profit = net - cost;
    const share = (n: number) => (gross ? (n / gross) * 100 : 0);
    return {
      gross,
      net,
      cost,
      profit,
      margin: net ? (profit / net) * 100 : 0,
      costRate: net ? (cost / net) * 100 : 0,
      orders: sums.orders,
      uncosted: sums.uncostedOrders,
      profitShare: Math.max(share(profit), 0),
      /** what comes off gross sales, in bar order */
      parts: [
        { label: 'Discounts', amount: discounts, color: 'bg-amber-400', note: '' },
        {
          label: 'VAT',
          amount: tax,
          color: 'bg-gray-300',
          note: 'Included in your prices, paid to the Revenue Department',
        },
      ].map((p) => ({ ...p, share: share(p.amount) })),
      costShare: share(cost),
    };
  });

  /** daily gross profit, from the sales trend at this period's margin on gross sales */
  profitTrend = computed(() => {
    const p = this.profit();
    const ratio = p.gross ? p.profit / p.gross : 0;
    const t = this.data().dailyTrend;
    return { labels: t.labels, values: t.values.map((v) => Math.round(v * ratio)) };
  });

  profitItems = computed(() => {
    return this.data()
      .profitItems.map(({ name, sold, netSales, cost }) => {
        const profit = netSales - cost;
        return {
          name,
          sold,
          netSales,
          cost,
          profit,
          margin: netSales ? (profit / netSales) * 100 : 0,
        };
      })
      .sort((a, b) => b.profit - a.profit);
  });

  orderSort = signal<'newest' | 'lowest'>('newest');
  profitOrders = computed(() => {
    const rows = this.data().profitOrders.map((o) => {
      const profit = Math.round((o.netSales - o.cost) * 100) / 100;
      return { ...o, profit, margin: o.netSales ? (profit / o.netSales) * 100 : null };
    });
    return this.orderSort() === 'lowest' ? [...rows].sort((a, b) => a.profit - b.profit) : rows;
  });
  marginTone = marginTone;
  lowMargin = LOW_MARGIN;

  // ---------- Helpers ----------
  tone(i: number) {
    return TONES[i % TONES.length];
  }

  initials(name: string) {
    const p = name.trim().split(/\s+/);
    return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  abs(n: number) {
    return Math.abs(n);
  }

  // ---------- Export ----------
  export() {
    const csv = this.csvRows()
      .map((row) =>
        row
          .map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c))
          .join(','),
      )
      .join('\n');
    // BOM so Excel opens Thai text correctly
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.report()}-${this.period()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast.success('Report exported', `${this.reportLabel()} has been downloaded as CSV.`);
  }

  private csvRows(): (string | number)[][] {
    switch (this.report()) {
      case 'daily':
      case 'monthly': {
        const t = this.trend();
        return [['Period', 'Sales (THB)'], ...t.labels.map((l, i) => [l, t.values[i]])];
      }
      case 'menu':
        return [
          ['Product', 'Units sold', 'Revenue (THB)'],
          ...this.products().map((p) => [p.name, p.units, p.revenue]),
        ];
      case 'staff':
        return [
          ['Staff', 'Role', 'Orders', 'Sales (THB)'],
          ...this.staff().map((s) => [s.name, s.role, s.orders, s.sales]),
        ];
      case 'ingredients':
        return [
          ['Ingredient', 'Used', 'Unit', 'Cost (THB)', 'Share (%)'],
          ...this.ingredients().rows.map((r) => [
            r.name,
            r.used,
            r.unit,
            r.cost,
            r.share.toFixed(1),
          ]),
        ];
      case 'profit': {
        const p = this.profit();
        return [
          ['Line', 'Amount (THB)'],
          ['Gross sales', p.gross],
          ...p.parts.map((c) => [c.label, -c.amount]),
          ['Net sales', p.net],
          ['Cost of goods', -p.cost],
          ['Gross profit', p.profit],
          [],
          ['Item', 'Sold', 'Net sales (THB)', 'Cost (THB)', 'Profit (THB)', 'Margin (%)'],
          ...this.profitItems().map((i) => [
            i.name,
            i.sold,
            i.netSales,
            i.cost,
            i.profit,
            i.margin.toFixed(1),
          ]),
        ];
      }
    }
  }
}
