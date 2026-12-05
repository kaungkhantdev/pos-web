import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse, Page, PageQuery, toPage } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import {
  AdjustReason,
  BoughtInItem,
  CreateIngredientRequest,
  Ingredient,
  IngredientRequest,
  ItemKind,
  Movement,
} from './inventory.modal';

/** POST /api/v1/stock/stock-in and /adjust answer with the movement and the item as it is now */
export interface StockChange {
  movement: Movement;
  stockQty: number;
  cost: number | null;
}

/** pos-api StockMovementResponse */
interface ApiMovement {
  id: number;
  itemKind: ItemKind;
  itemId: number;
  itemName: string;
  type: Movement['type'];
  change: number;
  balance: number;
  unitCost: number | null;
  reason: string;
  note: string | null;
  orderNo: string | null;
  by: string | null;
  at: string;
}

const REASON_LABEL: Record<string, string> = {
  damaged: 'Damaged',
  expired: 'Expired',
  count_correction: 'Stock count correction',
  theft_loss: 'Theft / Loss',
};

/** the screen shows the adjust reason as the note, and the supplier note on a stock in */
function toMovement(m: ApiMovement): Movement {
  const reason = m.type === 'adjustment' ? (REASON_LABEL[m.reason] ?? m.reason) : null;
  return {
    id: m.id,
    itemKind: m.itemKind,
    itemId: m.itemId,
    type: m.type,
    change: m.change,
    balance: m.balance,
    by: m.by ?? '',
    at: m.at,
    orderNo: m.orderNo ?? undefined,
    note: [reason, m.note].filter(Boolean).join(' · ') || undefined,
    unitCost: m.unitCost ?? undefined,
  };
}

@Service()
export class InventoryService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);
  private storeId = this.storeService.storeId();

  options(): Observable<Ingredient[]> {
    return this.http
      .get<ApiResponse<Ingredient[]>>(`${this.api}/ingredient/options?storeId=${this.storeId}`)
      .pipe(map(({ data }) => data));
  }

  list(query: PageQuery & { search?: string }): Observable<Page<Ingredient>> {
    return this.http
      .get<ApiResponse<Ingredient[]>>(`${this.api}/ingredient`, {
        params: {
          // read per request: the store isn't loaded yet when this service is created
          storeId: this.storeService.storeId(),
          page: query.page,
          size: query.size,
          sort: 'name',
          ...(query.search ? { search: query.search } : {}),
        },
      })
      .pipe(toPage((i) => i));
  }

  create(req: CreateIngredientRequest): Observable<Ingredient> {
    return this.http
      .post<ApiResponse<Ingredient>>(`${this.api}/ingredient`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => data));
  }

  update(id: number, req: IngredientRequest): Observable<Ingredient> {
    return this.http
      .put<ApiResponse<Ingredient>>(`${this.api}/ingredient/${id}`, req)
      .pipe(map(({ data }) => data));
  }

  // ---------- Stock (flowcharts 08 and 09) ----------

  /** products sold as is, counted in pieces */
  boughtIn(): Observable<BoughtInItem[]> {
    return this.http
      .get<ApiResponse<BoughtInItem[]>>(`${this.api}/stock/bought-in`, {
        params: { storeId: this.storeService.storeId() },
      })
      .pipe(map(({ data }) => data));
  }

  /** Movement History, newest first */
  movements(query: PageQuery & { kind?: ItemKind }): Observable<Page<Movement>> {
    return this.http
      .get<ApiResponse<ApiMovement[]>>(`${this.api}/stock/movements`, {
        params: {
          storeId: this.storeService.storeId(),
          page: query.page,
          size: query.size,
          ...(query.kind ? { kind: query.kind } : {}),
        },
      })
      .pipe(toPage(toMovement));
  }

  /** paid = the bill total for this delivery (optional): pos-api keeps the average cost */
  stockIn(
    itemKind: ItemKind,
    itemId: number,
    quantity: number,
    paid: number | null,
    note: string | null,
  ): Observable<StockChange> {
    return this.http
      .post<ApiResponse<{ movement: ApiMovement; stockQty: number; cost: number | null }>>(
        `${this.api}/stock/stock-in`,
        {
          storeId: this.storeService.storeId(),
          itemKind,
          itemId,
          quantity,
          paid,
          note,
        },
      )
      .pipe(map(({ data }) => ({ ...data, movement: toMovement(data.movement) })));
  }

  /** countedQty = what staff counted; pos-api works out the difference */
  adjust(
    itemKind: ItemKind,
    itemId: number,
    countedQty: number,
    reason: AdjustReason,
  ): Observable<StockChange> {
    return this.http
      .post<ApiResponse<{ movement: ApiMovement; stockQty: number; cost: number | null }>>(
        `${this.api}/stock/adjust`,
        {
          storeId: this.storeService.storeId(),
          itemKind,
          itemId,
          countedQty,
          reason,
          note: null,
        },
      )
      .pipe(map(({ data }) => ({ ...data, movement: toMovement(data.movement) })));
  }

  delete(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/ingredient/${id}`)
      .pipe(map(({ data }) => data));
  }
}
