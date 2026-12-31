import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { guestGuard } from './core/auth/guest.guard';
import { AuthLayout } from './core/layout/auth-layout/auth-layout';
import { AppShell } from './core/layout/app-shell/app-shell';
import { authGuard } from './core/auth/auth.guard';
import { AuthService } from './core/auth/auth.service';
import { noAccessGuard, screenGuard } from './core/auth/screen.guard';
import { StoreResolver } from './core/store/store.resolver';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    // signed out: authGuard sends them to the login page from there
    redirectTo: () => {
      const auth = inject(AuthService);
      return auth.isLoggedIn() ? auth.home() : '/dashboard';
    },
  },
  {
    path: 'auth',
    component: AuthLayout,
    canActivate: [guestGuard],
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },
  {
    path: '',
    component: AppShell,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    resolve: { store: StoreResolver },
    children: [
      {
        path: 'dashboard',
        title: 'Dashboard',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.dashboardRoutes),
      },
      {
        path: 'pos',
        title: 'POS',
        canActivate: [screenGuard],
        loadChildren: () => import('./features/pos/pos.routes').then((m) => m.posRoutes),
      },
      {
        path: 'categories',
        title: 'Menu Categories',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/categories/category.routes').then((m) => m.categoriesRoutes),
      },
      {
        path: 'inventory',
        title: 'Ingredients',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/inventory/inventory.routes').then((m) => m.inventoryRoutes),
      },
      {
        path: 'customers',
        title: 'Customers',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/customers/customer.routes').then((m) => m.customerRoutes),
      },
      {
        path: 'tables',
        title: 'Tables',
        canActivate: [screenGuard],
        loadChildren: () => import('./features/tables/table.routes').then((m) => m.tableRoutes),
      },
      {
        path: 'orders',
        title: 'Orders',
        canActivate: [screenGuard],
        loadChildren: () => import('./features/orders/order.routes').then((m) => m.orderRoutes),
      },
      {
        path: 'kitchen',
        title: 'Kitchen Display',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/kitchen/kitchen.routes').then((m) => m.kitchenRoutes),
      },
      {
        path: 'reports',
        title: 'Reports',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/reports/report.routes').then((m) => m.reportRoutes),
      },
      {
        path: 'products',
        title: 'Menu Items',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/products/product.routes').then((m) => m.productRoutes),
      },
      {
        path: 'users',
        title: 'Staff',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/users/user.routes').then((m) => m.userRoutes),
      },
      {
        path: 'store',
        title: 'Store',
        canActivate: [screenGuard],
        loadChildren: () =>
          import('./features/store/store.routes').then((m) => m.storeRoutes),
      },
      {
        path: 'no-access',
        title: 'No access',
        canActivate: [noAccessGuard],
        loadComponent: () => import('./core/layout/no-access/no-access').then((m) => m.NoAccess),
      },
    ],
  },
];
// children: [
//   { path: 'store',   title: 'Store',        loadComponent: () => import('./features/store/store').then((m) => m.Store) },
// ],
