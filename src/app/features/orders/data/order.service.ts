import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse, Page, PageQuery, toPage } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { OrderType } from '../../../shared/enums/order-type';
import {
  ApiOrder,
  Order,
  OrderRequest,
  OrderSummary,
  PaymentRequest,
  RefundRequest,
} from './order.model';

/** pos-api's order → what the Orders screen shows */
export function toOrder(o: ApiOrder): Order {
  const voided = o.stage === 'voided';
  return {
    id: o.orderNo,
    key: o.id,
    type: o.orderType,
    tables: o.tables.map((t) => t.name),
    ref: o.pickupNo ?? undefined,
    guests: o.guests ?? undefined,
    cashier: o.cashier?.name ?? '',
    customer: o.customer
      ? { name: o.customer.name, phone: o.customer.phone, address: o.delivery?.address }
      : o.delivery
        ? {
            name: o.delivery.recipientName ?? 'Walk-in',
            phone: o.delivery.phone ?? undefined,
            address: o.delivery.address,
          }
        : undefined,
    note: o.note ?? undefined,
    status: o.stage,
    lines: o.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      status: i.status === 'void_' ? 'void' : i.status,
      voidReason: i.voidReason ?? undefined,
      name: i.name,
      qty: i.qty,
      price: i.unitPrice,
      modifiers: i.modifiers.map((m) => ({ name: m.name, priceDelta: m.priceDelta })),
      note: i.note ?? undefined,
    })),
    tickets: o.tickets.map((k) => ({
      id: k.id,
      no: k.ticketNo,
      station: k.stationName,
      status: voided ? 'voided' : k.status,
      items: k.items.map((i) => ({ name: i.name, qty: i.qty, void: i.isVoid })),
      added: k.added,
      sentAt: k.createdAt,
      startedAt: k.startedAt ?? undefined,
      readyAt: k.readyAt ?? undefined,
      servedAt: k.servedAt ?? undefined,
    })),
    payments: o.payments.map((p) => ({
      method: p.method,
      amount: p.amount,
      cashReceived: p.method === 'cash' && p.amount > 0 ? p.cashReceived : undefined,
      ref: p.transactionRef ?? undefined,
      at: p.paidAt,
      by: p.by?.name ?? '',
      reason: p.reason ?? undefined,
      note: p.note ?? undefined,
      approvedBy: p.approvedBy?.name,
    })),
    receipt: o.receipt
      ? {
          no: o.receipt.receiptNo,
          issuedBy: o.receipt.issuedBy?.name ?? '',
          at: o.receipt.issuedAt,
        }
      : undefined,
    createdAt: o.openedAt,
    closedAt: o.closedAt ?? undefined,
    total: o.total,
    discount: o.discountAmount,
    tax: o.taxAmount,
  };
}

export interface OrderQuery extends PageQuery {
  type?: OrderType;
  /** open = not paid yet; completed = paid, refunded or voided */
  tab?: 'open' | 'completed';
  search?: string;
}

@Service()
export class OrderService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  list(query: OrderQuery): Observable<Page<OrderSummary>> {
    const params: Record<string, string | number> = {
      storeId: this.storeService.storeId(),
      page: query.page,
      size: query.size,
      sort: 'openedAt,desc',
    };
    if (query.type) params['type'] = query.type;
    if (query.tab) params['tab'] = query.tab;
    if (query.search) params['search'] = query.search;
    return this.http
      .get<ApiResponse<OrderSummary[]>>(`${this.api}/order`, { params })
      .pipe(toPage((o) => o));
  }

  /** the raw order, for the POS */
  getRaw(id: number): Observable<ApiOrder> {
    return this.http
      .get<ApiResponse<ApiOrder>>(`${this.api}/order/${id}`)
      .pipe(map(({ data }) => data));
  }

  get(id: number): Observable<Order> {
    return this.getRaw(id).pipe(map(toOrder));
  }

  /** send = also send to the kitchen (dine-in; takeaway and delivery are sent once paid) */
  create(req: OrderRequest, send = false): Observable<ApiOrder> {
    return this.http
      .post<ApiResponse<ApiOrder>>(
        `${this.api}/order`,
        { ...req, storeId: this.storeService.storeId() },
        { params: { send } },
      )
      .pipe(map(({ data }) => data));
  }

  /** items replace the lines not sent yet */
  update(id: number, req: OrderRequest, send = false): Observable<ApiOrder> {
    return this.http
      .put<ApiResponse<ApiOrder>>(
        `${this.api}/order/${id}`,
        { ...req, storeId: this.storeService.storeId() },
        { params: { send } },
      )
      .pipe(map(({ data }) => data));
  }

  hold(id: number): Observable<ApiOrder> {
    return this.post(`${id}/hold`, {});
  }

  resume(id: number): Observable<ApiOrder> {
    return this.post(`${id}/resume`, {});
  }

  requestBill(id: number): Observable<ApiOrder> {
    return this.post(`${id}/bill`, {});
  }

  /** one payment; pay again until nothing is due */
  pay(id: number, req: PaymentRequest): Observable<ApiOrder> {
    return this.post(`${id}/payments`, req);
  }

  refund(id: number, req: RefundRequest): Observable<ApiOrder> {
    return this.post(`${id}/refunds`, req);
  }

  voidItem(id: number, itemId: number, reason: string): Observable<ApiOrder> {
    return this.post(`${id}/items/${itemId}/void`, { reason });
  }

  voidOrder(id: number, reason: string): Observable<ApiOrder> {
    return this.post(`${id}/void`, { reason });
  }

  private post(path: string, body: unknown): Observable<ApiOrder> {
    return this.http
      .post<ApiResponse<ApiOrder>>(`${this.api}/order/${path}`, body)
      .pipe(map(({ data }) => data));
  }
}
