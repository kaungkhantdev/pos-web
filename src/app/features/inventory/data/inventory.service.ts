import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse, Page, PageQuery, toPage } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { CreateIngredientRequest, Ingredient, IngredientRequest } from './inventory.modal';

@Service()
export class InventoryService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  list(query: PageQuery & { search?: string }): Observable<Page<Ingredient>> {
    return this.http
      .get<ApiResponse<Ingredient[]>>(`${this.api}/ingredients`, {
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
      .post<ApiResponse<Ingredient>>(`${this.api}/ingredients`, { ...req, storeId: this.storeService.storeId() })
      .pipe(map(({ data }) => data));
  }

  update(id: number, req: IngredientRequest): Observable<Ingredient> {
    return this.http
      .put<ApiResponse<Ingredient>>(`${this.api}/ingredients/${id}`, req)
      .pipe(map(({ data }) => data));
  }

  delete(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/ingredients/${id}`)
      .pipe(map(({ data }) => data));
  }
}
