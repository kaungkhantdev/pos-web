import { computed, Service, signal } from '@angular/core';
import { ADMIN_ROLE_ID, ROLES, USERS } from './users.mock';
import { Role, StaffUser } from './user.modal';

/**
 * Staff and roles shared by the Staff and Roles tabs.
 * TODO: load from users.service.ts / roles.service.ts instead of the mocks.
 */
@Service()
export class StaffStore {
  readonly users = signal<StaffUser[]>(USERS.map((u) => ({ ...u, roleIds: [...u.roleIds] })));
  readonly roles = signal<Role[]>(
    ROLES.map((r) => ({ ...r, permissionIds: [...r.permissionIds] })),
  );

  readonly roleById = computed(() => new Map(this.roles().map((r) => [r.id, r])));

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

  isAdmin(u: StaffUser) {
    return u.roleIds.includes(ADMIN_ROLE_ID);
  }

  isLocked(u: StaffUser, now = new Date()) {
    return u.lockedUntil !== null && u.lockedUntil > now;
  }

  /** the only active admin can't lose admin rights, be disabled or be removed */
  isLastAdmin(u: StaffUser) {
    return this.isAdmin(u) && u.status === 'active' && this.activeAdmins() === 1;
  }

  updateUser(id: number, patch: Partial<StaffUser>) {
    this.users.update((list) => list.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  }
}
