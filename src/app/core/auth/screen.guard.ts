import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ToastService } from '../notify/toast.service';
import { AuthService } from './auth.service';
import { NO_ACCESS_URL } from './screens';

/** Opens a screen only with a permission for it (see SCREENS); otherwise goes to one the user can open. */
export const screenGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  // an account without a store is signed out by StoreResolver, which runs after the guards
  if (auth.user()?.storeId == null || auth.canOpen(state.url)) return true;

  inject(ToastService).warning("You can't open that screen", 'Ask a manager if you need access.');
  return inject(Router).parseUrl(auth.home());
};

/** The "no access" page is only for people without any screen, e.g. after a reload once a role was given. */
export const noAccessGuard: CanActivateFn = () => {
  const home = inject(AuthService).home();
  return home === NO_ACCESS_URL || inject(Router).parseUrl(home);
};
