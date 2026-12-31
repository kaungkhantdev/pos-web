import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ToastService } from '../../../../core/notify/toast.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { StoreService } from '../../../../core/store/store.service';
import { apiErrorInterceptor } from '../../../../core/api/api-error.interceptor';
import { StaffStore } from '../../data/staff.store';
import { Users } from './users';
import {
  CURRENT_USER_ID,
  PERMISSIONS,
  ROLES,
  savedUser,
  USERS,
} from '../../testing/staff.fixtures';

const API = '/api/v1';

describe('Users', () => {
  let component: Users;
  let fixture: ComponentFixture<Users>;
  let confirm: ConfirmService;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends Element = HTMLElement>(s: string) => el().querySelector<T>(s);
  const statusOf = (username: string) =>
    q(`tr[data-user="${username}"] [data-status]`)?.getAttribute('data-status');
  const tabButton = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
      (b) => b.textContent?.trim() === label,
    )!;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Users],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });
    TestBed.inject(AuthService).user.set({
      id: CURRENT_USER_ID,
      email: 'somchai@astronity.co',
      name: 'Somchai K.',
      username: 'somchai',
      status: 'active',
      storeId: 1,
    });
    TestBed.inject(AuthService).permissions.set(new Set(PERMISSIONS.map((p) => p.name)));
    fixture = TestBed.createComponent(Users);
    component = fixture.componentInstance;
    confirm = TestBed.inject(ConfirmService);
    TestBed.tick(); // ngOnInit loads staff, roles and permissions
    http.expectOne(`${API}/users?storeId=1`).flush({ data: USERS });
    http.expectOne(`${API}/roles?storeId=1`).flush({ data: ROLES });
    http.expectOne(`${API}/permissions`).flush({ data: PERMISSIONS });
    await settle();
  });

  afterEach(() => http.verify());

  it('shows the staff list with locked and disabled accounts', () => {
    expect(el().querySelectorAll('tr[data-user]').length).toBe(5);
    expect(statusOf('nok')).toBe('locked');
    expect(q('tr[data-user="nok"]')?.textContent).toContain('5 failed sign-ins');
    expect(statusOf('preecha')).toBe('disabled');
  });

  it('switches between the Staff, Roles and Activity log tabs', async () => {
    tabButton('Roles').click();
    await settle();
    expect(q('app-roles')).not.toBeNull();
    expect(q('tr[data-user]')).toBeNull();
    expect(tabButton('Roles').getAttribute('aria-selected')).toBe('true');

    tabButton('Activity log').click();
    await settle();
    expect(q('app-activity-log')).not.toBeNull();
    http.expectOne((r) => r.url === `${API}/audit-logs`).flush({ data: [] });
  });

  it('unlocks a locked account through the API', async () => {
    vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    q<HTMLButtonElement>('tr[data-user="nok"] [data-action="unlock"]')!.click();
    await settle();

    http
      .expectOne(`${API}/users/3/unlock?storeId=1`)
      .flush(savedUser(3, { lockedUntil: null, failedAttempts: 0 }));
    await settle();
    const nok = TestBed.inject(StaffStore)
      .users()
      .find((u) => u.username === 'nok')!;
    expect(nok.lockedUntil).toBeNull();
    expect(statusOf('nok')).toBe('active');
  });

  it('keeps the account locked when unlock is dismissed', async () => {
    vi.spyOn(confirm, 'ask').mockResolvedValue(false);
    q<HTMLButtonElement>('tr[data-user="nok"] [data-action="unlock"]')!.click();
    await settle();
    http.expectNone(`${API}/users/3/unlock?storeId=1`);
    expect(statusOf('nok')).toBe('locked');
  });

  it('disables and enables an account', async () => {
    vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    q<HTMLButtonElement>('tr[data-user="mali"] [data-action="disable"]')!.click();
    await settle();
    http.expectOne(`${API}/users/4/disable?storeId=1`).flush(savedUser(4, { status: 'disabled' }));
    await settle();
    expect(statusOf('mali')).toBe('disabled');

    q<HTMLButtonElement>('tr[data-user="mali"] [data-action="enable"]')!.click();
    await settle();
    http.expectOne(`${API}/users/4/enable?storeId=1`).flush(savedUser(4, { status: 'active' }));
    await settle();
    expect(statusOf('mali')).toBe('active');
  });

  it('adds staff with a temporary password and shows a taken username on the field', async () => {
    component.openCreate();
    expect(component.form.controls.roleId.value).toBe(2); // the first role that isn't Admin
    component.form.setValue({
      name: 'Ploy S.',
      username: 'ploy',
      email: 'ploy@astronity.co',
      roleId: 3,
      password: 'Temp1234',
    });
    component.save();

    const post = http.expectOne((r) => r.method === 'POST' && r.url === `${API}/users`);
    expect(post.request.body).toEqual({
      name: 'Ploy S.',
      username: 'ploy',
      email: 'ploy@astronity.co',
      roleId: 3,
      password: 'Temp1234',
      storeId: 1,
    });
    post.flush(
      { error: { code: 'USERNAME_TAKEN', message: 'taken', details: [] } },
      { status: 409, statusText: 'Conflict' },
    );
    expect(component.form.controls.username.hasError('duplicate')).toBe(true);
    expect(component.formOpen()).toBe(true);
  });

  it('removes staff after confirming', async () => {
    vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    await component.remove(component.store.users().find((u) => u.username === 'mali')!);
    http.expectOne(`${API}/users/4?storeId=1`).flush({ data: null });
    expect(component.store.users().some((u) => u.username === 'mali')).toBe(false);
  });

  it('shows why pos-api refused a change', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    component.enable(component.store.users().find((u) => u.username === 'preecha')!);
    http
      .expectOne(`${API}/users/5/enable?storeId=1`)
      .flush(
        { error: { code: 'X', message: 'Not allowed here', details: [] } },
        { status: 403, statusText: 'Forbidden' },
      );
    expect(error).toHaveBeenCalledWith('Account not enabled', 'Not allowed here');
  });

  it('filters staff by status', async () => {
    component.onStatus('locked');
    await settle();
    const shown = [...el().querySelectorAll('tr[data-user]')].map((r) =>
      r.getAttribute('data-user'),
    );
    expect(shown).toEqual(['nok']);
  });

  it('picks a role in the staff form and links an Admin to the Roles tab', async () => {
    TestBed.inject(AuthService).user.update((me) => ({ ...me!, id: 1 }));
    const preecha = TestBed.inject(StaffStore)
      .users()
      .find((u) => u.username === 'preecha')!;
    component.openEdit(preecha);
    await settle();
    expect(component.form.controls.roleId.value).toBe(4);
    expect(q('#uRole')).not.toBeNull();
    expect(q('app-modal input[type="checkbox"]')).toBeNull(); // no per-person permissions

    q<HTMLButtonElement>('[data-edit-roles]')!.click();
    await settle();
    expect(component.tab()).toBe('roles');
    expect(component.formOpen()).toBe(false);
  });

  it('hides accounts and roles with more access than your own', async () => {
    const actions = (username: string) =>
      el().querySelectorAll(`tr[data-user="${username}"] button`).length;
    const options = () =>
      [...el().querySelectorAll('#uRole option')].map((o) => o.textContent?.trim());

    // a Manager has every permission but isn't Admin
    expect(actions('admin')).toBe(0);
    expect(actions('nok')).toBeGreaterThan(0);

    TestBed.inject(AuthService).permissions.set(new Set(['staff', 'pos', 'discount']));
    component.openCreate();
    await settle();
    expect(actions('nok')).toBeGreaterThan(0); // Cashier
    expect(actions('preecha')).toBe(0); // Shift Lead can void
    expect(options()).toEqual(['Cashier', 'Waiter']);
    expect(q('[data-edit-roles]')).toBeNull();

    // nothing to give out: nobody can be added
    TestBed.inject(AuthService).permissions.set(new Set(['staff']));
    component.formOpen.set(false);
    await settle();
    expect(el().textContent).not.toContain('Add Staff');
  });
});
