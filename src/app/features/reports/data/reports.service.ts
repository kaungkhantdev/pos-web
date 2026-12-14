import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { Period, ReportData } from './reports.model';

/** GET /api/v1/reports (pos-api ReportResponse) */
interface ApiReport extends Omit<ReportData, 'summary' | 'profitOrders'> {
  from: string;
  to: string;
  summary: {
    gross: number;
    /** null = nothing to compare with */
    grossChange: number | null;
    profitChange: number | null;
    orders: number;
    ordersChange: number | null;
    avgChange: number | null;
  };
  profitOrders: {
    orderNo: string;
    at: string;
    type: string;
    items: number;
    netSales: number;
    cost: number;
    tag: string | null;
  }[];
}

/** a report from pos-api → what the screen shows */
export function toReport(r: ApiReport): ReportData {
  const s = r.summary;
  return {
    summary: {
      gross: s.gross,
      grossChange: s.grossChange ?? 0,
      profitChange: s.profitChange ?? 0,
      orders: s.orders,
      ordersChange: s.ordersChange ?? 0,
      avgChange: s.avgChange ?? 0,
    },
    dailyTrend: r.dailyTrend,
    monthlyTrend: r.monthlyTrend,
    products: r.products,
    staff: r.staff,
    ingredientUsage: r.ingredientUsage,
    profit: r.profit,
    profitItems: r.profitItems,
    profitOrders: r.profitOrders.map((o) => ({
      ...o,
      tag: o.tag
        ? {
            label: o.tag,
            tone: o.tag === 'Comped' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700',
          }
        : undefined,
    })),
  };
}

@Service()
export class ReportsService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  get(period: Period): Observable<ReportData> {
    return this.http
      .get<ApiResponse<ApiReport>>(`${this.api}/reports`, {
        params: { storeId: this.storeService.storeId(), period },
      })
      .pipe(map(({ data }) => toReport(data)));
  }
}
