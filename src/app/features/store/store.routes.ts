import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

export const storeRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./components/store/store').then((m) => m.Store),
    canDeactivate: [unsavedChangesGuard],
  },
];
