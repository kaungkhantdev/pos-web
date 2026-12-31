import {
  Component,
  ElementRef,
  effect,
  untracked,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  concatMap,
  debounceTime,
  distinctUntilChanged,
  finalize,
  from,
  last,
  map,
  Observable,
  of,
} from 'rxjs';

import {
  ActiveOrder,
  CartLine,
  lineUnit,
  MenuItem,
  MenuModifier,
  SentLine,
} from '../../data/pos.model';
import { DiningTable, TableStatus } from '../../../tables/data/table.modal';
import { TableService } from '../../../tables/data/table.service';
import { ProductService } from '../../../products/data/product.service';
import { Product } from '../../../products/data/product.model';
import { CustomerService } from '../../../customers/data/customer.service';
import { OrderService } from '../../../orders/data/order.service';
import { ApiOrder, OrderRequest, PaymentRequest } from '../../../orders/data/order.model';
import { Modal } from '../../../../shared/components/modal/modal';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { OrderTypeLabelPipe } from '../../../../shared/pipes/order-type-label.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { StoreService } from '../../../../core/store/store.service';
import { errorMessage } from '../../../../core/api/error-messages';
import { OrderType } from '../../../../shared/enums/order-type';
import { PaymentMethod } from '../../../../shared/enums/payment-method';

const round2 = (n: number) => Math.round(n * 100) / 100;
/** every product of the store fits in one request */
const MENU_SIZE = 500;
const ACTIVE_SIZE = 50;

/** phones and portrait tablets: the order opens as a bottom sheet */
const SHEET_QUERY = '(max-width: 1023.98px)';

const TABLE_STATUS: Record<TableStatus, string> = {
  available: '',
  occupied: 'Occupied',
  reserved: 'Reserved',
  billing: 'Billing',
};

/** the POS calls QR "qr"; pos-api calls it promptpay */
const API_METHOD: Record<PaymentMethod, PaymentRequest['method']> = {
  cash: 'cash',
  card: 'card',
  qr: 'promptpay',
};

/** how far the kitchen is, for the order cards */
const PROGRESS: Record<string, number> = { open: 10, preparing: 50, ready: 85, served: 100 };

interface OrderCustomer {
  id: number;
  name: string;
  phone: string;
}

interface Delivery {
  phone: string;
  address: string;
}

/** a product from the Products API → a menu card */
export function toMenuItem(p: Product): MenuItem {
  return {
    id: p.id,
    name: p.name,
    note: p.description || p.categoryName,
    price: p.price,
    category: p.categoryName,
    image: p.imageUrl,
    // switched off, or a bought-in item with nothing left (flowchart 08)
    soldOut: !p.isAvailable || (p.trackStock && p.stockQty <= 0),
    modifiers: p.modifiers.map((m) => ({
      id: m.id,
      name: m.name,
      priceDelta: m.priceDelta,
      available: m.isAvailable,
    })),
  };
}

@Component({
  selector: 'app-pos',
  imports: [FormsModule, RouterLink, DatePipe, HeaderTools, Modal, BahtPipe, OrderTypeLabelPipe],
  templateUrl: './pos.html',
  styleUrl: './pos.css',
  // replaces the kit's "ORDER LINE CONTENT" wrapper (shell gives it full height)
  host: {
    // lg:h-full: <main> isn't a flex box, so fill it explicitly; the order list then scrolls
    // inside the panel and Charge stays on screen
    class:
      'flex-1 flex flex-col lg:flex-row lg:h-full min-h-0 min-w-0 overflow-y-auto lg:overflow-hidden',
    '(document:keydown.escape)': 'onEscape()',
    '(document:keydown.tab)': 'trapSheet($any($event))',
    '(document:keydown.shift.tab)': 'trapSheet($any($event))',
  },
})
export class Pos {
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private route = inject(ActivatedRoute);
  private store = inject(StoreService);
  private productService = inject(ProductService);
  private customerService = inject(CustomerService);
  private tableService = inject(TableService);
  private orderService = inject(OrderService);
  private baht = new BahtPipe();

