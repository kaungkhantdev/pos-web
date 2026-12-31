import { Component, inject, input, signal } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { InitialsPipe } from '../../pipes/initials.pipe';

@Component({
  imports: [InitialsPipe],
  selector: 'app-header-tools',
  host: { class: 'header-tools' },
  styleUrl: './header-tools.css',
  templateUrl: './header-tools.html',
})
export class HeaderTools {
  protected auth = inject(AuthService);
  hasUnread = signal(true);
  /** off on pages where the sidebar already shows who is signed in (POS) */
  showUser = input(true);
}
