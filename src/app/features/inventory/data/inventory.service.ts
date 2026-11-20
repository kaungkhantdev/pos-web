import { inject, Service, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, Observable, tap } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import {
  CreateIngredientRequest,
  Ingredient,
  IngredientRequest,
  IngredientResponse,
} from './inventory.modal';

const toIngredient = (r: IngredientResponse): Ingredient => ({
  id: r.id,
  name: r.name,
  sku: r.sku,
  unit: r.unit,
  onHand: r.stockQty,
  reorderLevel: r.reorderLevel,
  costPerUnit: r.costPerUnit,
});

@Service()
export class InventoryService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  private readonly list = signal<Ingredient[]>([]);
  readonly ingredients = this.list.asReadonly();

  private get storeId(): number {
    return this.storeService.store().id;
  }

  load(): Observable<Ingredient[]> {
    const params = new HttpParams().set('storeId', this.storeId);
    return this.http
      .get<ApiResponse<IngredientResponse[]>>(`${this.api}/ingredients`, { params })
      .pipe(
        map(({ data }) => data.map(toIngredient)),
        tap((list) => this.list.set(list)),
      );
  }

  create(req: CreateIngredientRequest): Observable<Ingredient> {
    return this.http
      .post<ApiResponse<IngredientResponse>>(`${this.api}/ingredients`, { ...req, storeId: this.storeId })
      .pipe(
        map(({ data }) => toIngredient(data)),
        tap((i) => this.list.update((l) => [...l, i].sort((a, b) => a.name.localeCompare(b.name)))),
      );
  }

  update(id: number, req: IngredientRequest): Observable<Ingredient> {
    return this.http
      .put<ApiResponse<IngredientResponse>>(`${this.api}/ingredients/${id}`, req)
      .pipe(
        map(({ data }) => toIngredient(data)),
        tap((i) => this.list.update((l) => l.map((x) => (x.id === i.id ? i : x)))),
      );
  }

  delete(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/ingredients/${id}`)
      .pipe(
        map(({ data }) => data),
        tap(() => this.list.update((l) => l.filter((x) => x.id !== id))),
      );
  }

  /**
   * Local only, for the mocked Stock In / Adjust.
   * TODO: remove once POST /api/v1/stock-movements returns the new balance.
   */
  setOnHand(id: number, onHand: number) {
    this.list.update((l) => l.map((x) => (x.id === id ? { ...x, onHand } : x)));
  }

  /**
   * Local only: the new average cost after a Stock In with a price.
   * TODO: remove once POST /api/v1/stock-movements updates cost_per_unit and returns it.
   */
  setCost(id: number, costPerUnit: number) {
    this.list.update((l) => l.map((x) => (x.id === id ? { ...x, costPerUnit } : x)));
  }
}
