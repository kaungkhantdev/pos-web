import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { OrderType } from '../../../../shared/enums/order-type';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { OrderTypeLabelPipe } from '../../../../shared/pipes/order-type-label.pipe';
import { CLOSED_STATUSES, ORDERS, STATUS_STYLE, TYPE_STYLE } from '../../data/orders.mock';
import { orderTotal } from '../../data/order-money';
import { Order } from '../../data/order.model';
import { OrderDetail } from '../order-detail/order-detail';

type Tab = 'all' | OrderType | 'completed';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-orders',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    HeaderTools,
    BahtPipe,
    OrderTypeLabelPipe,
    OrderDetail,
  ],
  templateUrl: './orders.html',
  host: { class: 'block' },
})
export class Orders {
  private router = inject(Router);

  statusStyle = STATUS_STYLE;
  typeStyle = TYPE_STYLE;

  orders = signal<Order[]>(ORDERS);

  // ---------- Money ----------
  /** prices include VAT, so this is what the customer pays */
  total(o: Order) {
    return orderTotal(o);
  }
  itemCount(o: Order) {
    return o.lines.reduce((n, l) => n + l.qty, 0);
  }

  /** "Table T1", "Tables T3, T4", "#A-231 · Walk-in", "#D-118 · Anong Prasert" */
  where(o: Order) {
    if (o.type === 'dine_in') {
      const t = o.tables ?? [];
      return `${t.length > 1 ? 'Tables' : 'Table'} ${t.join(', ')}`;
    }
    return `#${o.ref} · ${o.customer?.name ?? 'Walk-in'}`;
  }

  // ---------- Stats ----------
  stats = computed(() => {
    const open = this.orders().filter((o) => !CLOSED_STATUSES.includes(o.status));
    const count = (t: OrderType) => open.filter((o) => o.type === t).length;
    return [
      {
        label: 'Open Orders',
        value: open.length,
        icon: 'hgi-invoice-03' as string | null,
        paths: [] as string[],
      },
      { label: 'Dine-in', value: count('dine_in'), icon: null, paths: TYPE_STYLE.dine_in.paths },
      { label: 'Takeaway', value: count('takeaway'), icon: null, paths: TYPE_STYLE.takeaway.paths },
      { label: 'Delivery', value: count('delivery'), icon: null, paths: TYPE_STYLE.delivery.paths },
    ];
  });

  // ---------- Tabs, search, paging ----------
  tabs: { key: Tab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'dine_in', label: 'Dine-in' },
    { key: 'takeaway', label: 'Takeaway' },
    { key: 'delivery', label: 'Delivery' },
    { key: 'completed', label: 'Completed' },
  ];
  tab = signal<Tab>('all');
  search = signal('');
  page = signal(1);

  filtered = computed(() => {
    const t = this.tab();
    const q = this.search().trim().toLowerCase().replace(/^#/, '');
    return this.orders()
      .filter((o) =>
        t === 'all' ? true : t === 'completed' ? CLOSED_STATUSES.includes(o.status) : o.type === t,
      )
      .filter(
        (o) =>
          !q ||
          o.id.toLowerCase().includes(q) ||
          (o.tables ?? []).some((t) => t.toLowerCase() === q) ||
          (o.ref ?? '').toLowerCase().includes(q) ||
          (o.customer?.name ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });
  pageCount = computed(() => Math.max(Math.ceil(this.filtered().length / PAGE_SIZE), 1));
  rows = computed(() => {
    const start = (Math.min(this.page(), this.pageCount()) - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });
  pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i + 1));

  setTab(t: Tab) {
    this.tab.set(t);
    this.page.set(1);
  }

  onSearch(value: string) {
    this.search.set(value);
    this.page.set(1);
  }

  goTo(p: number) {
    this.page.set(Math.min(Math.max(p, 1), this.pageCount()));
  }

  // ---------- Detail ----------
  detailOpen = signal(false);
  viewingId = signal<string | null>(null);
  viewing = computed(() => this.orders().find((o) => o.id === this.viewingId()) ?? null);
  /** gets focus back when the panel closes */
  private opener: HTMLElement | null = null;

  view(o: Order, opener?: HTMLElement) {
    this.opener = opener ?? null;
    this.viewingId.set(o.id);
    this.detailOpen.set(true);
  }

  /** a refund or void from the panel */
  saveOrder(next: Order) {
    this.orders.update((list) => list.map((x) => (x.id === next.id ? next : x)));
  }

  onDetailClosed() {
    this.opener?.focus();
    this.opener = null;
  }

  constructor() {
    // /orders?view=ORD-1042 opens that order (used by the POS active-order cards)
    const id = inject(ActivatedRoute).snapshot.queryParamMap.get('view');
    const linked = this.orders().find((o) => o.id === id);
    if (linked) this.view(linked);
  }

  pay(o: Order) {
    this.detailOpen.set(false);
    this.router.navigate(['/pos'], { queryParams: { order: o.id } });
  }

  print(o: Order) {
    // TODO: send to the receipt / kitchen printer instead of the browser dialog
    this.viewingId.set(o.id);
    window.print();
  }
}
