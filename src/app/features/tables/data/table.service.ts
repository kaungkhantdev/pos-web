import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { DiningTable, DiningTableResponse, TableRequest } from './table.modal';

/** "2026-12-05T18:30:00" → "18:30" */
const hhmm = (iso: string) => iso.slice(11, 16);

/** the API's table → what the floor plan shows */
export function toDiningTable(t: DiningTableResponse): DiningTable {
  const order = t.openOrder;
  const host = order?.tableIds[0];
  return {
    id: t.id,
    name: t.name,
    seats: t.seats,
    section: t.section,
    status: t.status,
    // a merged table shows its bill on the host table only
    bill: order && host === t.id ? order.total : order ? 0 : undefined,
    guests: order?.guests ?? undefined,
    seatedAt: order ? new Date(order.openedAt).getTime() : undefined,
    reservation:
      t.status === 'reserved' && t.reservedFor
        ? { time: hhmm(t.reservedFor), name: t.reservedCustomerName ?? '' }
        : undefined,
    mergedInto: order && host !== t.id ? host : undefined,
    orderId: order?.orderId,
  };
}

@Service()
export class TableService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  /** every table of the store, with who is seated where */
  floor(): Observable<DiningTable[]> {
    return this.http
      .get<ApiResponse<DiningTableResponse[]>>(`${this.api}/dining-table`, {
        params: { storeId: this.storeService.storeId() },
      })
      .pipe(map(({ data }) => data.map(toDiningTable)));
  }

  create(req: TableRequest): Observable<DiningTable> {
    return this.http
      .post<ApiResponse<DiningTableResponse>>(`${this.api}/dining-table`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => toDiningTable(data)));
  }

  /** reservedFor is local time, e.g. 2026-12-05T18:30 */
  reserve(id: number, reservedFor: string, customerId: number): Observable<DiningTable> {
    return this.http
      .post<ApiResponse<DiningTableResponse>>(`${this.api}/dining-table/${id}/reserve`, {
        reservedFor,
        customerId,
      })
      .pipe(map(({ data }) => toDiningTable(data)));
  }

  /** clears a reservation; the API refuses while the table has an unpaid order */
  free(id: number): Observable<DiningTable> {
    return this.http
      .post<ApiResponse<DiningTableResponse>>(`${this.api}/dining-table/${id}/free`, {})
      .pipe(map(({ data }) => toDiningTable(data)));
  }

  transfer(id: number, toTableId: number): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.api}/dining-table/${id}/transfer`, { toTableId })
      .pipe(map(() => undefined));
  }

  /** the first table keeps the bill */
  merge(tableIds: number[]): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${this.api}/dining-table/merge`,
        { tableIds },
        {
          params: { storeId: this.storeService.storeId() },
        },
      )
      .pipe(map(() => undefined));
  }
}
