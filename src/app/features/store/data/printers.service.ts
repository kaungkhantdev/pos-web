import { computed, inject, Service, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, Observable, tap } from 'rxjs';
import { API_URL } from '../../../core/api/api.config';
import { ApiResponse } from '../../../core/api/api.types';
import { StoreService } from '../../../core/store/store.service';
import { Printer, PrinterRequest } from './printers.model';

@Service()
export class PrintersService {
  private api = inject(API_URL);
  private http = inject(HttpClient);
  private storeService = inject(StoreService);
  private storeId = this.storeService.storeId();
  private readonly list = signal<Printer[]>([]);
  readonly printers = this.list.asReadonly();

  load(): Observable<Printer[]> {
    const params = new HttpParams().set('storeId', this.storeId);
    return this.http.get<ApiResponse<Printer[]>>(`${this.api}/printer`, { params }).pipe(
      map(({ data }) => data),
      tap((printers) => this.list.set(printers)),
    );
  }

  create(req: PrinterRequest): Observable<Printer> {
    return this.http
      .post<ApiResponse<Printer>>(`${this.api}/printer`, { ...req, storeId: this.storeId })
      .pipe(
        map(({ data }) => data),
        tap((p) => this.list.update((l) => [...l, p])),
      );
  }

  update(id: number, req: PrinterRequest): Observable<Printer> {
    return this.http
      .put<ApiResponse<Printer>>(`${this.api}/printer/${id}`, { ...req, storeId: this.storeId })
      .pipe(
        map(({ data }) => data),
        tap((p) => this.list.update((l) => l.map((x) => (x.id === p.id ? p : x)))),
      );
  }

  delete(id: number): Observable<void> {
    return this.http.delete<ApiResponse<void>>(`${this.api}/printer/${id}`).pipe(
      map(() => undefined),
      tap(() => this.list.update((l) => l.filter((x) => x.id !== id))),
    );
  }

  printer(id: number | null): Printer | undefined {
    return id == null ? undefined : this.list().find((p) => p.id === id);
  }
}
