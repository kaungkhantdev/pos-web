import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { ApiTicket, Ticket, TicketStatus } from './kitchen.model';

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : undefined);

export function toTicket(t: ApiTicket): Ticket {
  return {
    id: t.id,
    ticketNo: t.ticketNo,
    orderNo: t.orderNo,
    type: t.orderType,
    ref: t.ref,
    station: t.stationName,
    status: t.status === 'served' ? 'completed' : t.status,
    flagged: t.isPriority,
    items: t.items.map((i) => ({
      qty: i.qty,
      name: i.name,
      note: i.note ?? undefined,
      modifiers: i.modifiers,
      void: i.isVoid,
    })),
    createdAt: ms(t.createdAt)!,
    startedAt: ms(t.startedAt),
    servedAt: ms(t.servedAt),
  };
}

@Service()
export class KitchenService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  /** open tickets plus the ones served in the last 2 hours; priority first, then oldest */
  board(): Observable<Ticket[]> {
    return this.http
      .get<ApiResponse<ApiTicket[]>>(`${this.api}/kitchen-ticket`, {
        params: { storeId: this.storeService.storeId() },
      })
      .pipe(map(({ data }) => data.map(toTicket)));
  }

  move(id: number, status: TicketStatus): Observable<Ticket> {
    return this.http
      .post<ApiResponse<ApiTicket>>(`${this.api}/kitchen-ticket/${id}/status`, {
        status: status === 'completed' ? 'served' : status,
      })
      .pipe(map(({ data }) => toTicket(data)));
  }

  setPriority(id: number, isPriority: boolean): Observable<Ticket> {
    return this.http
      .post<ApiResponse<ApiTicket>>(`${this.api}/kitchen-ticket/${id}/priority`, { isPriority })
      .pipe(map(({ data }) => toTicket(data)));
  }
}
