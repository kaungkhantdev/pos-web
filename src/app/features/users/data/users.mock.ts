import { AuditAction, AuditLog, Permission, PermissionGroup, Role, StaffUser } from './user.modal';

// TODO: replace with data/users.service.ts
//   GET/POST/PUT/DELETE /api/v1/users
//   POST /api/v1/users/{id}/reset-password, /unlock, /disable, /enable
//   GET/POST/PUT/DELETE /api/v1/roles, GET /api/v1/permissions
//   GET /api/v1/audit-logs?actor=&action=&success=&from=&to=
export const CURRENT_USER_ID = 2; // TODO: from AuthService (header shows Somchai K. · Manager)
export const ADMIN_ROLE_ID = 1;

export const PERMISSION_GROUPS: { id: PermissionGroup; label: string }[] = [
  { id: 'orders', label: 'Orders' },
  { id: 'menu', label: 'Menu' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'customers', label: 'Customers' },
  { id: 'reports', label: 'Reports' },
  { id: 'staff', label: 'Staff' },
  { id: 'settings', label: 'Settings' },
];

export const PERMISSIONS: Permission[] = [
  { id: 'orders.create', group: 'orders', label: 'Take orders' },
  { id: 'orders.void', group: 'orders', label: 'Void items' },
  { id: 'orders.refund', group: 'orders', label: 'Refund payments' },
  { id: 'orders.discount', group: 'orders', label: 'Apply discounts' },
  { id: 'menu.view', group: 'menu', label: 'View menu' },
  { id: 'menu.edit', group: 'menu', label: 'Edit items and prices' },
  { id: 'inventory.stock_in', group: 'inventory', label: 'Stock in' },
  { id: 'inventory.adjust', group: 'inventory', label: 'Adjust stock' },
  { id: 'customers.view', group: 'customers', label: 'View customers' },
  { id: 'customers.edit', group: 'customers', label: 'Edit customers' },
  { id: 'reports.view', group: 'reports', label: 'View reports' },
  { id: 'reports.export', group: 'reports', label: 'Export reports' },
  { id: 'staff.manage', group: 'staff', label: 'Manage staff' },
  { id: 'staff.roles', group: 'staff', label: 'Manage roles' },
  { id: 'settings.edit', group: 'settings', label: 'Edit settings' },
];

const ALL = PERMISSIONS.map((p) => p.id);

export const ROLES: Role[] = [
  {
    id: ADMIN_ROLE_ID,
    name: 'Admin',
    description: 'Full access to every store and setting.',
    isSystem: true,
    badge: 'bg-[#00c066]/10 text-[#00994f]',
    permissionIds: ALL,
  },
  {
    id: 2,
    name: 'Manager',
    description: 'Runs the shift: refunds, menu, stock and reports.',
    isSystem: true,
    badge: 'bg-violet-50 text-violet-600',
    permissionIds: ALL.filter((p) => p !== 'staff.roles' && p !== 'settings.edit'),
  },
  {
    id: 3,
    name: 'Cashier',
    description: 'Takes orders and payments at the counter.',
    isSystem: true,
    badge: 'bg-blue-50 text-blue-600',
    permissionIds: ['orders.create', 'orders.discount', 'menu.view', 'customers.view'],
  },
  {
    id: 4,
    name: 'Shift Lead',
    description: 'Senior cashier who can void items and receive stock.',
    isSystem: false,
    badge: 'bg-teal-50 text-teal-600',
    permissionIds: [
      'orders.create',
      'orders.void',
      'orders.discount',
      'menu.view',
      'inventory.stock_in',
      'customers.view',
      'reports.view',
    ],
  },
  {
    id: 5,
    name: 'Waiter',
    description: 'Takes orders at the table.',
    isSystem: false,
    badge: 'bg-amber-50 text-amber-600',
    permissionIds: ['orders.create', 'menu.view'],
  },
  {
    id: 6,
    name: 'Kitchen',
    description: 'Works the Kitchen Display.',
    isSystem: false,
    badge: 'bg-orange-50 text-orange-600',
    permissionIds: ['menu.view'],
  },
];

/** badge colours handed to custom roles, in turn */
export const CUSTOM_BADGES = [
  'bg-teal-50 text-teal-600',
  'bg-amber-50 text-amber-600',
  'bg-orange-50 text-orange-600',
  'bg-pink-50 text-pink-600',
  'bg-sky-50 text-sky-600',
];

/** today at hh:mm, or `daysAgo` days back */
function at(hh: number, mm: number, daysAgo = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hh, mm, 0, 0);
  return d;
}

/** locked accounts open again 15 minutes after the 5th wrong password */
const lockedFor15 = () => new Date(Date.now() + 13 * 60_000);

