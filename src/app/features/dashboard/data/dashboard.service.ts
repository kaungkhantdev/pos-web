import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { RevenueData, RevenueRange } from './dashboard.model';

/** GET /api/v1/dashboard (pos-api DashboardResponse) */
export interface ApiDashboard {
  todaySales: number;
  /** % against yesterday; null = nothing to compare with */
  todayChange: number | null;
  pendingKitchen: number;
  monthRevenue: number;
  monthChange: number | null;
  tablesOccupied: number;
  tablesTotal: number;
  week: ApiRevenue;
  month: ApiRevenue;
  year: ApiRevenue;
  categorySales: { name: string; orders: number }[];
  lowStock: {
    kind: 'ingredient' | 'product';
    name: string;
    sku: string;
    left: number;
    unit: string;
  }[];
  recentOrders: {
    id: number;
    orderNo: string;
    customer: string;
    amount: number;
    status: 'paid' | 'refunded';
    at: string;
  }[];
  popular: { name: string; sold: number; revenue: number }[];
}

interface ApiRevenue {
  labels: string[];
  values: number[];
  total: number;
  change: number | null;
}

/** ฿8,420 → "฿8.42k", ฿800 → "฿800" */
export function shortBaht(n: number) {
  if (Math.abs(n) < 1000) return `฿${Math.round(n)}`;
  return `฿${(n / 1000).toLocaleString('en-US', { maximumFractionDigits: 2 })}k`;
}

/** a revenue chart from pos-api: values in ฿k, the total as the headline, the best value as the tip */
export function toRevenue(r: ApiRevenue): RevenueData {
  const values = r.values.map((v) => v / 1000);
  return {
    labels: r.labels,
    values,
    head: shortBaht(r.total),
    change: r.change ?? 0,
    tip: shortBaht(Math.max(0, ...r.values)),
  };
}

@Service()
export class DashboardService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  get(): Observable<ApiDashboard> {
    return this.http
      .get<ApiResponse<ApiDashboard>>(`${this.api}/dashboard`, {
        params: { storeId: this.storeService.storeId() },
      })
      .pipe(map(({ data }) => data));
  }

  revenue(d: ApiDashboard): Record<RevenueRange, RevenueData> {
    return { week: toRevenue(d.week), month: toRevenue(d.month), year: toRevenue(d.year) };
  }
}
