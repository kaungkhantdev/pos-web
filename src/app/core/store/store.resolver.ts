import { RedirectCommand, ResolveFn, Router } from '@angular/router';
import { Store } from './store.model';
import { inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { StoreService } from './store.service';
import { ToastService } from '../notify/toast.service';
import { errorMessage } from '../api/error-messages';
import { catchError, of } from 'rxjs';

export const StoreResolver: ResolveFn<Store> = () => {
  const auth = inject(AuthService);
  const toast = inject(ToastService);
  const router = inject(Router);
  const stores = inject(StoreService);

  const signOut = (title: string, message: string) => {
    toast.error(title, message);
    auth.logout();
    return new RedirectCommand(router.parseUrl('/auth/login'));
  };

  const storeId = auth.user()?.storeId;
  if (storeId == null) {
    return signOut('No store', "Your account isn't assigned to a store yet. Ask a manager.");
  }

  return stores
    .load(storeId)
    .pipe(catchError((e) => of(signOut("Couldn't open your store", errorMessage(e)))));
}
