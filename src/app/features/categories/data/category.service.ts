import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { StoreService } from '../../../core/store/store.service';
import { ApiResponse, Page, PageQuery, toPage } from '../../../core/api/api.types';
import { Category, CategoryRequest, CategoryStatus } from './category.modal';

export interface CategoryQuery extends PageQuery {
  search?: string;
  status?: CategoryStatus;
}

@Service()
export class CategoriesService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);
  private storeId = this.storeService.storeId();

  list(query: CategoryQuery): Observable<Page<Category>> {
    return this.http
      .get<ApiResponse<Category[]>>(`${this.api}/category`, {
        params: {
          storeId: this.storeId,
          page: query.page,
          size: query.size,
          sort: 'name',
          ...(query.search ? { search: query.search } : {}),
          ...(query.status ? { active: query.status === 'active' } : {}),
        },
      })
      .pipe(toPage((item) => item));
  }

  options(): Observable<Category[]> {
    return this.http
      .get<ApiResponse<Category[]>>(`${this.api}/category/options?storeId=${this.storeId}`)
      .pipe(map(({ data }) => data));
  }

  create(req: CategoryRequest): Observable<Category> {
    return this.http
      .post<ApiResponse<Category>>(`${this.api}/category`, { ...req, storeId: this.storeId })
      .pipe(map(({ data }) => data));
  }

  update(id: number, req: CategoryRequest): Observable<Category> {
    return this.http
      .put<ApiResponse<Category>>(`${this.api}/category/${id}`, { ...req, storeId: this.storeId })
      .pipe(map(({ data }) => data));
  }

  delete(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/category/${id}`)
      .pipe(map(() => undefined));
  }
}
