import { computed, inject, Service, signal } from '@angular/core';
import { ApiError, ApiResponse } from '../api/api.types';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../api/api.config';
import { Router } from '@angular/router';
import { TokenStorageService } from './token-storage.service';
import {
  catchError,
  finalize,
  firstValueFrom,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { LoginRequest, Me, TokenPair } from './auth.models';
import { StoreService } from '../store/store.service';
import { NO_ACCESS_URL, PermissionName, SCREENS } from './screens';

/** 401/403 from refresh = the session is dead (bad token or account disabled). */
const sessionIsDead = (e: unknown) => e instanceof ApiError && (e.status === 401 || e.status === 403);

@Service()
export class AuthService {
  private http = inject(HttpClient);
  private api = inject(API_URL);
  private router = inject(Router);
  private storage = inject(TokenStorageService);

  private store = inject(StoreService);

  // access token: memory readonly
  private readonly token = signal<string | null>(null);
  private refreshing$: Observable<string> | null = null;

  readonly user = signal<Me | null>(null);
  readonly isLoggedIn = computed(() => this.user() != null);

  /** what the user may do at their store; pos-api checks it again on every request */
  readonly permissions = signal<ReadonlySet<string>>(new Set());
  /** any one of the permissions is enough; use it to hide what pos-api would refuse */
  can(...anyOf: PermissionName[]): boolean {
    return anyOf.some((p) => this.permissions().has(p));
  }

  /** the first screen the user can open */
  readonly home = computed(() => {
    const first = SCREENS.find((s) => this.can(...s.anyOf));
    return first ? `/${first.path}` : NO_ACCESS_URL;
  });

  /** false for URLs that aren't a screen, like / or /no-access */
  canOpen(url: string): boolean {
    const path = url.split(/[?#]/)[0].split('/')[1];
    const screen = SCREENS.find((s) => s.path === path);
    return !!screen && this.can(...screen.anyOf);
  }

  accessToken(): string | null {
    return this.token();
  }

  login(req: LoginRequest, remember: boolean): Observable<Me> {
    return this.http.post<ApiResponse<TokenPair>>(`${this.api}/auth/login`, req).pipe(
      tap(({ data }) => this.setTokens(data, remember)),
      switchMap(() => this.loadMe()),
      catchError((e) => {
        this.clear();
        return throwError(() => e);
      }),
    );
  }

  /** the user and their permissions; signed in only once both are here, so the guards never see half of it */
  loadMe(): Observable<Me> {
    return this.http.get<ApiResponse<Me>>(`${this.api}/users/me`).pipe(
      switchMap(({ data: me }) =>
        this.loadPermissions(me.storeId).pipe(
          map((permissions) => {
            this.permissions.set(new Set(permissions));
            this.user.set(me);
            return me;
          }),
        ),
      ),
    );
  }

  private loadPermissions(storeId: number | null): Observable<string[]> {
    if (storeId == null) return of([]);
    return this.http
      .get<ApiResponse<string[]>>(`${this.api}/users/me/permissions`, { params: { storeId } })
      .pipe(map(({ data }) => data));
  }

  /**
   * Gets a new access token. Calls made at the same time share one request,
   * because the backend rotates the refresh token and a second call with the old one would fail.
   */
  refresh(): Observable<string> {
    if (this.refreshing$) return this.refreshing$;
    const stored = this.storage.get();
    if (!stored) return throwError(() => new ApiError(401, 'NO_SESSION', 'Please sign in.'));

    const send = (rt: string) =>
      this.http.post<ApiResponse<TokenPair>>(`${this.api}/auth/refresh`, { refreshToken: rt });

    this.refreshing$ = send(stored).pipe(
      catchError((e) => {
        const now = this.storage.get();
        return sessionIsDead(e) && now && now !== stored ? send(now) : throwError(() => e);
      }),
      tap(({ data }) => this.setTokens(data, this.storage.remembered())),
      map(({ data }) => data.token),
      catchError((e) => {
        if (sessionIsDead(e)) this.clear();
        return throwError(() => e);
      }),
      finalize(() => (this.refreshing$ = null)),
      shareReplay(1),
    );

    return this.refreshing$;
  }

  restore(): Promise<void> {
    if (!this.storage.get()) return Promise.resolve();
    return firstValueFrom(
      this.refresh().pipe(
        switchMap(() => this.loadMe()),
        map(() => undefined),
        catchError(() => of(undefined)), // guards will send them to the login page
      ),
    );
  }

  logout(): void {
    const rt = this.storage.get();
    this.clear();

    if (rt) {
      this.http.post(`${this.api}/auth/logout`, { refreshToken: rt }).subscribe({ error: () => {} });
    }

    this.router.navigateByUrl('/auth/login');
  }

  expireSession(): void {
    this.clear();
    const returnUrl = this.router.url;
    this.router.navigate(['/auth/login'], {
      queryParams: returnUrl.startsWith('/auth') ? {} : { returnUrl },
    });
  }

  private setTokens(pair: TokenPair, remember: boolean): void {
    this.token.set(pair.token);
    this.storage.set(pair.refreshToken, remember);
  }

  private clear(): void {
    this.token.set(null);
    this.user.set(null);
    this.permissions.set(new Set());
    this.store.clear();
    this.storage.clear();
  }
}
