import { inject, Service, signal } from '@angular/core';
import { API_URL } from '../../../core/api/api.config';
import { Printer } from './printers.model';
import { map, Observable, tap } from 'rxjs';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ApiResponse } from '../../../core/api/api.types';
import { Station, StationRequest } from './stations.model';
import { StoreService } from '../../../core/store/store.service';

@Service()
export class StationsService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);
  private storeId = this.storeService.storeId();
  private readonly list = signal<Station[]>([]);
  readonly stations = this.list.asReadonly();

  options(): Observable<Station[]> {
    return this.http
      .get<ApiResponse<Station[]>>(`${this.api}/station/options?storeId=${this.storeId}`)
      .pipe(map(({ data }) => data));
  }

  load(): Observable<Station[]> {
    const params = new HttpParams().set('storeId', this.storeId);
    return this.http.get<ApiResponse<Station[]>>(`${this.api}/station`, { params }).pipe(
      map(({ data }) => data),
      tap((stations) => this.list.set(stations)),
    );
  }

  create(req: StationRequest): Observable<Station>
  {
    return this.http
      .post<ApiResponse<Station>>(`${this.api}/station`, { ...req, storeId: this.storeId })
      .pipe(
        map(({ data }) => data),
        tap((data) => this.list.update((l) => [...l, data]))
      );
  }

  update(id: number, req: StationRequest): Observable<Station>
  {
    return this.http
      .put<ApiResponse<Station>>(`${this.api}/station/${id}`, { ...req, storeId: this.storeId })
      .pipe(
        map(({ data }) => data),
        tap((s) => this.list.update((l) => l.map((x) => (x.id === s.id ? s : x)))),
      );
  }

  delete(id: number): Observable<void>
  {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/station/${id}`)
      .pipe(
        map(({ data }) => data),
        tap(() => this.list.update((l) => l.filter((x) => x.id !== id)))
      );
  }
}
