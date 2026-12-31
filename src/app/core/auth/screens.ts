/** permissions.name in pos-api (GET /permissions) */
export type PermissionName =
  'pos' | 'kitchen' | 'discount' | 'void' | 'menu' | 'reports' | 'staff' | 'settings' | 'inventory';

export interface Screen {
  /** the first part of the URL, same as the route's path */
  path: string;
  /** any one of these opens the screen; pos-api checks the same ones on its endpoints */
  anyOf: PermissionName[];
}

/**
 * Who can open which screen: used by the route guard, the sidebar and the page shown after sign-in.
 * The order matters: people start on the first screen they can open.
 */
export const SCREENS: Screen[] = [
  { path: 'dashboard', anyOf: ['reports'] },
  { path: 'pos', anyOf: ['pos'] },
  { path: 'kitchen', anyOf: ['kitchen'] },
  { path: 'orders', anyOf: ['pos', 'void'] },
  { path: 'tables', anyOf: ['pos', 'settings'] },
  { path: 'customers', anyOf: ['pos'] },
  { path: 'products', anyOf: ['menu'] },
  { path: 'categories', anyOf: ['menu'] },
  { path: 'inventory', anyOf: ['inventory'] },
  { path: 'reports', anyOf: ['reports'] },
  { path: 'users', anyOf: ['staff'] },
  { path: 'store', anyOf: ['settings'] },
];

/** where people without any screen end up */
export const NO_ACCESS_URL = '/no-access';
