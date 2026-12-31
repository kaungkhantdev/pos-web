import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../../core/notify/toast.service';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { StaffUser } from '../../data/user.modal';
import { StaffStore } from '../../data/staff.store';
import { StaffService } from '../../data/staff.service';
import { ApiError } from '../../../../core/api/api.types';
import { errorMessage } from '../../../../core/api/error-messages';
import { applyFieldErrors } from '../../../../core/api/form-errors';
import { finalize, Observable } from 'rxjs';
import { clock, formatWhen } from '../../data/when';
import { generatePassword, PASSWORD_RULES } from '../../password';
import { Roles } from '../roles/roles';
import { ActivityLog } from '../activity-log/activity-log';

export type StaffTab = 'staff' | 'roles' | 'activity';
type StatusFilter = '' | 'active' | 'locked' | 'disabled';

const PAGE_SIZE = 10;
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
export class Users implements OnInit {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private auth = inject(AuthService);
  private staffService = inject(StaffService);
  store = inject(StaffStore);
  /** waiting for pos-api */
  busy = signal(false);

  ngOnInit() {
    this.store.load();
  }

  /** a call to pos-api; the saved user goes in the list, errors become a toast */
  private act(call: Observable<StaffUser>, failTitle: string, done: (u: StaffUser) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    call.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (u) => {
        this.store.putUser(u);
        done(u);
      },
      error: (e) => this.toast.error(failTitle, errorMessage(e)),
    });
  }

  /** a new person starts with the first role that isn't Admin */
  private defaultRoleId() {
    const admin = this.store.adminRoleId();
    const roles = this.store.rolesICanGive();
    return (roles.find((r) => r.id !== admin) ?? roles[0])?.id ?? 0;
  }

  /** the signed-in user, who can't disable or remove their own account */
  meId = computed(() => this.auth.user()?.id ?? null);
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
    this.act(this.staffService.unlock(u.id), 'Account not unlocked', () =>
      this.toast.success('Account unlocked', `${u.name} can sign in again.`),
    );
  }

  async disable(u: StaffUser) {
    if (u.id === this.meId()) {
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
    // pos-api also signs them out everywhere
    this.act(this.staffService.disable(u.id), 'Account not disabled', () =>
      this.toast.warning('Account disabled', `${u.name} can no longer sign in.`),
    );
  }

  enable(u: StaffUser) {
    this.act(this.staffService.enable(u.id), 'Account not enabled', () =>
      this.toast.success('Account enabled', `${u.name} can sign in again.`),
    );
  }

  // ---------- Create / edit ----------
  formOpen = signal(false);
  editing = signal<StaffUser | null>(null);
  showPassword = signal(false);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    username: ['', [Validators.required, Validators.pattern(USERNAME)]],
    email: ['', [Validators.required, Validators.email]],
    roleId: this.fb.control<number>(0, Validators.min(1)),
    password: ['', PASSWORD_RULES],
  });

  invalid(c: AbstractControl) {
    return c.invalid && c.touched;
  }

  openCreate() {
    this.editing.set(null);
    this.form.reset({
      name: '',
      username: '',
      email: '',
      roleId: this.defaultRoleId(),
      password: '',
    });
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
      roleId: u.roleIds[0] ?? this.defaultRoleId(),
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
    if (current && this.store.isLastAdmin(current) && raw.roleId !== this.store.adminRoleId()) {
      this.toast.error(
        'Keep one admin',
        'At least one active admin is needed to manage the system.',
      );
      return;
    }
    const request = {
      name: value.name,
      username: value.username,
      email: value.email,
      roleId: raw.roleId,
    };
    if (this.busy()) return;
    this.busy.set(true);
    (current
      ? this.staffService.update(current.id, request)
      : this.staffService.create({ ...request, password: raw.password })
    )
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (saved) => {
          this.store.putUser(saved);
          if (current) this.toast.success('Changes saved', 'The staff account has been updated.');
          else {
            this.page.set(1);
            this.toast.success('User created', 'The new staff account is ready.');
          }
          this.formOpen.set(false);
        },
        error: (e) => {
          if (e instanceof ApiError && e.code === 'USERNAME_TAKEN') {
            this.form.controls.username.setErrors({ duplicate: true });
            return;
          }
          if (e instanceof ApiError && e.code === 'EMAIL_TAKEN') {
            this.form.controls.email.setErrors({ duplicate: true });
            return;
          }
          applyFieldErrors(this.form, e);
          this.toast.error('Staff not saved', errorMessage(e));
        },
      });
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
    if (!u) return;
    // also lifts a lock
    this.act(
      this.staffService.resetPassword(u.id, this.resetForm.getRawValue().password),
      'Password not reset',
      () => {
        this.resetOpen.set(false);
        this.toast.info('Password reset', `A new password has been set for ${u.name}.`);
      },
    );
  }

  // ---------- Delete ----------
  async remove(u: StaffUser) {
    if (u.id === this.meId()) return;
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
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.staffService
      .remove(u.id)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.store.removeUser(u.id);
          this.toast.success('Staff deleted', `${u.name} no longer has access.`);
        },
        error: (e) => this.toast.error('Staff not deleted', errorMessage(e)),
      });
  }
}
