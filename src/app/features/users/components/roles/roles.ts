import { Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { StaffStore } from '../../data/staff.store';
import { CUSTOM_BADGES, PERMISSION_GROUPS, PERMISSIONS } from '../../data/users.mock';
import { PermissionGroup, Role } from '../../data/user.modal';

@Component({
  selector: 'app-roles',
  imports: [ReactiveFormsModule, Modal],
  templateUrl: './roles.html',
  host: { class: 'block' },
})
export class Roles {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  store = inject(StaffStore);

  permissions = PERMISSIONS;
  systemTip = "Built-in roles can't be deleted";
  groups = PERMISSION_GROUPS.map((g) => ({
    ...g,
    items: PERMISSIONS.filter((p) => p.group === g.id),
  }));

  // ---------- Editor ----------
  editorOpen = signal(false);
  editing = signal<Role | null>(null);
  /** ticked permission ids in the editor */
  picked = signal<ReadonlySet<string>>(new Set());

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(50)]],
    description: ['', Validators.maxLength(160)],
  });

  pickedCount = computed(() => this.picked().size);

  invalid(c: AbstractControl) {
    return c.invalid && c.touched;
  }

  /** 'all' | 'some' | 'none' ticked in a group, for the "Select all" box */
  groupState(group: PermissionGroup): 'all' | 'some' | 'none' {
    const items = PERMISSIONS.filter((p) => p.group === group);
    const n = items.filter((p) => this.picked().has(p.id)).length;
    return n === 0 ? 'none' : n === items.length ? 'all' : 'some';
  }

  toggle(id: string) {
    this.picked.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  toggleGroup(group: PermissionGroup) {
    const ids = PERMISSIONS.filter((p) => p.group === group).map((p) => p.id);
    const selectAll = this.groupState(group) !== 'all';
    this.picked.update((s) => {
      const next = new Set(s);
      for (const id of ids) {
        if (selectAll) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  openCreate() {
    this.editing.set(null);
    this.form.reset({ name: '', description: '' });
    this.form.controls.name.enable();
    this.picked.set(new Set());
    this.editorOpen.set(true);
  }

  openEdit(r: Role) {
    this.editing.set(r);
    this.form.reset({ name: r.name, description: r.description });
    // built-in role names are used by the backend; only their permissions can change
    if (r.isSystem) this.form.controls.name.disable();
    else this.form.controls.name.enable();
    this.picked.set(new Set(r.permissionIds));
    this.editorOpen.set(true);
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const name = raw.name.trim();
    const current = this.editing();
    const taken = this.store
      .roles()
      .some((r) => r.name.toLowerCase() === name.toLowerCase() && r.id !== current?.id);
    if (taken) {
      this.form.controls.name.setErrors({ duplicate: true });
      this.form.controls.name.markAsTouched();
      return;
    }
    // keep the catalogue order
    const permissionIds = PERMISSIONS.map((p) => p.id).filter((id) => this.picked().has(id));
    const value = { name, description: raw.description.trim(), permissionIds };

    if (current) {
      // TODO: PUT /api/v1/roles/{id}
      this.store.roles.update((list) =>
        list.map((r) => (r.id === current.id ? { ...r, ...value } : r)),
      );
    } else {
      // TODO: POST /api/v1/roles
      const roles = this.store.roles();
      const id = Math.max(0, ...roles.map((r) => r.id)) + 1;
      const custom = roles.filter((r) => !r.isSystem).length;
      const badge = CUSTOM_BADGES[custom % CUSTOM_BADGES.length];
      this.store.roles.update((list) => [...list, { id, isSystem: false, badge, ...value }]);
    }
    this.editorOpen.set(false);
    this.toast.success('Role saved', `${name} has been saved.`);
  }

  // ---------- Delete ----------
  async remove(r: Role) {
    if (r.isSystem) return;
    const people = this.store.staffCount().get(r.id) ?? 0;
    if (people > 0) {
      this.toast.error(
        'Role in use',
        `Move ${people === 1 ? 'the 1 person' : `the ${people} people`} with this role to another role first.`,
      );
      return;
    }
    const ok = await this.confirm.ask({
      title: 'Delete role?',
      message: `Are you sure you want to delete ${r.name}? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    // TODO: DELETE /api/v1/roles/{id}
    this.store.roles.update((list) => list.filter((x) => x.id !== r.id));
    this.toast.success('Role deleted', `${r.name} has been removed.`);
  }
}
