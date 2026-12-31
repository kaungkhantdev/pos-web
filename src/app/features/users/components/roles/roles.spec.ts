import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { apiErrorInterceptor } from '../../../../core/api/api-error.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { StoreService } from '../../../../core/store/store.service';
import { StaffStore } from '../../data/staff.store';
import { Roles } from './roles';
import { PERMISSIONS, ROLES, USERS } from '../../testing/staff.fixtures';
import { StaffUser } from '../../data/user.modal';

const API = '/api/v1';

describe('Roles', () => {
  let component: Roles;
  let fixture: ComponentFixture<Roles>;
  let store: StaffStore;
  let confirm: ConfirmService;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const groupAll = (group: string) =>
    el().querySelector<HTMLInputElement>(`fieldset[data-group="${group}"] [data-group-all]`)!;
  const role = (name: string) => store.roles().find((r) => r.name === name)!;

  const signInAs = (id: number) => {
    const { name, username, email } = USERS.find((u) => u.id === id)!;
    TestBed.inject(AuthService).user.set({
      id,
      name,
      username,
      email,
      status: 'active',
      storeId: 1,
    });
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Roles],
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });

    // what the Staff screen loads before showing this tab
    store = TestBed.inject(StaffStore);
    store.users.set(
      USERS.map((u) => ({
        ...u,
        roleIds: [...u.roleIds],
        lockedUntil: u.lockedUntil ? new Date(u.lockedUntil) : null,
        lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt) : null,
      })) as StaffUser[],
    );
    store.setRoles(ROLES);
    store.permissions.set(
      PERMISSIONS.map((p) => ({ id: p.name, group: p.resource, label: p.description })),
    );

    signInAs(1);

    fixture = TestBed.createComponent(Roles);
    component = fixture.componentInstance;
    confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('lists every role with a System badge on built-in ones', () => {
    const rows = el().querySelectorAll('tr[data-role-row]');
    expect(rows.length).toBe(6);
    expect(rows[0].textContent).toContain('System');
    expect(rows[0].textContent).toContain('6 of 6');
    expect(rows[3].textContent).not.toContain('System'); // Shift Lead
  });

  it('groups the permissions by what they are about', () => {
    expect(component.groups().map((g) => g.label)).toEqual([
      'Orders',
      'Kitchen',
      'Menu',
      'Reports',
    ]);
  });

  it('shows "Select all" as partly ticked when only some of a group is picked', async () => {
    component.openEdit(role('Cashier')); // orders: pos, discount (not void)
    await fixture.whenStable();

    expect(groupAll('order').indeterminate).toBe(true);
    expect(groupAll('order').checked).toBe(false);

    groupAll('order').click();
    await fixture.whenStable();
    expect(groupAll('order').checked).toBe(true);
    expect(component.picked().has('void')).toBe(true);

    groupAll('order').click(); // all → none
    await fixture.whenStable();
    expect(component.groupState('order')).toBe('none');
    expect(el().querySelector('[data-perm-count]')?.textContent).toContain('0 of 6');
  });

  it("locks a built-in role's name and saves through the API", async () => {
    component.openEdit(role('Admin'));
    await fixture.whenStable();
    expect(el().querySelector<HTMLInputElement>('#roleName')!.disabled).toBe(true);

    component.save();
    const put = http.expectOne(`${API}/roles/1?storeId=1`);
    expect(put.request.body.name).toBe('Admin');
    put.flush({ data: ROLES[0] });
    http.expectOne(`${API}/roles?storeId=1`).flush({ data: ROLES });
    expect(component.editorOpen()).toBe(false);
  });

  it('creates a custom role, and rejects a duplicate name before asking the API', () => {
    component.openCreate();
    component.form.setValue({ name: 'cashier', description: '' });
    component.save();
    expect(component.form.controls.name.hasError('duplicate')).toBe(true);
    http.expectNone(`${API}/roles?storeId=1`);

    component.form.setValue({ name: 'Host', description: 'Seats guests.' });
    component.toggle('pos');
    component.save();
    const post = http.expectOne((r) => r.method === 'POST' && r.url === `${API}/roles`);
    expect(post.request.body).toEqual({
      name: 'Host',
      description: 'Seats guests.',
      permissions: ['pos'],
    });
    post.flush({
      data: {
        id: 7,
        name: 'Host',
        description: 'Seats guests.',
        isSystem: false,
        permissions: ['pos'],
        staffCount: 0,
      },
    });
    http.expectOne(`${API}/roles?storeId=1`).flush({
      data: [
        ...ROLES,
        {
          id: 7,
          name: 'Host',
          description: 'Seats guests.',
          isSystem: false,
          permissions: ['pos'],
          staffCount: 0,
        },
      ],
    });
    expect(role('Host')).toMatchObject({ isSystem: false, permissionIds: ['pos'] });
  });

  it('deletes an unused custom role after confirming', async () => {
    const ask = vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    await component.remove(role('Kitchen'));
    expect(ask).toHaveBeenCalled();
    http.expectOne(`${API}/roles/6`).flush({ data: null });
    expect(store.roles().some((r) => r.name === 'Kitchen')).toBe(false);
  });

  it('does not delete built-in roles or roles that staff still hold', async () => {
    const ask = vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    await component.remove(role('Admin'));
    await component.remove(role('Waiter')); // Mali S. is a waiter
    expect(ask).not.toHaveBeenCalled();
    expect(store.roles().length).toBe(6);
  });

  it('lets only an Admin change roles', async () => {
    const buttons = () =>
      el().querySelectorAll('[aria-label^="Edit "], [aria-label^="Delete "]').length;
    expect(buttons()).toBe(12);
    expect(el().textContent).toContain('Add role');

    signInAs(2); // Manager
    await fixture.whenStable();
    expect(buttons()).toBe(0);
    expect(el().textContent).not.toContain('Add role');
    expect(el().textContent).toContain('Only an Admin can change them.');
    expect(el().querySelectorAll('tr[data-role-row]').length).toBe(6);
  });
});
