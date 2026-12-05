// Test data for the Staff, Roles and Activity log specs, in pos-api's shape. Not used by the app.
import { AuditLog } from '../data/user.modal';
import { ApiRole } from '../data/staff.service';

/** the signed-in user in the specs (Somchai K. · Manager) */
export const CURRENT_USER_ID = 2;
export const ADMIN_ROLE = 1;

/** GET /api/v1/permissions: the six seeded in V3 */
export const PERMISSIONS = [
  {
    id: 1,
    name: 'pos',
    resource: 'order',
    description: 'Take orders and payments on the POS screen',
  },
  { id: 2, name: 'kitchen', resource: 'kitchen', description: 'Use the kitchen / barista display' },
  { id: 3, name: 'discount', resource: 'order', description: 'Apply discounts' },
  { id: 4, name: 'void', resource: 'order', description: 'Void and refund orders' },
  {
    id: 5,
    name: 'menu',
    resource: 'menu',
    description: 'Manage products, categories and modifiers',
  },
  { id: 6, name: 'reports', resource: 'report', description: 'View dashboard and reports' },
];
const ALL = PERMISSIONS.map((p) => p.name).sort();

/** GET /api/v1/roles: only Admin is built in */
export const ROLES: ApiRole[] = [
  {
    id: ADMIN_ROLE,
    name: 'Admin',
    description: 'Full access to every store and setting.',
    isSystem: true,
    permissions: ALL,
    staffCount: 1,
  },
  {
    id: 2,
    name: 'Manager',
    description: 'Runs the shift: refunds, menu, stock and reports.',
    isSystem: false,
    permissions: ['discount', 'kitchen', 'menu', 'pos', 'reports', 'void'],
    staffCount: 1,
  },
  {
    id: 3,
    name: 'Cashier',
    description: 'Takes orders and payments at the counter.',
    isSystem: false,
    permissions: ['discount', 'pos'],
    staffCount: 1,
  },
  {
    id: 4,
    name: 'Shift Lead',
    description: 'Senior cashier who can void items.',
    isSystem: false,
    permissions: ['discount', 'kitchen', 'pos', 'void'],
    staffCount: 1,
  },
  {
    id: 5,
    name: 'Waiter',
    description: 'Takes orders at the table.',
    isSystem: false,
    permissions: ['pos'],
    staffCount: 1,
  },
  {
    id: 6,
    name: 'Kitchen',
    description: 'Works the Kitchen Display.',
    isSystem: false,
    permissions: ['kitchen'],
    staffCount: 0,
  },
];

/** today at hh:mm, or `daysAgo` days back */
function at(hh: number, mm: number, daysAgo = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hh, mm, 0, 0);
  return d;
}
const iso = (d: Date) => d.toISOString();

/** GET /api/v1/users?storeId=1 */
export const USERS = [
  {
    id: 1,
    name: 'Admin User',
    username: 'admin',
    email: 'admin@astronity.co',
    roleIds: [ADMIN_ROLE],
    status: 'active',
    lockedUntil: null,
    failedAttempts: 0,
    lastLoginAt: iso(at(11, 30)),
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
    lastLoginAt: iso(at(10, 2)),
  },
  // locked: opens again 15 minutes after the 5th wrong password
  {
    id: 3,
    name: 'Nok Phan',
    username: 'nok',
    email: 'nok@astronity.co',
    roleIds: [3],
    status: 'active',
    lockedUntil: iso(new Date(Date.now() + 13 * 60_000)),
    failedAttempts: 5,
    lastLoginAt: iso(at(9, 58)),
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
    lastLoginAt: iso(at(12, 40)),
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
    lastLoginAt: iso(at(21, 15, 13)),
  },
] as const;

/** a user from USERS as pos-api answers after a change */
export const savedUser = (id: number, patch: Record<string, unknown> = {}) => ({
  data: { ...USERS.find((u) => u.id === id)!, ...patch },
});

const POS1 = 'Safari · iPad (POS terminal 1)';
const COUNTER = 'Chrome 131 · Windows (Counter PC)';
const OFFICE = 'Chrome 131 · macOS (Office)';

/** as the Activity log shows them */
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
    action: 'staff_change',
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
    action: 'void_item',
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
    action: 'void_item',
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
    action: 'staff_change',
    targetType: 'product',
    target: 'Green Curry',
    success: true,
    ip: '10.0.0.5',
    userAgent: OFFICE,
    detail: 'Price ฿150 → ฿160',
  },
];
