import { inject, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse, Page, PageQuery, toPage } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { Customer, CustomerOrder, CustomerRequest } from './customer.modal';

@Service()
export class CustomerService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);

  /** search matches name, email, or phone digits (3 or more) */
  list(query: PageQuery & { search?: string }): Observable<Page<Customer>> {
    const params: Record<string, string | number> = {
      // read per request: the store isn't loaded yet when this service is created
      storeId: this.storeService.storeId(),
      page: query.page,
      size: query.size,
      sort: 'fullName',
    };
    if (query.search) params['search'] = query.search;
    return this.http
      .get<ApiResponse<Customer[]>>(`${this.api}/customer`, { params })
      .pipe(toPage((c) => c));
  }

  create(req: CustomerRequest): Observable<Customer> {
    return this.http
      .post<ApiResponse<Customer>>(`${this.api}/customer`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => data));
  }

  update(id: number, req: CustomerRequest): Observable<Customer> {
    return this.http
      .put<ApiResponse<Customer>>(`${this.api}/customer/${id}`, {
        ...req,
        storeId: this.storeService.storeId(),
      })
      .pipe(map(({ data }) => data));
  }

  /** the customer's past orders are kept as walk-ins */
  delete(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/customer/${id}`)
      .pipe(map(() => undefined));
  }

  /** Purchase History: paid orders, newest first */
  orders(id: number, query: PageQuery): Observable<Page<CustomerOrder>> {
    return this.http
      .get<ApiResponse<CustomerOrder[]>>(`${this.api}/customer/${id}/orders`, {
        params: { page: query.page, size: query.size },
      })
      .pipe(toPage((o) => o));
  }
}
