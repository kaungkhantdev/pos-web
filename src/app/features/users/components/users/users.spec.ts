import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { StaffStore } from '../../data/staff.store';
import { Users } from './users';

describe('Users', () => {
  let component: Users;
  let fixture: ComponentFixture<Users>;
  let confirm: ConfirmService;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends Element = HTMLElement>(s: string) => el().querySelector<T>(s);
  const statusOf = (username: string) =>
    q(`tr[data-user="${username}"] [data-status]`)?.getAttribute('data-status');
  const tabButton = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
      (b) => b.textContent?.trim() === label,
    )!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Users] }).compileComponents();
    fixture = TestBed.createComponent(Users);
    component = fixture.componentInstance;
    confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the staff list with locked and disabled accounts', () => {
    expect(el().querySelectorAll('tr[data-user]').length).toBe(5);
    expect(statusOf('nok')).toBe('locked');
    expect(q('tr[data-user="nok"]')?.textContent).toContain('5 failed sign-ins');
    expect(statusOf('preecha')).toBe('disabled');
  });

  it('switches between the Staff, Roles and Activity log tabs', async () => {
    tabButton('Roles').click();
    await fixture.whenStable();
    expect(q('app-roles')).not.toBeNull();
    expect(q('tr[data-user]')).toBeNull();
    expect(tabButton('Roles').getAttribute('aria-selected')).toBe('true');

    tabButton('Activity log').click();
    await fixture.whenStable();
    expect(q('app-activity-log')).not.toBeNull();
  });

  it('unlocks a locked account after confirming', async () => {
    vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    q<HTMLButtonElement>('tr[data-user="nok"] [data-action="unlock"]')!.click();
    await fixture.whenStable();

    const nok = TestBed.inject(StaffStore)
      .users()
      .find((u) => u.username === 'nok')!;
    expect(nok.lockedUntil).toBeNull();
    expect(nok.failedAttempts).toBe(0);
    expect(statusOf('nok')).toBe('active');
  });

  it('keeps the account locked when unlock is dismissed', async () => {
    vi.spyOn(confirm, 'ask').mockResolvedValue(false);
    q<HTMLButtonElement>('tr[data-user="nok"] [data-action="unlock"]')!.click();
    await fixture.whenStable();
    expect(statusOf('nok')).toBe('locked');
  });

  it('disables and enables an account', async () => {
    vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    q<HTMLButtonElement>('tr[data-user="mali"] [data-action="disable"]')!.click();
    await fixture.whenStable();
    expect(statusOf('mali')).toBe('disabled');

    q<HTMLButtonElement>('tr[data-user="mali"] [data-action="enable"]')!.click();
    await fixture.whenStable();
    expect(statusOf('mali')).toBe('active');
  });

  it('filters staff by status', async () => {
    component.onStatus('locked');
    await fixture.whenStable();
    const shown = [...el().querySelectorAll('tr[data-user]')].map((r) =>
      r.getAttribute('data-user'),
    );
    expect(shown).toEqual(['nok']);
  });

  it('picks a role in the staff form and links to the Roles tab', async () => {
    const preecha = TestBed.inject(StaffStore)
      .users()
      .find((u) => u.username === 'preecha')!;
    component.openEdit(preecha);
    await fixture.whenStable();
    expect(component.form.controls.roleId.value).toBe(4);
    expect(q('#uRole')).not.toBeNull();
    expect(q('app-modal input[type="checkbox"]')).toBeNull(); // no per-person permissions

    q<HTMLButtonElement>('[data-edit-roles]')!.click();
    await fixture.whenStable();
    expect(component.tab()).toBe('roles');
    expect(component.formOpen()).toBe(false);
  });
});
