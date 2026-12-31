import { Component, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { OrderType } from '../../../../shared/enums/order-type';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { OrderTypeLabelPipe } from '../../../../shared/pipes/order-type-label.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { errorMessage } from '../../../../core/api/error-messages';
import { Order, OrderStatus, OrderSummary, STATUS_STYLE, TYPE_STYLE } from '../../data/order.model';
import { OrderService } from '../../data/order.service';
import { OrderDetail } from '../order-detail/order-detail';

type Tab = 'all' | OrderType | 'completed';

const PAGE_SIZE = 10;
/** enough to count every open order for the stat cards */
const OPEN_LIMIT = 200;

/** a row of the list */
export interface OrderRow {
  /** order_no, e.g. ORD-1042 */
  id: string;
  key: number;
  type: OrderType;
  status: OrderStatus;
  tables: string[];
  ref: string | null;
  customer: string | null;
  itemCount: number;
  total: number;
  createdAt: string;
}

const toRow = (o: OrderSummary): OrderRow => ({
  id: o.orderNo,
  key: o.id,
  type: o.orderType,
  status: o.stage,
  tables: o.tableNames,
  ref: o.pickupNo,
  customer: o.customerName,
  itemCount: o.itemCount,
  total: o.total,
  createdAt: o.openedAt,
});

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
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private orderService = inject(OrderService);

  statusStyle = STATUS_STYLE;
  typeStyle = TYPE_STYLE;

  // ---------- Tabs, search, paging (server side) ----------
  tabs: { key: Tab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'dine_in', label: 'Dine-in' },
    { key: 'takeaway', label: 'Takeaway' },
    { key: 'delivery', label: 'Delivery' },
    { key: 'completed', label: 'Completed' },
  ];
  tab = signal<Tab>('all');
  search = signal('');
  /** 1-based */
  page = signal(1);
  private searchQuery = toObservable(this.search).pipe(
    map((v) => v.trim().replace(/^#/, '')),
    debounceTime(300),
    distinctUntilChanged(),
  );
  private searchTerm = signal('');

  readonly list = rxResource({
    params: () => ({ tab: this.tab(), search: this.searchTerm(), page: this.page() }),
    stream: ({ params }) =>
      this.orderService.list({
        page: params.page - 1,
        size: PAGE_SIZE,
        type: params.tab === 'all' || params.tab === 'completed' ? undefined : params.tab,
        tab: params.tab === 'completed' ? 'completed' : undefined,
        search: params.search || undefined,
      }),
  });

  rows = computed(() => (this.list.hasValue() ? this.list.value().items.map(toRow) : []));
  totalCount = computed(() =>
    this.list.hasValue() ? this.list.value().pagination.totalElements : 0,
  );
  pageCount = computed(() =>
    this.list.hasValue() ? Math.max(this.list.value().pagination.totalPages, 1) : 1,
  );
  pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i + 1));
  loading = this.list.isLoading;

  setTab(t: Tab) {
    this.tab.set(t);
    this.page.set(1);
  }

  onSearch(value: string) {
    this.search.set(value);
  }

  goTo(p: number) {
    this.page.set(Math.min(Math.max(p, 1), this.pageCount()));
  }

  // ---------- Stats: every unpaid order ----------
  readonly openOrders = rxResource({
    stream: () => this.orderService.list({ page: 0, size: OPEN_LIMIT, tab: 'open' }),
  });

  stats = computed(() => {
    const open = this.openOrders.hasValue() ? this.openOrders.value().items : [];
    const count = (t: OrderType) => open.filter((o) => o.orderType === t).length;
    return [
      {
        label: 'Open Orders',
        value: this.openOrders.hasValue() ? this.openOrders.value().pagination.totalElements : 0,
        icon: 'hgi-invoice-03' as string | null,
        paths: [] as string[],
      },
      { label: 'Dine-in', value: count('dine_in'), icon: null, paths: TYPE_STYLE.dine_in.paths },
      { label: 'Takeaway', value: count('takeaway'), icon: null, paths: TYPE_STYLE.takeaway.paths },
      { label: 'Delivery', value: count('delivery'), icon: null, paths: TYPE_STYLE.delivery.paths },
    ];
  });

  // ---------- Row text ----------
  total(o: OrderRow) {
    return o.total;
  }
  itemCount(o: OrderRow) {
    return o.itemCount;
  }

  /** "Table T1", "Tables T3, T4", "#A-231 · Walk-in", "#D-118 · Anong Prasert" */
  where(o: OrderRow) {
    if (o.type === 'dine_in') {
      return `${o.tables.length > 1 ? 'Tables' : 'Table'} ${o.tables.join(', ')}`;
    }
    return `#${o.ref ?? o.id} · ${o.customer ?? 'Walk-in'}`;
  }

  // ---------- Detail ----------
  detailOpen = signal(false);
  viewing = signal<Order | null>(null);
  /** gets focus back when the panel closes */
  private opener: HTMLElement | null = null;

  view(o: OrderRow, opener?: HTMLElement) {
    this.opener = opener ?? null;
    this.open(o.key);
  }

  private open(key: number, then?: (o: Order) => void) {
    this.orderService.get(key).subscribe({
      next: (order) => {
        this.viewing.set(order);
        this.detailOpen.set(true);
        then?.(order);
      },
      error: (e) => this.toast.error("Couldn't open the order", errorMessage(e)),
    });
  }

  /** after a refund or void in the panel */
  saveOrder(next: Order) {
    this.viewing.set(next);
    this.list.reload();
    this.openOrders.reload();
  }

  onDetailClosed() {
    this.opener?.focus();
    this.opener = null;
  }

  constructor() {
    this.searchQuery.pipe(takeUntilDestroyed()).subscribe((q) => {
      this.searchTerm.set(q);
      this.page.set(1);
    });
    // /orders?view=12 opens that order (used by the POS active-order cards)
    const id = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('view'));
    if (id) this.open(id);
  }

  pay(o: Order) {
    this.detailOpen.set(false);
    this.router.navigate(['/pos'], { queryParams: { order: o.key } });
  }

  print(o: OrderRow) {
    // TODO: send to the receipt / kitchen printer instead of the browser dialog
    this.open(o.key, () => setTimeout(() => window.print(), 50));
  }
}