export const USERS: StaffUser[] = [
  {
    id: 1,
    name: 'Admin User',
    username: 'admin',
    email: 'admin@astronity.co',
    roleIds: [ADMIN_ROLE_ID],
    status: 'active',
    lockedUntil: null,
    failedAttempts: 0,
    lastLoginAt: at(11, 30),
  },
  {
    id: 2,
    name: 'Somchai K.',
    username: 'somchai',
    email: 'somchai@astronity.co',
    roleIds: [2],
    status: 'active',
    lockedUntil: null,
    failedAttempts: 0,
    lastLoginAt: at(10, 2),
  },
  {
    id: 3,
    name: 'Nok Phan',
    username: 'nok',
    email: 'nok@astronity.co',
    roleIds: [3],
    status: 'active',
    lockedUntil: lockedFor15(),
    failedAttempts: 5,
    lastLoginAt: at(9, 58),
  },
  {
    id: 4,
    name: 'Mali S.',
    username: 'mali',
    email: 'mali@astronity.co',
    roleIds: [5],
    status: 'active',
    lockedUntil: null,
    failedAttempts: 0,
    lastLoginAt: at(12, 40),
  },
  {
    id: 5,
    name: 'Preecha W.',
    username: 'preecha',
    email: 'preecha@astronity.co',
    roleIds: [4],
    status: 'disabled',
    lockedUntil: null,
    failedAttempts: 0,
    lastLoginAt: at(21, 15, 13),
  },
];

export const AUDIT_ACTIONS: Record<AuditAction, { label: string; icon: string; badge: string }> = {
  signin: { label: 'Sign-in', icon: 'hgi-login-02', badge: 'bg-green-50 text-green-600' },
  failed_signin: { label: 'Failed sign-in', icon: 'hgi-alert-02', badge: 'bg-red-50 text-red-600' },
  void: { label: 'Void', icon: 'hgi-cancel-circle', badge: 'bg-amber-50 text-amber-600' },
  refund: { label: 'Refund', icon: 'hgi-money-receive-02', badge: 'bg-violet-50 text-violet-600' },
  price_change: { label: 'Price change', icon: 'hgi-tag-01', badge: 'bg-blue-50 text-blue-600' },
  stock_adjust: { label: 'Stock adjust', icon: 'hgi-package', badge: 'bg-gray-100 text-gray-600' },
};

const POS1 = 'Safari · iPad (POS terminal 1)';
const COUNTER = 'Chrome 131 · Windows (Counter PC)';
const OFFICE = 'Chrome 131 · macOS (Office)';

export const AUDIT_LOGS: AuditLog[] = [
  {
    id: 10,
    at: at(14, 22),
    actor: 'Nok Phan',
    action: 'failed_signin',
    success: false,
    ip: '10.0.0.24',
    userAgent: COUNTER,
    detail: 'Wrong password, 5th attempt in a row. Account locked for 15 minutes.',
  },
  {
    id: 9,
    at: at(14, 5),
    actor: 'Somchai K.',
    action: 'refund',
    targetType: 'order',
    target: 'ORD-1038',
    success: true,
    ip: '10.0.0.12',
    userAgent: POS1,
    detail: '฿240 refunded to card. Reason: wrong dish served.',
  },
  {
    id: 8,
    at: at(13, 48),
    actor: 'Somchai K.',
    action: 'price_change',
    targetType: 'product',
    target: 'Pad Thai',
    success: true,
    ip: '10.0.0.12',
    userAgent: POS1,
    detail: 'Price ฿120 → ฿135',
  },
  {
    id: 7,
    at: at(13, 10),
    actor: 'Nok Phan',
    action: 'void',
    targetType: 'order',
    target: 'ORD-1041',
    success: true,
    ip: '10.0.0.24',
    userAgent: COUNTER,
    detail: 'Voided Tom Yum Soup ×1 (฿180). Reason: customer cancelled.',
  },
  {
    id: 6,
    at: at(12, 55),
    actor: 'Mali S.',
    action: 'void',
    targetType: 'order',
    target: 'ORD-1040',
    success: false,
    ip: '10.0.0.31',
    userAgent: 'Chrome · Android (Waiter tablet)',
    detail: "Not allowed: the Waiter role can't void items.",
  },
  {
    id: 5,
    at: at(11, 30),
    actor: 'Admin User',
    action: 'stock_adjust',
    targetType: 'ingredient',
    target: 'Jasmine Rice',
    success: true,
    ip: '10.0.0.5',
    userAgent: OFFICE,
    detail: 'Stock 12.0 kg → 10.5 kg. Reason: spoiled.',
  },
  {
    id: 4,
    at: at(10, 2),
    actor: 'Somchai K.',
    action: 'signin',
    success: true,
    ip: '10.0.0.12',
    userAgent: POS1,
    detail: 'Signed in with password.',
  },
  {
    id: 3,
    at: at(9, 58),
    actor: 'Nok Phan',
    action: 'signin',
    success: true,
    ip: '10.0.0.24',
    userAgent: COUNTER,
    detail: 'Signed in with staff PIN.',
  },
  {
    id: 2,
    at: at(9, 40),
    actor: 'Preecha W.',
    action: 'failed_signin',
    success: false,
    ip: '10.0.0.24',
    userAgent: COUNTER,
    detail: 'Account is disabled.',
  },
  {
    id: 1,
    at: at(22, 15, 1),
    actor: 'Admin User',
    action: 'price_change',
    targetType: 'product',
    target: 'Green Curry',
    success: true,
    ip: '10.0.0.5',
    userAgent: OFFICE,
    detail: 'Price ฿150 → ฿160',
  },
];
