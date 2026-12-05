// Mirrors the ERD: users, roles, permissions, role_permissions, user_roles, audit_logs

/** permissions.resource: what a permission is about, used to group the checkboxes */
export type PermissionGroup = string;

/** GET /api/v1/permissions: permissions.name, e.g. "void" */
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

/** audit_logs.action written by pos-api */
export type AuditAction =
  | 'signin'
  | 'failed_signin'
  | 'void_item'
  | 'void_order'
  | 'refund'
  | 'stock_adjust'
  | 'staff_change';

export interface AuditLog {
  id: number;
  at: Date;
  actor: string;
  action: AuditAction;
  targetType?: string;
  target?: string;
  success: boolean;
  ip: string;
  userAgent: string;
  /** what happened, in words (from metadata) */
  detail: string;
}

/** headings for permissions.resource on the role editor */
export const PERMISSION_GROUP_LABELS: Record<string, string> = {
  order: 'Orders',
  kitchen: 'Kitchen',
  menu: 'Menu',
  report: 'Reports',
};

/** the built-in Admin role's badge; other roles take CUSTOM_BADGES in turn */
export const ADMIN_BADGE = 'bg-[#00c066]/10 text-[#00994f]';

/** badge colours handed to custom roles, in turn */
export const CUSTOM_BADGES = [
  'bg-teal-50 text-teal-600',
  'bg-amber-50 text-amber-600',
  'bg-orange-50 text-orange-600',
  'bg-pink-50 text-pink-600',
  'bg-sky-50 text-sky-600',
];

export const AUDIT_ACTIONS: Record<AuditAction, { label: string; icon: string; badge: string }> = {
  signin: { label: 'Sign-in', icon: 'hgi-login-02', badge: 'bg-green-50 text-green-600' },
  failed_signin: { label: 'Failed sign-in', icon: 'hgi-alert-02', badge: 'bg-red-50 text-red-600' },
  void_item: { label: 'Void item', icon: 'hgi-cancel-circle', badge: 'bg-amber-50 text-amber-600' },
  void_order: {
    label: 'Void order',
    icon: 'hgi-cancel-circle',
    badge: 'bg-amber-50 text-amber-600',
  },
  refund: { label: 'Refund', icon: 'hgi-money-receive-02', badge: 'bg-violet-50 text-violet-600' },
  stock_adjust: { label: 'Stock adjust', icon: 'hgi-package', badge: 'bg-gray-100 text-gray-600' },
  staff_change: {
    label: 'Staff change',
    icon: 'hgi-user-edit-01',
    badge: 'bg-blue-50 text-blue-600',
  },
};
