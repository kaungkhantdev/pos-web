import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../../core/notify/toast.service';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ADMIN_ROLE_ID, CURRENT_USER_ID } from '../../data/users.mock';
import { StaffUser } from '../../data/user.modal';
import { StaffStore } from '../../data/staff.store';
import { clock, formatWhen } from '../../data/when';
import { generatePassword, PASSWORD_RULES } from '../../password';
import { Roles } from '../roles/roles';
import { ActivityLog } from '../activity-log/activity-log';

export type StaffTab = 'staff' | 'roles' | 'activity';
type StatusFilter = '' | 'active' | 'locked' | 'disabled';

const PAGE_SIZE = 10;
const CASHIER_ROLE_ID = 3;
const TONES = [
  'bg-[#00c066]/10 text-[#00994f]',
  'bg-blue-50 text-blue-500',
  'bg-amber-50 text-amber-500',
  'bg-purple-50 text-purple-500',
];
const USERNAME = /^[a-z0-9._-]{3,30}$/;

@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule, NgTemplateOutlet, HeaderTools, Modal, Roles, ActivityLog],
  templateUrl: './users.html',
  host: { class: 'block' },
})
export class Users {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  store = inject(StaffStore);

  meId = CURRENT_USER_ID;
  when = formatWhen;
  clock = clock;

  // ---------- Tabs ----------
  tabs: { id: StaffTab; label: string }[] = [
    { id: 'staff', label: 'Staff' },
    { id: 'roles', label: 'Roles' },
    { id: 'activity', label: 'Activity log' },
  ];
  tab = signal<StaffTab>('staff');

  // ---------- Search, filters, paging ----------
  search = signal('');
  roleFilter = signal<number | null>(null);
  statusFilter = signal<StatusFilter>('');
  page = signal(1);

  filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const r = this.roleFilter();
    const s = this.statusFilter();
    return this.store
      .users()
      .filter(
        (u) =>
          (r === null || u.roleIds.includes(r)) &&
          (!s || this.status(u) === s) &&
          (!q ||
            u.name.toLowerCase().includes(q) ||
            u.username.includes(q) ||
            u.email.toLowerCase().includes(q)),
      );
  });
  pageCount = computed(() => Math.max(Math.ceil(this.filtered().length / PAGE_SIZE), 1));
  rows = computed(() => {
    const start = (Math.min(this.page(), this.pageCount()) - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });
  pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i + 1));

  onSearch(v: string) {
    this.search.set(v);
    this.page.set(1);
  }
  onRole(v: string) {
    this.roleFilter.set(v ? Number(v) : null);
    this.page.set(1);
  }
  onStatus(v: string) {
    this.statusFilter.set(v as StatusFilter);
    this.page.set(1);
  }
  goTo(p: number) {
    this.page.set(Math.min(Math.max(p, 1), this.pageCount()));
  }

  /** disabled wins over locked: a disabled account can't sign in either way */
  status(u: StaffUser): Exclude<StatusFilter, ''> {
    if (u.status === 'disabled') return 'disabled';
    return this.store.isLocked(u) ? 'locked' : 'active';
  }

  rolesOf(u: StaffUser) {
    const byId = this.store.roleById();
    return u.roleIds.map((id) => byId.get(id)).filter((r) => !!r);
  }

  initials(u: StaffUser) {
    const p = u.name.trim().split(/\s+/);
    return (
      (p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : (p[0]?.[1] ?? ''))
    ).toUpperCase();
  }
  tone(u: StaffUser) {
    return TONES[(u.id - 1) % TONES.length];
  }

  // ---------- Unlock / disable / enable ----------
  async unlock(u: StaffUser) {
    const ok = await this.confirm.ask({
      tone: 'info',
      title: 'Unlock account?',
      message: `${u.name} can sign in again straight away. Their failed sign-in count is reset.`,
      confirmText: 'Unlock',
      confirmIcon: 'hgi-square-unlock-02',
    });
    if (!ok) return;
    // TODO: POST /api/v1/users/{id}/unlock
    this.store.updateUser(u.id, { lockedUntil: null, failedAttempts: 0 });
    this.toast.success('Account unlocked', `${u.name} can sign in again.`);
  }

  async disable(u: StaffUser) {
    if (u.id === this.meId) {
      this.toast.error('Not allowed', 'You cannot disable your own account.');
      return;
    }
    if (this.store.isLastAdmin(u)) {
      this.toast.error(
        'Keep one admin',
        'At least one active admin is needed to manage the system.',
      );
      return;
    }
    const ok = await this.confirm.ask({
      tone: 'warning',
      title: 'Disable account?',
      message: `${u.name} will be signed out and can't sign in until the account is enabled again.`,
      confirmText: 'Disable',
      confirmIcon: 'hgi-user-block-01',
    });
    if (!ok) return;
    // TODO: POST /api/v1/users/{id}/disable (server revokes their refresh tokens)
    this.store.updateUser(u.id, { status: 'disabled' });
    this.toast.warning('Account disabled', `${u.name} can no longer sign in.`);
  }

  enable(u: StaffUser) {
    // TODO: POST /api/v1/users/{id}/enable
    this.store.updateUser(u.id, { status: 'active' });
    this.toast.success('Account enabled', `${u.name} can sign in again.`);
  }

  // ---------- Create / edit ----------
  formOpen = signal(false);
  editing = signal<StaffUser | null>(null);
  showPassword = signal(false);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    username: ['', [Validators.required, Validators.pattern(USERNAME)]],
    email: ['', [Validators.required, Validators.email]],
    roleId: this.fb.control<number>(CASHIER_ROLE_ID),
    password: ['', PASSWORD_RULES],
  });

  invalid(c: AbstractControl) {
    return c.invalid && c.touched;
  }

  openCreate() {
    this.editing.set(null);
    this.form.reset({ name: '', username: '', email: '', roleId: CASHIER_ROLE_ID, password: '' });
    this.form.controls.password.enable();
    this.showPassword.set(false);
    this.formOpen.set(true);
  }

  openEdit(u: StaffUser) {
    this.editing.set(u);
    this.form.reset({
      name: u.name,
      username: u.username,
      email: u.email,
      roleId: u.roleIds[0] ?? CASHIER_ROLE_ID,
      password: '',
    });
    this.form.controls.password.disable(); // passwords change through "Reset password"
    this.formOpen.set(true);
  }

  /** "Edit roles" link under the role picker */
  goToRoles() {
    this.formOpen.set(false);
    this.tab.set('roles');
  }

  fillPassword() {
    this.form.controls.password.setValue(generatePassword());
    this.form.controls.password.markAsTouched();
    this.showPassword.set(true);
  }

  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.info('Copied', 'The password is on your clipboard.');
    } catch {
      this.toast.error('Could not copy', 'Select the password and copy it by hand.');
    }
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const value = {
      name: raw.name.trim(),
      username: raw.username.trim().toLowerCase(),
      email: raw.email.trim().toLowerCase(),
      roleIds: [raw.roleId],
    };
    const current = this.editing();
    const others = this.store.users().filter((u) => u.id !== current?.id);

    if (others.some((u) => u.username === value.username)) {
      this.form.controls.username.setErrors({ duplicate: true });
      return;
    }
    if (others.some((u) => u.email === value.email)) {
      this.form.controls.email.setErrors({ duplicate: true });
      return;
    }
    if (current) {
      if (this.store.isLastAdmin(current) && raw.roleId !== ADMIN_ROLE_ID) {
        this.toast.error(
          'Keep one admin',
          'At least one active admin is needed to manage the system.',
        );
        return;
      }
      // TODO: PUT /api/v1/users/{id}
      this.store.updateUser(current.id, value);
      this.toast.success('Changes saved', 'The staff account has been updated.');
    } else {
      // TODO: POST /api/v1/users { ...value, password: raw.password } (server should force a change on first sign-in)
      const id = Math.max(0, ...this.store.users().map((u) => u.id)) + 1;
      const user: StaffUser = {
        id,
        ...value,
        status: 'active',
        lockedUntil: null,
        failedAttempts: 0,
        lastLoginAt: null,
      };
      this.store.users.update((list) => [user, ...list]);
      this.page.set(1);
      this.toast.success('User created', 'The new staff account is ready.');
    }
    this.formOpen.set(false);
  }

  // ---------- Reset password ----------
  resetOpen = signal(false);
  resetting = signal<StaffUser | null>(null);
  showReset = signal(false);
  resetForm = this.fb.group({ password: ['', PASSWORD_RULES] });

  openReset(u: StaffUser) {
    this.resetting.set(u);
    this.resetForm.reset({ password: '' });
    this.showReset.set(false);
    this.resetOpen.set(true);
  }

  fillReset() {
    this.resetForm.controls.password.setValue(generatePassword());
    this.resetForm.controls.password.markAsTouched();
    this.showReset.set(true);
  }

  saveReset() {
    if (this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }
    const u = this.resetting();
    // TODO: POST /api/v1/users/{id}/reset-password (also clears the lock)
    if (u) this.store.updateUser(u.id, { lockedUntil: null, failedAttempts: 0 });
    this.resetOpen.set(false);
    this.toast.info('Password reset', `A new password has been set for ${u?.name}.`);
  }

  // ---------- Delete ----------
  async remove(u: StaffUser) {
    if (u.id === this.meId) return;
    if (this.store.isLastAdmin(u)) {
      this.toast.error('Keep one admin', 'Add another admin before deleting this one.');
      return;
    }
    const ok = await this.confirm.ask({
      title: 'Delete staff?',
      message: `Are you sure you want to delete ${u.name}? Their past orders are kept.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    // TODO: DELETE /api/v1/users/{id}
    this.store.users.update((list) => list.filter((x) => x.id !== u.id));
    this.toast.success('Staff deleted', `${u.name} no longer has access.`);
  }
}
