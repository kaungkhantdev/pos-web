import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { OrderTypeLabelPipe } from '../../../../shared/pipes/order-type-label.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { errorMessage } from '../../../../core/api/error-messages';
import { Ticket, TicketStatus } from '../../data/kitchen.model';
import { KitchenService } from '../../data/kitchen.service';
import { OrderType } from '../../../../shared/enums/order-type';

const PRIORITY_AFTER = 8 * 60_000; // preparing longer than this → priority
/** new tickets show up without a refresh */
const REFRESH_EVERY = 15_000;

@Component({
  selector: 'app-kitchen',
  imports: [DatePipe, HeaderTools, OrderTypeLabelPipe],
  templateUrl: './kitchen.html',
  // replaces the kit's <main class="flex-1 flex flex-col min-w-0 overflow-hidden">
  host: { class: 'flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden' },
})
export class Kitchen {
  private toast = inject(ToastService);
  private kitchenService = inject(KitchenService);

  now = signal(Date.now());
  /** GET /api/v1/kitchen-ticket */
  readonly board$ = rxResource({ stream: () => this.kitchenService.board() });
  tickets = computed(() => (this.board$.hasValue() ? this.board$.value() : []));
  loading = this.board$.isLoading;
  /** ticket ids waiting for the API, so a double tap doesn't move a ticket twice */
  busy = signal<Set<number>>(new Set());

  filter = signal<OrderType | 'all'>('all');
  filters: (OrderType | 'all')[] = ['all', 'dine_in', 'takeaway', 'delivery'];

  columns: { status: TicketStatus; label: string; dot: string }[] = [
    { status: 'queued', label: 'Queued', dot: 'bg-gray-400' },
    { status: 'preparing', label: 'Preparing', dot: 'bg-amber-400' },
    { status: 'ready', label: 'Ready', dot: 'bg-green-500' },
    { status: 'completed', label: 'Completed', dot: 'bg-indigo-500' },
  ];

  board = computed(() => {
    const f = this.filter();
    const board: Record<TicketStatus, Ticket[]> = {
      queued: [],
      preparing: [],
      ready: [],
      completed: [],
    };
    for (const t of this.tickets()) {
      if (f === 'all' || t.type === f) board[t.status].push(t);
    }
    // marked priority first, then oldest (the API's order)
    for (const list of Object.values(board))
      list.sort((a, b) => Number(b.flagged) - Number(a.flagged));
    // newest served first in Completed
    board.completed.sort((a, b) => (b.servedAt ?? 0) - (a.servedAt ?? 0));
    return board;
  });

  constructor() {
    const clock = setInterval(() => this.now.set(Date.now()), 1000);
    const refresh = setInterval(() => {
      if (!this.board$.isLoading() && !this.busy().size) this.board$.reload();
    }, REFRESH_EVERY);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      clearInterval(refresh);
    });
  }

  /** marked by staff, or cooking for too long */
  isPriority(t: Ticket) {
    return (
      t.flagged ||
      (t.status === 'preparing' && this.now() - (t.startedAt ?? t.createdAt) >= PRIORITY_AFTER)
    );
  }

  timer(t: Ticket): string {
    if (t.status === 'ready') return 'ready';
    if (t.status === 'completed') return 'served';
    const since = t.status === 'preparing' ? (t.startedAt ?? t.createdAt) : t.createdAt;
    const ms = this.now() - since;
    if (t.status === 'queued' && ms < 60_000) return 'just now';
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  timerClass(t: Ticket): string {
    if (this.isPriority(t)) return 'text-red-600 bg-red-50';
    const map: Record<TicketStatus, string> = {
      queued: 'text-gray-500 bg-gray-100',
      preparing: 'text-amber-600 bg-amber-50',
      ready: 'text-green-600 bg-green-50',
      completed: 'text-indigo-600 bg-indigo-50',
    };
    return map[t.status];
  }

  cookMinutes(t: Ticket) {
    return Math.round(((t.servedAt ?? this.now()) - t.createdAt) / 60_000);
  }

  start(t: Ticket) {
    this.move(t, 'preparing');
  }

  markReady(t: Ticket) {
    this.move(t, 'ready', () =>
      this.toast.success('Order ready', 'Front of house has been told it is ready to serve.'),
    );
  }

  bump(t: Ticket) {
    this.move(t, 'completed');
  }

  toggleFlag(t: Ticket) {
    if (this.busy().has(t.id)) return;
    this.setBusy(t.id, true);
    this.kitchenService.setPriority(t.id, !t.flagged).subscribe({
      next: (saved) => this.replace(saved),
      error: (e) => this.fail(t, e),
    });
  }

  private move(t: Ticket, status: TicketStatus, done?: () => void) {
    if (this.busy().has(t.id)) return;
    this.setBusy(t.id, true);
    this.kitchenService.move(t.id, status).subscribe({
      next: (saved) => {
        this.replace(saved);
        done?.();
      },
      error: (e) => this.fail(t, e),
    });
  }

  private replace(saved: Ticket) {
    this.setBusy(saved.id, false);
    this.board$.update((list) => list?.map((x) => (x.id === saved.id ? saved : x)));
  }

  private fail(t: Ticket, e: unknown) {
    this.setBusy(t.id, false);
    this.toast.error('Ticket not updated', errorMessage(e));
    this.board$.reload();
  }

  private setBusy(id: number, on: boolean) {
    this.busy.update((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
