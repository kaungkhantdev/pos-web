import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse, Page, PageQuery, toPage } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { Modifier, ModifierRequest, Product, ProductRequest } from './product.model';

export interface ProductQuery extends PageQuery {
  search?: string;
  categoryId?: number;
  stationId?: number;
  available?: boolean;
  /** only bought-in items that are low or out of stock */
  lowStock?: boolean;
}

@Service()
export class ProductService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  // storeId is read per request: the store isn't loaded yet when this service is created

  list(query: ProductQuery): Observable<Page<Product>> {
    const { page, size, ...filters } = query;
    const params: Record<string, string | number | boolean> = {
      storeId: this.storeService.storeId(),
      page,
      size,
      sort: 'name',
    };
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') params[key] = value;
    }
    return this.http
      .get<ApiResponse<Product[]>>(`${this.api}/product`, { params })
      .pipe(toPage((p) => p));
  }

  get(id: number): Observable<Product> {
    return this.http
      .get<ApiResponse<Product>>(`${this.api}/product/${id}`)
      .pipe(map(({ data }) => data));
  }

  create(req: ProductRequest): Observable<Product> {
    return this.http
      .post<ApiResponse<Product>>(`${this.api}/product`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => data));
  }

  update(id: number, req: ProductRequest): Observable<Product> {
    return this.http
      .put<ApiResponse<Product>>(`${this.api}/product/${id}`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => data));
  }

  delete(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/product/${id}`)
      .pipe(map(() => undefined));
  }

  /** every modifier of the store, for the "Add modifier" picker and the Modifiers tab */
  modifiers(): Observable<Modifier[]> {
    return this.http
      .get<ApiResponse<Modifier[]>>(`${this.api}/modifier`, {
        params: { storeId: this.storeService.storeId() },
      })
      .pipe(map(({ data }) => data));
  }

  createModifier(req: ModifierRequest): Observable<Modifier> {
    return this.http
      .post<ApiResponse<Modifier>>(`${this.api}/modifier`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => data));
  }

  updateModifier(id: number, req: ModifierRequest): Observable<Modifier> {
    return this.http
      .put<ApiResponse<Modifier>>(`${this.api}/modifier/${id}`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => data));
  }

  deleteModifier(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/modifier/${id}`)
      .pipe(map(() => undefined));
  }
}
