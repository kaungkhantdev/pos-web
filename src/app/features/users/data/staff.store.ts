import { computed, inject, Service, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ApiRole, StaffService } from './staff.service';
import { ADMIN_BADGE, CUSTOM_BADGES, Permission, Role, StaffUser } from './user.modal';

/** a role from pos-api, with the badge colour the screen gives it */
export function toRole(r: ApiRole, index: number): Role {
  const isAdmin = r.isSystem && r.name.toLowerCase() === 'admin';
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    badge: isAdmin ? ADMIN_BADGE : CUSTOM_BADGES[index % CUSTOM_BADGES.length],
    permissionIds: r.permissions,
  };
}

/**
 * Staff, roles and permissions shared by the Staff and Roles tabs, loaded from pos-api.
 * The tabs save through StaffService and put the saved result here.
 */
@Service()
export class StaffStore {
  private staffService = inject(StaffService);

  readonly users = signal<StaffUser[]>([]);
  readonly roles = signal<Role[]>([]);
  readonly permissions = signal<Permission[]>([]);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);

  readonly roleById = computed(() => new Map(this.roles().map((r) => [r.id, r])));

  /** the built-in Admin role */
  readonly adminRoleId = computed(
    () => this.roles().find((r) => r.isSystem && r.name.toLowerCase() === 'admin')?.id ?? null,
  );

  /** how many people hold each role */
  readonly staffCount = computed(() => {
    const counts = new Map<number, number>();
    for (const u of this.users())
      for (const id of u.roleIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  });

  readonly activeAdmins = computed(
    () => this.users().filter((u) => u.status === 'active' && this.isAdmin(u)).length,
  );

  load() {
    this.loading.set(true);
    this.loadFailed.set(false);
    forkJoin({
      users: this.staffService.staff(),
      roles: this.staffService.roles(),
      permissions: this.staffService.permissions(),
    }).subscribe({
      next: ({ users, roles, permissions }) => {
        this.users.set(users);
        this.setRoles(roles);
        this.permissions.set(permissions);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }

  setRoles(roles: ApiRole[]) {
    let custom = 0;
    this.roles.set(roles.map((r) => toRole(r, r.isSystem ? 0 : custom++)));
  }

  isAdmin(u: StaffUser) {
    const admin = this.adminRoleId();
    return admin !== null && u.roleIds.includes(admin);
  }

  isLocked(u: StaffUser, now = new Date()) {
    return u.lockedUntil !== null && u.lockedUntil > now;
  }

  /** the only active admin can't lose admin rights, be disabled or be removed (pos-api checks it too) */
  isLastAdmin(u: StaffUser) {
    return this.isAdmin(u) && u.status === 'active' && this.activeAdmins() === 1;
  }

  /** puts what pos-api saved in the list */
  putUser(saved: StaffUser) {
    this.users.update((list) =>
      list.some((u) => u.id === saved.id)
        ? list.map((u) => (u.id === saved.id ? saved : u))
        : [saved, ...list],
    );
  }

  removeUser(id: number) {
    this.users.update((list) => list.filter((u) => u.id !== id));
  }
}
