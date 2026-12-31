import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Route, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { AuthService } from './core/auth/auth.service';
import { screenGuard } from './core/auth/screen.guard';
import { SCREENS } from './core/auth/screens';
import { MAIN_NAV, BOTTOM_NAV } from './core/layout/app-shell/nav';
import { ToastService } from './core/notify/toast.service';
import { Login } from './features/auth/components/login/login';

@Component({ template: '' })
class Page {}

const shell = routes.find((r) => r.path === '' && r.children)!;
const screens = shell.children!.filter((r) => r.path !== 'no-access');

/** the real paths, redirects and guards, with empty pages */
const emptyPages = (list: Routes): Routes =>
  list.map(({ loadChildren, loadComponent, resolve, component, children, ...r }): Route => {
    if (children) return { ...r, children: emptyPages(children) };
    if (r.path === 'auth') return { ...r, children: [{ path: 'login', component: Login }] };
    return r.redirectTo ? r : { ...r, component: Page };
  });

describe('routes', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', storage);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(emptyPages(routes)),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => vi.unstubAllGlobals());

  const me = (storeId: number | null = 1) =>
    ({ id: 1, email: 'a@b.c', name: 'Nok', username: 'nok', status: 'active', storeId }) as const;
  const signIn = (...permissions: string[]) => {
    auth.permissions.set(new Set(permissions));
    auth.user.set(me());
  };
  const open = async (url: string) => {
    await RouterTestingHarness.create(url);
    return TestBed.inject(Router).url;
  };
  const toasts = () => TestBed.inject(ToastService).toasts().length;

  it('every screen is guarded and has its permissions, and so has every menu item', () => {
    for (const r of screens) expect(r.canActivate, r.path).toContain(screenGuard);
    const paths = SCREENS.map((s) => s.path).sort();
    expect(screens.map((r) => r.path!).sort()).toEqual(paths);
    expect([...MAIN_NAV, ...BOTTOM_NAV].map((n) => n.link.slice(1)).sort()).toEqual(paths);
  });

  it.each([
    [['pos'], '/pos'],
    [['kitchen'], '/kitchen'],
    [['reports', 'pos'], '/dashboard'],
    [['void'], '/orders'],
    [['settings'], '/tables'],
    [['menu'], '/products'],
    [['inventory'], '/inventory'],
    [['staff'], '/users'],
    [['discount'], '/no-access'],
    [[], '/no-access'],
  ])('someone with %j starts at %s', async (permissions, home) => {
    signIn(...permissions);
    expect(await open('/')).toBe(home);
    expect(toasts()).toBe(0);
  });

  it('opens an allowed screen with its query, and sends the others home with a message', async () => {
    signIn('pos');
    const harness = await RouterTestingHarness.create('/pos?table=T1');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/pos?table=T1');
    expect(toasts()).toBe(0);
    await harness.navigateByUrl('/users');
    expect(router.url).toBe('/pos');
    expect(toasts()).toBe(1);
  });

  it('leaves the no-access page once there is a screen to open', async () => {
    signIn('kitchen');
    expect(await open('/no-access')).toBe('/kitchen');
  });

  it('sends signed-in people away from the login page, and signed-out people to it', async () => {
    expect(await open('/')).toBe('/auth/login?returnUrl=%2Fdashboard');
    signIn('kitchen');
    await TestBed.inject(Router).navigateByUrl('/pos'); // leave, then come back
    await TestBed.inject(Router).navigateByUrl('/auth/login');
    expect(TestBed.inject(Router).url).toBe('/kitchen');
  });

  it.each([
    ['/dashboard', '/pos'],
    ['/orders?view=3', '/orders?view=3'],
    ['//evil.test', '/pos'],
    ['/auth/login', '/pos'],
  ])('after signing in with returnUrl %s, a cashier goes to %s', async (returnUrl, target) => {
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl(
      `/auth/login?returnUrl=${encodeURIComponent(returnUrl)}`,
      Login,
    );
    login.form.setValue({ username: 'nok', password: 'x', rememberMe: false });
    login.submit();
    http.expectOne('/api/v1/auth/login').flush({ data: { token: 't', refreshToken: 'r' } });
    http.expectOne('/api/v1/users/me').flush({ data: me() });
    expect(auth.isLoggedIn()).toBe(false); // not before the permissions are here
    http.expectOne('/api/v1/users/me/permissions?storeId=1').flush({ data: ['pos'] });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(target);
    expect(toasts()).toBe(0);
  });

  it('forgets the permissions on sign-out', () => {
    signIn('pos');
    auth.expireSession();
    expect(auth.canOpen('/pos')).toBe(false);
  });
});
