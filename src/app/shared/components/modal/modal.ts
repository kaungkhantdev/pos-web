import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  model,
  output,
} from '@angular/core';

const WIDTHS = { xs: 'max-w-xs', sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl' } as const;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let nextId = 0;

/**
 * Dialog with the keyboard basics built in:
 * - on open, focus moves to the first field (or `[data-autofocus]`), not the ✕
 * - Tab / Shift+Tab stay inside the dialog
 * - on close, focus goes back to whatever opened it
 */
@Component({
  imports: [],
  selector: 'app-modal',
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(document:keydown.tab)': 'onTab($any($event))',
    '(document:keydown.shift.tab)': 'onTab($any($event))',
  },
  styleUrl: './modal.css',
  templateUrl: './modal.html',
})
export class Modal {
  open = model(false);
  title = input('');
  subtitle = input('');
  icon = input('');
  size = input<keyof typeof WIDTHS>('md');
  /** fires when closed by backdrop, ✕ or Escape */
  closed = output<void>();

  widths = WIDTHS;
  titleId = `modal-title-${++nextId}`;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private opener: HTMLElement | null = null;

  constructor() {
    effect(() => {
      if (this.open()) {
        this.opener = document.activeElement as HTMLElement | null;
        afterNextRender(() => this.focusFirst(), { injector: this.injector });
      } else if (this.opener) {
        const back = this.opener;
        this.opener = null;
        // wait for the page to re-render: the opener may now be disabled or gone.
        // Only if focus was dropped (body): another dialog or the page may have moved it on purpose.
        setTimeout(() => {
          const dropped = !document.activeElement || document.activeElement === document.body;
          if (dropped && back.isConnected && !(back as HTMLButtonElement).disabled && back.offsetParent)
            back.focus();
        });
      }
    });
  }

  close() {
    this.open.set(false);
    this.closed.emit();
  }

  onEscape() {
    if (this.open()) this.close();
  }

  onTab(e: KeyboardEvent) {
    if (!this.open()) return;
    const items = this.focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!this.dialog()?.contains(active)) {
      first.focus();
      e.preventDefault();
    } else if (e.shiftKey && active === first) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && active === last) {
      first.focus();
      e.preventDefault();
    }
  }

  private dialog() {
    return this.host.nativeElement.querySelector<HTMLElement>('[role="dialog"]');
  }

  private focusables() {
    const d = this.dialog();
    if (!d) return [];
    return Array.from(d.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null,
    );
  }

  private focusFirst() {
    const d = this.dialog();
    if (!d || d.contains(document.activeElement)) return;
    const items = this.focusables();
    const target =
      d.querySelector<HTMLElement>('[data-autofocus]') ??
      items.find((el) => !el.hasAttribute('data-modal-close')) ??
      items[0];
    target?.focus();
  }
}
