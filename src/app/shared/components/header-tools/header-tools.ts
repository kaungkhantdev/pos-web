import { Component, input, signal } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-header-tools',
  host: { class: 'header-tools' },
  styleUrl: './header-tools.css',
  templateUrl: './header-tools.html',
})
export class HeaderTools {
  hasUnread = signal(true);
  /** off on pages where the sidebar already shows who is signed in (POS) */
  showUser = input(true);
}
