// Mirrors the ERD: users, roles, permissions, role_permissions, user_roles, audit_logs

export type PermissionGroup =
  'orders' | 'menu' | 'inventory' | 'customers' | 'reports' | 'staff' | 'settings' | 'store';

/** permissions.name is "resource.action", e.g. "orders.refund" */
export interface Permission {
  id: string;
  group: PermissionGroup;
  label: string;
}

export interface Role {
  id: number;
  name: string;
  description: string;
  /** built-in roles can't be renamed or deleted */
  isSystem: boolean;
  /** Tailwind classes for the role badge */
  badge: string;
  permissionIds: string[];
}

export type UserStatus = 'active' | 'disabled';

export interface StaffUser {
  id: number;
  name: string;
  username: string;
  email: string;
  /** user_roles for the current store */
  roleIds: number[];
  status: UserStatus;
  /** set after too many wrong passwords; sign-in is blocked until then */
  lockedUntil: Date | null;
  failedAttempts: number;
  lastLoginAt: Date | null;
}

export type AuditAction =
  'signin' | 'failed_signin' | 'void' | 'refund' | 'price_change' | 'stock_adjust';

export interface AuditLog {
  id: number;
  at: Date;
  actor: string;
  action: AuditAction;
  targetType?: 'order' | 'product' | 'ingredient';
  target?: string;
  success: boolean;
  ip: string;
  userAgent: string;
  /** what happened, in words (from metadata) */
  detail: string;
}
