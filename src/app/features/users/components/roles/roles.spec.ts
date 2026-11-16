import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { StaffStore } from '../../data/staff.store';
import { Roles } from './roles';

describe('Roles', () => {
  let component: Roles;
  let fixture: ComponentFixture<Roles>;
  let store: StaffStore;
  let confirm: ConfirmService;
  const el = () => fixture.nativeElement as HTMLElement;
  const groupAll = (group: string) =>
    el().querySelector<HTMLInputElement>(`fieldset[data-group="${group}"] [data-group-all]`)!;
  const role = (name: string) => store.roles().find((r) => r.name === name)!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Roles] }).compileComponents();
    fixture = TestBed.createComponent(Roles);
    component = fixture.componentInstance;
    store = TestBed.inject(StaffStore);
    confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();
  });

  it('lists every role with a System badge on built-in ones', () => {
    const rows = el().querySelectorAll('tr[data-role-row]');
    expect(rows.length).toBe(6);
    expect(rows[0].textContent).toContain('System');
    expect(rows[0].textContent).toContain('15 of 15');
    expect(rows[3].textContent).not.toContain('System'); // Shift Lead
  });

  it('shows "Select all" as partly ticked when only some of a group is picked', async () => {
    component.openEdit(role('Shift Lead')); // orders: create, void, discount (not refund)
    await fixture.whenStable();

    expect(groupAll('orders').indeterminate).toBe(true);
    expect(groupAll('orders').checked).toBe(false);
    expect(groupAll('menu').indeterminate).toBe(true); // view only

    groupAll('orders').click();
    await fixture.whenStable();
    expect(groupAll('orders').checked).toBe(true);
    expect(groupAll('orders').indeterminate).toBe(false);
    expect(component.picked().has('orders.refund')).toBe(true);

    groupAll('orders').click(); // all → none
    await fixture.whenStable();
    expect(component.groupState('orders')).toBe('none');
    expect(el().querySelector('[data-perm-count]')?.textContent).toContain('4 of 15');
  });

  it("locks a built-in role's name but still saves its permissions", async () => {
    component.openEdit(role('Cashier'));
    await fixture.whenStable();
    const name = el().querySelector<HTMLInputElement>('#roleName')!;
    expect(name.disabled).toBe(true);
    expect(el().querySelector('[data-system-note]')).not.toBeNull();

    component.toggle('reports.view');
    component.save();
    expect(role('Cashier').permissionIds).toContain('reports.view');
    expect(role('Cashier').name).toBe('Cashier');
  });

  it('creates a custom role and rejects duplicate names', async () => {
    component.openCreate();
    component.form.setValue({ name: 'cashier', description: '' });
    component.save();
    expect(component.form.controls.name.hasError('duplicate')).toBe(true);

    component.form.setValue({ name: 'Host', description: 'Seats guests.' });
    component.toggle('orders.create');
    component.save();
    expect(role('Host')).toMatchObject({ isSystem: false, permissionIds: ['orders.create'] });
  });

  it('deletes an unused custom role after confirming', async () => {
    const ask = vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    await component.remove(role('Kitchen'));
    expect(ask).toHaveBeenCalled();
    expect(store.roles().some((r) => r.name === 'Kitchen')).toBe(false);
  });

  it('does not delete built-in roles or roles that staff still hold', async () => {
    const ask = vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    await component.remove(role('Admin'));
    await component.remove(role('Waiter')); // Mali S. is a waiter
    expect(ask).not.toHaveBeenCalled();
    expect(store.roles().length).toBe(6);
  });
});
