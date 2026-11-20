import { computed, inject, Service, signal } from '@angular/core';
import { API_URL } from '../api/api.config';
import { HttpClient } from '@angular/common/http';
import { Store, StoreRequest } from './store.model';
import { finalize, map, Observable, of, shareReplay, tap } from 'rxjs';
import { ApiResponse } from '../api/api.types';

@Service()
export class StoreService {
  private http = inject(HttpClient);
  private api = inject(API_URL);

  private readonly state = signal<Store | null>(null);
  private loading$: Observable<Store> | null = null;

  store = computed(() => {
    const s = this.state();
    if (!s) throw new Error('Store not loaded: is storeResolver on the AppShell route?');
    return s;
  });

  readonly storeId = computed(() => this.store().id)
  readonly loaded = computed(() => this.state() !== null);
  readonly currency = computed(() => this.store().currency);
  readonly taxRate = computed(() => this.store().taxRate);
  readonly pricesIncludeTax = computed(() => this.store().pricesIncludeTax);

  load(id: number): Observable<Store>
  {
    this.loading$ ??= this.http.get<ApiResponse<Store>>(`${this.api}/store/${id}`).pipe(
      map(({ data }) => data),
      tap((s) => this.state.set(s)),
      finalize(() => (this.loading$ = null)),
      shareReplay(1)
    );
    return this.loading$;
  }

  update(req: StoreRequest): Observable<Store>
  {
    return this.http.put<ApiResponse<Store>>(`${this.api}/store/${this.store().id}`, req)
      .pipe(
        map(({ data }) => data),
        tap((s) => this.state.set(s)),
      )
  }

  clear(): void
  {
    this.state.set(null);
  }


}