  orderTypes: OrderType[] = ['dine_in', 'takeaway', 'delivery'];
  payMethods: { value: PaymentMethod; label: string; icon: string }[] = [
    { value: 'cash', label: 'Cash', icon: 'hgi-money-03' },
    { value: 'card', label: 'Card', icon: 'hgi-credit-card' },
    { value: 'qr', label: 'QR', icon: 'hgi-qr-code' },
  ];
  storeName = computed(() => (this.store.loaded() ? this.store.store().name : ''));
  storeAddress = computed(() => (this.store.loaded() ? this.store.store().address : ''));

  /** screen-reader announcement for adds / removes (aria-live region) */
  announcement = signal('');

  private announce(msg: string) {
    this.announcement.set('');
    setTimeout(() => this.announcement.set(msg), 30);
  }

  /** runs after Angular has re-rendered, e.g. to move focus to a new element */
  private afterRender(fn: () => void) {
    afterNextRender(fn, { injector: this.injector });
  }

  private el<T extends HTMLElement>(selector: string) {
    return this.host.nativeElement.querySelector<T>(selector);
  }

  /** a placeholder for items without a photo */
  img(url: string | null) {
    return (
      url ||
      'data:image/svg+xml,' +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#f4f4f5"/></svg>',
        )
    );
  }

  // ---------- Menu (GET /api/v1/product) ----------
  readonly menu$ = rxResource({
    stream: () =>
      this.productService
        .list({ page: 0, size: MENU_SIZE })
        .pipe(map((p) => p.items.map(toMenuItem))),
  });
  items = computed(() => (this.menu$.hasValue() ? this.menu$.value() : []));
  search = signal('');
  category = signal('All');
  categories = computed(() => ['All', ...new Set(this.items().map((m) => m.category))]);
  menu = computed(() => {
    const q = this.search().trim().toLowerCase();
    const c = this.category();
    // a search looks through the whole menu, whatever tab is selected
    if (q) return this.items().filter((m) => `${m.name} ${m.note}`.toLowerCase().includes(q));
    return this.items().filter((m) => c === 'All' || m.category === c);
  });
  /** qty already in the order, per menu item (badge on the card) */
  inOrder = computed(() => {
    const map = new Map<number, number>();
    for (const l of this.cart()) map.set(l.item.id, (map.get(l.item.id) ?? 0) + l.qty);
    return map;
  });
  pulseId = signal<number | null>(null);

  onSearch(value: string) {
    this.search.set(value);
    if (value.trim()) this.category.set('All');
  }

  clearSearch(input: HTMLInputElement) {
    this.search.set('');
    input.focus();
  }

  // ---------- Current order ----------
  /** orders.id once the order is saved; null = a new order only on this screen */
  orderKey = signal<number | null>(null);
  orderNo = signal<string | null>(null);
  orderLabel = computed(() => (this.orderNo() ? `#${this.orderNo()}` : 'New order'));
  customer = signal<OrderCustomer | null>(null);
  orderType = signal<OrderType>('dine_in');
  table = signal('');
  tableId = signal<number | null>(null);
  delivery = signal<Delivery | null>(null);
  /** takeaway A-232 / delivery D-117, given by pos-api when the order is saved */
  pickupNo = signal<string | null>(null);
  /** lines already sent to the kitchen */
  sent = signal<SentLine[]>([]);
  cart = signal<CartLine[]>([]);
  flashIndex = signal<number | null>(null);
  /** waiting for pos-api */
  busy = signal(false);

  discountMode = signal<'percent' | 'amount'>('amount');
  discountValue = signal(0);

  itemCount = computed(
    () =>
      this.cart().reduce((n, l) => n + l.qty, 0) +
      this.sent()
        .filter((l) => !l.void)
        .reduce((n, l) => n + l.qty, 0),
  );
  subtotal = computed(() =>
    round2(
      this.cart().reduce((s, l) => s + lineUnit(l) * l.qty, 0) +
        this.sent()
          .filter((l) => !l.void)
          .reduce((s, l) => s + l.lineTotal, 0),
    ),
  );
  discount = computed(() => {
    const v = Math.max(this.discountValue(), 0);
    const d = this.discountMode() === 'percent' ? (this.subtotal() * Math.min(v, 100)) / 100 : v;
    return round2(Math.min(d, this.subtotal()));
  });
  /** the store's rate, e.g. 7 = 7% */
  taxPercent = computed(() => (this.store.loaded() ? Number(this.store.taxRate()) : 0));
  pricesIncludeTax = computed(
    () => !this.store.loaded() || this.store.pricesIncludeTax() !== false,
  );
  /** same sums as pos-api (OrderCalculator): VAT is taken out of the price, or added */
  tax = computed(() => {
    const net = this.subtotal() - this.discount();
    const rate = this.taxPercent();
    return round2(this.pricesIncludeTax() ? (net * rate) / (100 + rate) : (net * rate) / 100);
  });
  total = computed(() =>
    round2(this.subtotal() - this.discount() + (this.pricesIncludeTax() ? 0 : this.tax())),
  );
  hasItems = computed(() => this.cart().length > 0 || this.sent().some((l) => !l.void));

  /** what still has to be filled in before the order can go out (shown above the buttons) */
  blocker = computed(() => {
    if (!this.hasItems()) return null;
    if (this.orderType() === 'delivery' && !this.delivery()?.address)
      return { message: 'Add a delivery address to continue.', blocksCharge: true };
    if (this.orderType() === 'dine_in' && !this.tableId())
      return { message: 'Pick a table before sending this order.', blocksCharge: true };
    return null;
  });
  /** dine-in only: takeaway and delivery are sent once paid (flowchart 02) */
  canSend = computed(
    () =>
      this.orderType() === 'dine_in' && this.cart().length > 0 && !this.blocker() && !this.busy(),
  );
  canCharge = computed(() => this.hasItems() && !this.blocker()?.blocksCharge && !this.busy());

  itemsLabel(n: number) {
    return `${n} ${n === 1 ? 'item' : 'items'}`;
  }

  placeLabel(type: OrderType, table: string) {
    if (type === 'takeaway') return 'Takeaway';
    if (type === 'delivery') return 'Delivery';
    return table ? `Table ${table}` : 'No table';
  }

  lineExtras(line: CartLine) {
    return [
      ...line.modifiers.map((m) => m.name),
      ...(line.instructions ? [line.instructions] : []),
    ].join(', ');
  }

  lineTotal(line: CartLine) {
    return lineUnit(line) * line.qty;
  }

  add(item: MenuItem) {
    if (item.soldOut) return;
    let index = -1;
    this.cart.update((lines) => {
      // the same item with no modifiers stacks; a customised line stays separate
      const i = lines.findIndex(
        (l) => l.item.id === item.id && !l.modifiers.length && !l.instructions,
      );
      index = i === -1 ? lines.length : i;
      if (i === -1) return [...lines, { item, qty: 1, modifiers: [], instructions: '' }];
      return lines.map((l, idx) => (idx === i ? { ...l, qty: l.qty + 1 } : l));
    });
    this.flash(index);
    this.pulseId.set(null);
    setTimeout(() => this.pulseId.set(item.id));
    setTimeout(() => this.pulseId.set(null), 550);
    this.announce(`${item.name} added. ${this.cart()[index].qty} in order.`);
  }

  /** highlight a line and keep it in view inside the order list */
  private flash(index: number) {
    this.flashIndex.set(index);
    setTimeout(() => this.flashIndex() === index && this.flashIndex.set(null), 1000);
    this.afterRender(() => {
      const box = this.el('.order-items');
      const line = this.host.nativeElement.querySelectorAll('.order-line')[index];
      if (!box || !line) return;
      const b = box.getBoundingClientRect();
      const r = line.getBoundingClientRect();
      if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 8;
      else if (r.top < b.top) box.scrollTop -= b.top - r.top + 8;
    });
  }

  changeQty(index: number, delta: number) {
    const line = this.cart()[index];
    if (!line) return;
    if (line.qty + delta <= 0) {
      this.removeLine(index);
      return;
    }
    this.cart.update((lines) =>
      lines.map((l, i) => (i === index ? { ...l, qty: l.qty + delta } : l)),
    );
    this.announce(`${line.item.name}, quantity ${line.qty + delta}`);
  }

  removeLine(index: number) {
    const removed = this.cart()[index];
    this.cart.update((lines) => lines.filter((_, i) => i !== index));
    this.announce(`${removed.item.name} removed from the order.`);
    // focus the next line's − button, or the panel heading if the order is now empty
    this.afterRender(() => {
      const lines = this.host.nativeElement.querySelectorAll('.order-line');
      const next = lines[Math.min(index, lines.length - 1)];
      (
        next?.querySelector<HTMLElement>('[data-step="-1"]') ?? this.el('#currentOrderTitle')
      )?.focus();
    });
    this.toast.show({
      type: 'info',
      title: `${removed.item.name} removed`,
      message: 'It is no longer in this order.',
      timeout: 6000,
      action: {
        label: 'Undo',
        run: () => {
          const at = Math.min(index, this.cart().length);
          this.cart.update((lines) => [...lines.slice(0, at), removed, ...lines.slice(at)]);
          this.flash(at);
        },
      },
    });
  }

  /** no "are you sure?" box: clearing the unsent lines can be undone from the toast */
  clearOrder() {
    if (!this.cart().length) return;
    const lines = this.cart();
    const mode = this.discountMode();
    const value = this.discountValue();
    this.cart.set([]);
    if (!this.sent().length) this.discountValue.set(0);
    this.el('#currentOrderTitle')?.focus();
    this.toast.show({
      type: 'info',
      title: 'Order cleared',
      message: `${this.itemsLabel(lines.reduce((n, l) => n + l.qty, 0))} removed.`,
      timeout: 8000,
      action: {
        label: 'Undo',
        run: () => {
          this.cart.set(lines);
          this.discountMode.set(mode);
          this.discountValue.set(value);
        },
      },
    });
  }

  setOrderType(t: OrderType) {
    // a saved order keeps its type (it already has a number, table or pickup number)
    if (this.orderKey()) return;
    this.orderType.set(t);
  }

  // ---------- Saving to pos-api ----------

  /** the order as pos-api wants it; prices come from the products, not from here */
  private request(): OrderRequest {
    const type = this.orderType();
    const d = this.delivery();
    const c = this.customer();
    return {
      orderType: type,
      tableIds: type === 'dine_in' && this.tableId() ? [this.tableId()!] : [],
      guests: null,
      customerId: c?.id ?? null,
      delivery:
        type === 'delivery' && d
          ? {
              recipientName: c?.name ?? null,
              phone: d.phone || c?.phone || null,
              address: d.address,
              note: null,
            }
          : null,
      items: this.cart().map((l) => ({
        productId: l.item.id,
        qty: l.qty,
        note: l.instructions || null,
        modifierIds: l.modifiers.map((m) => m.id),
      })),
      discountType: this.discountValue() > 0 ? this.discountMode() : null,
      discountValue: this.discountValue() > 0 ? this.discountValue() : null,
      note: null,
    };
  }

  /** creates the order the first time, then updates it; the screen then shows what pos-api saved */
  private save(send: boolean): Observable<ApiOrder> {
    const key = this.orderKey();
    const call = key
      ? this.orderService.update(key, this.request(), send)
      : this.orderService.create(this.request(), send);
    return call.pipe(map((o) => (this.restoreFrom(o), o)));
  }

  /** runs a save-and-more step with busy state and an error toast */
  private run<T>(call: Observable<T>, failTitle: string, done: (result: T) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    call.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: done,
      error: (e) => {
        this.toast.error(failTitle, errorMessage(e));
        this.tables$.reload();
      },
    });
  }

  sendToKitchen() {
    if (!this.canSend()) return;
    const count = this.cart().reduce((n, l) => n + l.qty, 0);
    this.run(this.save(true), 'Order not sent', (o) => {
      this.toast.success(
        `Sent: #${o.orderNo}`,
        `${this.itemsLabel(count)} for ${this.placeLabel(this.orderType(), this.table())}.`,
      );
      this.active$.reload();
      this.tables$.reload();
    });
  }

  /** shows a saved order: sent lines read-only, pending lines back in the cart */
  private restoreFrom(o: ApiOrder) {
    const menu = new Map(this.items().map((m) => [m.id, m]));
    this.orderKey.set(o.id);
    this.orderNo.set(o.orderNo);
    this.pickupNo.set(o.pickupNo);
    this.orderType.set(o.orderType);
    this.table.set(o.tables.map((t) => t.name).join(', '));
    this.tableId.set(o.tables[0]?.id ?? null);
    this.customer.set(
      o.customer ? { id: o.customer.id, name: o.customer.name, phone: o.customer.phone } : null,
    );
    this.delivery.set(
      o.delivery ? { phone: o.delivery.phone ?? '', address: o.delivery.address } : null,
    );
    this.discountMode.set(o.discountType ?? 'amount');
    this.discountValue.set(o.discountType ? o.discountValue : 0);
    this.sent.set(
      o.items
        .filter((i) => i.status !== 'pending')
        .map((i) => ({
          id: i.id,
          name: i.name,
          qty: i.qty,
          lineTotal: i.lineTotal,
          extras: [...i.modifiers.map((m) => m.name), ...(i.note ? [i.note] : [])].join(', '),
          void: i.status === 'void_',
        })),
    );
    this.cart.set(
      o.items
        .filter((i) => i.status === 'pending')
        .map((i) => {
          const item: MenuItem = menu.get(i.productId) ?? {
            id: i.productId,
            name: i.name,
            note: '',
            price: i.unitPrice,
            category: '',
            image: null,
            modifiers: [],
          };
          return {
            item,
            qty: i.qty,
            modifiers: i.modifiers.map((m) => ({
              id: m.modifierId,
              name: m.name,
              priceDelta: m.priceDelta,
              available: true,
            })),
            instructions: i.note ?? '',
          };
        }),
    );
  }

  /** a fresh, empty order */
  private startNewOrder() {
    this.orderKey.set(null);
    this.orderNo.set(null);
    this.pickupNo.set(null);
    this.customer.set(null);
    this.orderType.set('dine_in');
    this.table.set('');
    this.tableId.set(null);
    this.delivery.set(null);
    this.sent.set([]);
    this.cart.set([]);
    this.discountMode.set('amount');
    this.discountValue.set(0);
  }

  // ---------- Open orders and orders on hold (GET /api/v1/order?tab=open) ----------
  readonly active$ = rxResource({
    stream: () =>
      this.orderService.list({ page: 0, size: ACTIVE_SIZE, tab: 'open' }).pipe(
        map((p) =>
          p.items.map((o): ActiveOrder => ({
            key: o.id,
            id: o.orderNo,
            type: o.orderType,
            place:
              o.orderType === 'dine_in'
                ? `Table ${o.tableNames.join(', ')}`
                : `#${o.pickupNo ?? o.orderNo}`,
            customer: o.customerName ?? 'Walk-in customer',
            progress: PROGRESS[o.stage] ?? 10,
            items: o.itemCount,
            held: o.stage === 'held',
          })),
        ),
      ),
  });
  /** the order on screen isn't repeated as a card */
  held = computed(() =>
    (this.active$.value() ?? []).filter((o) => o.held && o.key !== this.orderKey()),
  );
  activeOrders = computed(() =>
    (this.active$.value() ?? []).filter((o) => !o.held && o.key !== this.orderKey()),
  );

  hold() {
    if (!this.cart().length) return;
    this.run(
      this.save(false).pipe(concatMap((o) => this.orderService.hold(o.id))),
      'Order not put on hold',
      (o) => {
        this.startNewOrder();
        this.closeSheet();
        this.active$.reload();
        this.el('#currentOrderTitle')?.focus();
        this.toast.info(
          `Order #${o.orderNo} on hold`,
          'Resume it from the order cards when the guest is ready.',
        );
      },
    );
  }

  /** the order on screen goes on hold (if it has unsent lines), the picked one comes back */
  resume(h: ActiveOrder) {
    const parkCurrent = this.cart().length > 0;
    const park: Observable<ApiOrder | null> = parkCurrent
      ? this.save(false).pipe(concatMap((o) => this.orderService.hold(o.id)))
      : of(null);
    this.run(
      park.pipe(
        concatMap((parked) => this.orderService.resume(h.key).pipe(map((o) => ({ parked, o })))),
      ),
      'Order not resumed',
      ({ parked, o }) => {
        this.restoreFrom(o);
        this.active$.reload();
        this.openSheet();
        this.toast.success(
          `Resumed #${o.orderNo}`,
          parked ? `#${parked.orderNo} was put on hold.` : 'Back to the current order.',
        );
      },
    );
  }

  /** an open order from a card or another screen */
  openOrder(key: number, then?: () => void) {
    this.run(this.orderService.getRaw(key), "Couldn't open the order", (o) => {
      if (o.status === 'held') {
        this.resume({ key: o.id } as ActiveOrder);
        return;
      }
      this.restoreFrom(o);
      then?.();
    });
  }

  // ---------- Customer (search GET /api/v1/customer) ----------
  customerOpen = signal(false);
  customerSearch = signal('');
  private customerTerm = signal('');
  readonly customers$ = rxResource({
    params: () => (this.customerOpen() ? this.customerTerm() : undefined),
    stream: ({ params }) =>
      params === undefined
        ? of([] as OrderCustomer[])
        : this.customerService
            .list({ page: 0, size: 20, search: params || undefined })
            .pipe(map((p) => p.items.map((c) => ({ id: c.id, name: c.fullName, phone: c.phone })))),
  });
  customerMatches = computed(() => this.customers$.value() ?? []);

  openCustomer() {
    this.customerSearch.set('');
    this.customerTerm.set('');
    this.customerOpen.set(true);
  }

  pickCustomer(c: OrderCustomer | null) {
    this.customer.set(c);
    this.customerOpen.set(false);
  }

  initials(name: string) {
    return name
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  // ---------- Delivery details ----------
  deliveryOpen = signal(false);
  draftPhone = signal('');
  draftAddress = signal('');
  addressError = signal(false);

  openDelivery() {
    const d = this.delivery();
    this.draftPhone.set(d?.phone ?? this.customer()?.phone ?? '');
    this.draftAddress.set(d?.address ?? '');
    this.addressError.set(false);
    this.deliveryOpen.set(true);
  }

  saveDelivery(addressInput: HTMLTextAreaElement) {
    const address = this.draftAddress().trim();
    if (!address) {
      this.addressError.set(true);
      addressInput.focus();
      return;
    }
    this.delivery.set({ phone: this.draftPhone().trim(), address });
    this.deliveryOpen.set(false);
  }

  // ---------- Discount modal ----------
  discountOpen = signal(false);
  draftDiscountMode = signal<'percent' | 'amount'>('amount');
  draftDiscountValue = signal<number | null>(null);

  openDiscount() {
    this.draftDiscountMode.set(this.discountMode());
    this.draftDiscountValue.set(this.discountValue() || null);
    this.discountOpen.set(true);
  }

  applyDiscount() {
    let v = Math.max(this.draftDiscountValue() ?? 0, 0);
    if (this.draftDiscountMode() === 'percent') v = Math.min(v, 100);
    this.discountMode.set(this.draftDiscountMode());
    this.discountValue.set(v);
    this.discountOpen.set(false);
    this.toast.success(
      v ? 'Discount applied' : 'Discount removed',
      `New total: ${this.baht.transform(this.total())}`,
    );
  }

  // ---------- Table modal (GET /api/v1/dining-table) ----------
  tableOpen = signal(false);
  readonly tables$ = rxResource({ stream: () => this.tableService.floor() });
  tables = computed(() => (this.tables$.hasValue() ? this.tables$.value() : []));
  tableStatus = TABLE_STATUS;

  openTables() {
    // a seated party moves on the Tables screen (Transfer)
    if (this.orderKey() && this.orderType() === 'dine_in') return;
    this.tables$.reload();
    this.tableOpen.set(true);
  }

  pickTable(t: DiningTable) {
    // a reserved table can be picked: the guests arrived (flowchart 07)
    if (t.status !== 'available' && t.status !== 'reserved') return;
    this.table.set(t.name);
    this.tableId.set(t.id);
    this.tableOpen.set(false);
  }

  // ---------- Modifier modal ----------
  modifierOpen = signal(false);
  editing = signal<number | null>(null);
  draftMods = signal<number[]>([]);
  draftNote = signal('');
  editingName = computed(() => {
    const i = this.editing();
    return i === null ? '' : (this.cart()[i]?.item.name ?? '');
  });
  /** the modifiers this product offers (set on Edit Product) */
  modifierOptions = computed<MenuModifier[]>(() => {
    const i = this.editing();
    return i === null ? [] : (this.cart()[i]?.item.modifiers ?? []);
  });

  openModifiers(index: number) {
    const line = this.cart()[index];
    this.editing.set(index);
    this.draftMods.set(line.modifiers.map((m) => m.id));
    this.draftNote.set(line.instructions);
    this.modifierOpen.set(true);
  }

  toggleMod(mod: MenuModifier) {
    if (!mod.available && !this.draftMods().includes(mod.id)) return;
    this.draftMods.update((list) =>
      list.includes(mod.id) ? list.filter((m) => m !== mod.id) : [...list, mod.id],
    );
  }

  saveModifiers() {
    const index = this.editing();
    if (index === null) return;
    const chosen = this.modifierOptions().filter((m) => this.draftMods().includes(m.id));
    this.cart.update((lines) =>
      lines.map((l, i) =>
        i === index ? { ...l, modifiers: chosen, instructions: this.draftNote().trim() } : l,
      ),
    );
    this.modifierOpen.set(false);
    this.flash(index);
    this.announce(`${this.cart()[index].item.name} updated.`);
  }

  // ---------- Split bill modal ----------
  splitOpen = signal(false);
  splitMode = signal<'even' | 'item'>('even'); // TODO: "by item" screen
  guests = signal<number | null>(2);
  /** rounded up, so the shares always cover the bill */
  perGuest = computed(
    () => Math.ceil((this.total() * 100) / Math.max(this.guests() ?? 1, 1)) / 100,
  );

  /** split bills are worked out here; each guest then pays through Split payment (flowchart 05) */
  printSplit() {
    this.splitOpen.set(false);
    this.toast.info('Printing bills', 'Split bills have been sent to the printer.');
  }

  // ---------- Payment modal ----------
  paymentOpen = signal(false);
  /** what pos-api says is still to pay; set when the payment opens */
  dueAmount = signal(0);
  splitPay = signal(false);
  payMethod = signal<PaymentMethod>('cash');
  /** empty = the exact amount */
  cashReceived = signal<number | null>(null);
  splitCash = signal(0);
  splitCard = signal(0);
  splitQr = signal(0);
  splitRows = [
    { label: 'Cash', icon: 'hgi-money-03', amount: this.splitCash },
    { label: 'Card', icon: 'hgi-credit-card', amount: this.splitCard },
    { label: 'QR', icon: 'hgi-qr-code', amount: this.splitQr },
  ];

  /** Exact + the next round notes above the amount due (฿700, ฿1,000…) */
  quickCash = computed(() => {
    const due = this.dueAmount();
    const amounts = [100, 500, 1000]
      .map((step) => Math.ceil(due / step) * step)
      .filter((v, i, all) => v > due && all.indexOf(v) === i);
    return [
      { label: 'Exact', value: due },
      ...amounts.map((v) => ({ label: this.baht.transform(v), value: v })),
    ];
  });
  shortBy = computed(() => {
    const cash = this.cashReceived();
    return cash !== null && cash < this.dueAmount() ? round2(this.dueAmount() - cash) : 0;
  });
  change = computed(() =>
    round2(Math.max((this.cashReceived() ?? this.dueAmount()) - this.dueAmount(), 0)),
  );
  remaining = computed(() =>
    round2(this.dueAmount() - this.splitCash() - this.splitCard() - this.splitQr()),
  );
  payNote = computed(() =>
    this.payMethod() === 'card'
      ? `Charge ${this.baht.transform(this.dueAmount(), 2)} on the card terminal, then complete.`
      : `Show the QR code for ${this.baht.transform(this.dueAmount(), 2)}. Complete once the payment arrives.`,
  );
  canComplete = computed(() => {
    if (this.dueAmount() <= 0 || this.busy()) return false;
    if (this.splitPay())
      return (
        this.remaining() === 0 &&
        this.splitCash() >= 0 &&
        this.splitCard() >= 0 &&
        this.splitQr() >= 0
      );
    return this.payMethod() !== 'cash' || this.shortBy() === 0;
  });

  /** saves the order first, so the amount due is pos-api's */
  openPayment() {
    if (!this.canCharge()) return;
    this.run(this.save(false), 'Order not saved', (o) => this.showPayment(o.due));
  }

  private showPayment(due: number) {
    this.dueAmount.set(due);
    this.splitPay.set(false);
    this.payMethod.set('cash');
    this.cashReceived.set(null);
    this.splitCash.set(due);
    this.splitCard.set(0);
    this.splitQr.set(0);
    this.paymentOpen.set(true);
  }

  setCash(value: number) {
    this.cashReceived.set(value);
    this.afterRender(() => this.el<HTMLButtonElement>('#completePayment')?.focus());
  }

  // ---------- Receipt ----------
  receiptOpen = signal(false);
  paidAt = signal<Date | null>(null);
  paidBy = signal('');
  receiptNo = signal('');

  /** one payment call per method; the last answer has the receipt */
  completePayment() {
    const key = this.orderKey();
    if (!this.canComplete() || !key) return;
    const due = this.dueAmount();
    const payments: PaymentRequest[] = this.splitPay()
      ? [
          { method: 'cash' as const, amount: this.splitCash() },
          { method: 'card' as const, amount: this.splitCard() },
          { method: 'promptpay' as const, amount: this.splitQr() },
        ]
          .filter((p) => p.amount > 0)
          .map((p) => ({
            ...p,
            cashReceived: p.method === 'cash' ? p.amount : null,
            transactionRef: null,
          }))
      : [
          {
            method: API_METHOD[this.payMethod()],
            amount: due,
            cashReceived: this.payMethod() === 'cash' ? (this.cashReceived() ?? due) : null,
            transactionRef: null,
          },
        ];

    if (this.splitPay()) this.paidBy.set('Split payment');
    else if (this.payMethod() === 'cash') {
      const received = this.cashReceived() ?? due;
      this.paidBy.set(
        `Cash ${this.baht.transform(received, 2)} · Change ${this.baht.transform(this.change(), 2)}`,
      );
    } else this.paidBy.set(this.payMethod() === 'card' ? 'Card' : 'QR payment');

    this.run(
      from(payments).pipe(
        concatMap((p) => this.orderService.pay(key, p)),
        last(),
      ),
      'Payment not completed',
      (o) => {
        this.restoreFrom(o);
        this.receiptNo.set(o.receipt?.receiptNo ?? '');
        this.paidAt.set(o.closedAt ? new Date(o.closedAt) : new Date());
        this.paymentOpen.set(false);
        this.closeSheet();
        this.receiptOpen.set(true);
        this.active$.reload();
        this.tables$.reload();
        this.menu$.reload(); // stock went down
      },
    );
  }

  /** what the receipt lists: everything that was paid for */
  receiptLines = computed(() => this.sent().filter((l) => !l.void));

  print() {
    window.print();
  }

  /** after the receipt closes, start a fresh order */
  newOrder() {
    this.receiptOpen.set(false);
    this.startNewOrder();
    this.afterRender(() => this.el('#currentOrderTitle')?.focus());
  }

  // ---------- Phone / portrait tablet: order as a bottom sheet ----------
  sheetOpen = signal(false);
  private anyModalOpen = computed(
    () =>
      this.discountOpen() ||
      this.paymentOpen() ||
      this.receiptOpen() ||
      this.modifierOpen() ||
      this.tableOpen() ||
      this.splitOpen() ||
      this.customerOpen() ||
      this.deliveryOpen(),
  );

  openSheet() {
    if (!window.matchMedia?.(SHEET_QUERY).matches) return;
    this.sheetOpen.set(true);
    this.afterRender(() => this.el('#sheetClose')?.focus());
  }

  closeSheet() {
    if (!this.sheetOpen()) return;
    this.sheetOpen.set(false);
    this.afterRender(() => this.el('#orderBarBtn')?.focus());
  }

  onEscape() {
    if (this.sheetOpen() && !this.anyModalOpen()) this.closeSheet();
  }

  /** keep Tab inside the open sheet (modals trap their own focus) */
  trapSheet(e: KeyboardEvent) {
    if (!this.sheetOpen() || this.anyModalOpen()) return;
    const sheet = this.el('#currentOrder');
    if (!sheet) return;
    const items = Array.from(
      sheet.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]'),
    ).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (!sheet.contains(document.activeElement)) {
      first.focus();
      e.preventDefault();
    } else if (e.shiftKey && document.activeElement === first) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  }

  constructor() {
    toObservable(this.customerSearch)
      .pipe(
        debounceTime(250),
        map((v) => v.trim()),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((q) => this.customerTerm.set(q));

    // ?order=12: "Take payment" from the Orders screen opens that order with the payment
    const params = this.route.snapshot.queryParamMap;
    const orderKey = Number(params.get('order'));
    if (orderKey) {
      this.openOrder(orderKey, () => this.openPayment());
      return;
    }
    // ?table=T5 from the Tables screen: that table, and its order if someone is seated
    const tableName = params.get('table');
    if (tableName) {
      // once, when the floor plan has loaded
      const pick = effect(() => {
        if (!this.tables$.hasValue()) return;
        const t = this.tables().find((x) => x.name === tableName);
        untracked(() => {
          pick.destroy();
          if (!t) return;
          if (t.orderId) this.openOrder(t.orderId);
          else this.pickTable(t);
        });
      });
    }
  }
}
