import { Component, computed, inject } from '@angular/core';
import { DatePipe, NgTemplateOutlet, TitleCasePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  CategorySale,
  LowStockItem,
  PaidStatus,
  PopularItem,
  RecentOrder,
  RevenueData,
  RevenueRange,
  Stat,
} from '../../data/dashboard.model';
import { DashboardService } from '../../data/dashboard.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { RevenueChart } from '../revenue-chart/revenue-chart';
import { CategoryDonut } from '../category-donut/category-donut';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';

const baht = (n: number) => '฿' + Math.round(n).toLocaleString('en-US');

/** donut colours, biggest category first */
const DONUT = [
  { color: '#00c066', from: '#5fe3a1', to: '#00c066' },
  { color: '#4dd494', from: '#9eedc5', to: '#4dd494' },
  { color: '#a6ecc8', from: '#d9f8e8', to: '#a6ecc8' },
  { color: '#d1d5db', from: '#e7e9ed', to: '#d1d5db' },
];

const TONES = [
  'bg-[#00c066]/10 text-[#00994f]',
  'bg-blue-50 text-blue-500',
  'bg-amber-50 text-amber-500',
  'bg-purple-50 text-purple-500',
];

/** "▲ 12.5%" badge for a change; nothing when there is no earlier period to compare with */
function changeBadge(change: number | null): Pick<Stat, 'badge' | 'badgeClass' | 'trendUp'> {
  if (change === null) return { badge: '', badgeClass: '' };
  return {
    badge: `${Math.abs(change)}%`,
    badgeClass: change < 0 ? 'text-red-600' : 'text-[#00c066]',
    trendUp: change >= 0,
  };
}

@Component({
  selector: 'app-dashboard',
  imports: [
    RouterLink,
    DatePipe,
    TitleCasePipe,
    NgTemplateOutlet,
    HeaderTools,
    RevenueChart,
    CategoryDonut,
    BahtPipe,
  ],
  templateUrl: './dashboard.html',
  host: { class: 'block' },
})
export class Dashboard {
  protected auth = inject(AuthService);
  private dashboardService = inject(DashboardService);

  userName = computed(() => this.auth.user()?.name.split(/\s+/)[0] ?? '');
  today = new Date();
  greeting = this.greet(this.today.getHours());

  /** GET /api/v1/dashboard */
  readonly data = rxResource({ stream: () => this.dashboardService.get() });
  private d = computed(() => (this.data.hasValue() ? this.data.value() : null));

  stats = computed<Stat[]>(() => {
    const d = this.d();
    return [
      {
        label: "Today's Sales",
        value: d ? baht(d.todaySales) : '—',
        icon: 'hgi-money-bag-02',
        ...changeBadge(d?.todayChange ?? null),
      },
      {
        label: 'Pending Kitchen Orders',
        value: d ? String(d.pendingKitchen) : '—',
        icon: 'hgi-fire',
        badge: 'In kitchen',
        badgeClass: 'text-amber-600',
        link: this.auth.canOpen('/kitchen') ? '/kitchen' : undefined,
      },
      {
        label: 'Revenue (Month)',
        value: d ? baht(d.monthRevenue) : '—',
        icon: 'hgi-chart-line-data-02',
        ...changeBadge(d?.monthChange ?? null),
      },
      {
        label: 'Tables Occupied',
        value: d ? `${d.tablesOccupied} / ${d.tablesTotal}` : '—',
        badge: 'Live',
        badgeClass: 'text-[#00c066]',
        svg: ['M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M12 4v2.6M12 17.4V20M4 12h2.6M17.4 12H20'],
      },
    ];
  });

  revenue = computed<Partial<Record<RevenueRange, RevenueData>>>(() => {
    const d = this.d();
    return d ? this.dashboardService.revenue(d) : {};
  });

  /** this month's sales by category: the top 3, then everything else */
  categorySales = computed<CategorySale[]>(() => {
    const rows = this.d()?.categorySales ?? [];
    const top = rows.slice(0, 3);
    const rest = rows.slice(3).reduce((n, c) => n + c.orders, 0);
    const list = rest ? [...top, { name: 'Other', orders: rest }] : top;
    return list.map((c, i) => ({ ...c, ...DONUT[i % DONUT.length] }));
  });

  lowStock = computed<LowStockItem[]>(() =>
    (this.d()?.lowStock ?? []).map((s) => ({ name: s.name, sku: s.sku, left: s.left })),
  );

  recentOrders = computed<RecentOrder[]>(() =>
    (this.d()?.recentOrders ?? []).map((o) => ({
      id: o.orderNo,
      customer: o.customer,
      amount: o.amount,
      status: o.status,
      time: new Date(o.at).toTimeString().slice(0, 5),
    })),
  );

  popular = computed<PopularItem[]>(() =>
    (this.d()?.popular ?? []).map((p, i) => ({
      name: p.name,
      sold: p.sold,
      revenue: p.revenue,
      icon: 'hgi-restaurant-01',
      tone: TONES[i % TONES.length],
    })),
  );

  statusClass: Record<PaidStatus, string> = {
    paid: 'bg-green-50 text-green-600',
    refunded: 'bg-amber-50 text-amber-600',
  };

  private greet(hour: number) {
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }
}
