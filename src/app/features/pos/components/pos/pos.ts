import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  ACTIVE_ORDERS,
  CartLine,
  MENU,
  MODIFIERS,
  MenuItem,
  START_CART,
  photo,
} from '../../data/pos.mock';
import { CUSTOMERS } from '../../../customers/data/customers.mock';
import { mockTables } from '../../../tables/data/tables.mock';
import { DiningTable, TableStatus } from '../../../tables/data/table.modal';
import { Modal } from '../../../../shared/components/modal/modal';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { OrderTypeLabelPipe } from '../../../../shared/pipes/order-type-label.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { OrderType } from '../../../../shared/enums/order-type';
import { PaymentMethod } from '../../../../shared/enums/payment-method';

const TAX_PERCENT = 7;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** phones and portrait tablets: the order opens as a bottom sheet */
const SHEET_QUERY = '(max-width: 1023.98px)';

const TABLE_STATUS: Record<TableStatus, string> = {
  available: '',
  occupied: 'Occupied',
  reserved: 'Reserved',
  billing: 'Billing',
};

interface OrderCustomer {
  name: string;
  phone: string;
}

interface Delivery {
  phone: string;
  address: string;
}

/** an order set aside with Hold; everything needed to resume it */
interface HeldOrder {
  no: number;
  customer: OrderCustomer | null;
  type: OrderType;
  table: string;
  delivery: Delivery | null;
  cart: CartLine[];
  discountMode: 'percent' | 'amount';
  discountValue: number;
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
    class: 'flex-1 flex flex-col lg:flex-row lg:h-full min-h-0 min-w-0 overflow-y-auto lg:overflow-hidden',
    '(document:keydown.escape)': 'onEscape()',
    '(document:keydown.tab)': 'trapSheet($any($event))',
    '(document:keydown.shift.tab)': 'trapSheet($any($event))',
  },
})
export class Pos {
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private baht = new BahtPipe();

  photo = photo;
  activeOrders = ACTIVE_ORDERS;
  modifierOptions = MODIFIERS;
  taxPercent = TAX_PERCENT;
  orderTypes: OrderType[] = ['dine_in', 'takeaway', 'delivery'];
  payMethods: { value: PaymentMethod; label: string; icon: string }[] = [
    { value: 'cash', label: 'Cash', icon: 'hgi-money-03' },
    { value: 'card', label: 'Card', icon: 'hgi-credit-card' },
    { value: 'qr', label: 'QR', icon: 'hgi-qr-code' },
  ];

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

  // ---------- Menu ----------
  search = signal('');
  category = signal('All');
  categories = ['All', ...new Set(MENU.map((m) => m.category))];
  menu = computed(() => {
    const q = this.search().trim().toLowerCase();
    const c = this.category();
    // a search looks through the whole menu, whatever tab is selected
    if (q) return MENU.filter((m) => `${m.name} ${m.note}`.toLowerCase().includes(q));
    return MENU.filter((m) => c === 'All' || m.category === c);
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
  orderNo = signal(1043);
  private nextNo = 1044;
  orderId = computed(() => `ORD-${this.orderNo()}`);
  customer = signal<OrderCustomer | null>({ name: 'Hilal Achmad', phone: '' });
  orderType = signal<OrderType>('dine_in');
  table = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('table') ?? '');
  delivery = signal<Delivery | null>(null);
  pickupNo = signal(232);
  cart = signal<CartLine[]>(START_CART);
  flashIndex = signal<number | null>(null);

  discountMode = signal<'percent' | 'amount'>('amount');
  discountValue = signal(85);

  itemCount = computed(() => this.cart().reduce((n, l) => n + l.qty, 0));
  subtotal = computed(() => this.cart().reduce((s, l) => s + l.item.price * l.qty, 0));
  discount = computed(() => {
    const v = Math.max(this.discountValue(), 0);
    const d = this.discountMode() === 'percent' ? (this.subtotal() * Math.min(v, 100)) / 100 : v;
    return round2(Math.min(d, this.subtotal()));
  });
  tax = computed(() => round2(((this.subtotal() - this.discount()) * TAX_PERCENT) / 100));
  total = computed(() => round2(this.subtotal() - this.discount() + this.tax()));

  /** what still has to be filled in before the order can go out (shown above the buttons) */
  blocker = computed(() => {
    if (!this.cart().length) return null;
    if (this.orderType() === 'delivery' && !this.delivery()?.address)
      return { message: 'Add a delivery address to continue.', blocksCharge: true };
    if (this.orderType() === 'dine_in' && !this.table())
      return { message: 'Pick a table before sending this order.', blocksCharge: false };
    return null;
  });
  canSend = computed(() => this.cart().length > 0 && !this.blocker());
  canCharge = computed(() => this.cart().length > 0 && !this.blocker()?.blocksCharge);

  itemsLabel(n: number) {
    return `${n} ${n === 1 ? 'item' : 'items'}`;
  }

  placeLabel(type: OrderType, table: string) {
    if (type === 'takeaway') return 'Takeaway';
    if (type === 'delivery') return 'Delivery';
    return table ? `Table ${table}` : 'No table';
  }

  lineExtras(line: CartLine) {
    return [...line.modifiers, ...(line.instructions ? [line.instructions] : [])].join(', ');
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
      (next?.querySelector<HTMLElement>('[data-step="-1"]') ?? this.el('#currentOrderTitle'))?.focus();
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

  /** no "are you sure?" box: clearing can be undone from the toast */
  clearOrder() {
    if (!this.cart().length) return;
    const lines = this.cart();
    const mode = this.discountMode();
    const value = this.discountValue();
    this.cart.set([]);
    this.discountValue.set(0);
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

  sendToKitchen() {
    if (!this.canSend()) return;
    // TODO: POST /api/orders/{id}/send-to-kitchen
    this.toast.success(
      `Sent: #${this.orderId()}`,
      `${this.itemsLabel(this.itemCount())} for ${this.placeLabel(this.orderType(), this.table())}.`,
    );
  }

  setOrderType(t: OrderType) {
    this.orderType.set(t);
  }

  // ---------- Hold / resume ----------
  held = signal<HeldOrder[]>([]);

  private snapshot(): HeldOrder {
    return {
      no: this.orderNo(),
      customer: this.customer(),
      type: this.orderType(),
      table: this.table(),
      delivery: this.delivery(),
      cart: this.cart(),
      discountMode: this.discountMode(),
      discountValue: this.discountValue(),
    };
  }

  private restore(h: HeldOrder) {
    this.orderNo.set(h.no);
    this.customer.set(h.customer);
    this.orderType.set(h.type);
    this.table.set(h.table);
    this.delivery.set(h.delivery);
    this.cart.set(h.cart);
    this.discountMode.set(h.discountMode);
    this.discountValue.set(h.discountValue);
  }

  /** a fresh, empty order with the next number */
  private startNewOrder() {
    this.restore({
      no: this.nextNo++,
      customer: null,
      type: 'dine_in',
      table: '',
      delivery: null,
      cart: [],
      discountMode: 'amount',
      discountValue: 0,
    });
  }

  hold() {
    if (!this.cart().length) return;
    const h = this.snapshot();
    this.held.update((list) => [h, ...list]);
    this.startNewOrder();
    this.closeSheet();
    this.el('#currentOrderTitle')?.focus();
    this.toast.info(`Order #ORD-${h.no} on hold`, 'Resume it from the order cards when the guest is ready.');
  }

  resume(h: HeldOrder) {
    const parked = this.cart().length ? this.snapshot() : null;
    this.held.update((list) => [...(parked ? [parked] : []), ...list.filter((x) => x !== h)]);
    this.restore(h);
    this.openSheet();
    this.toast.success(
      `Resumed #ORD-${h.no}`,
      parked ? `#ORD-${parked.no} was put on hold.` : 'Back to the current order.',
    );
  }

  heldItems(h: HeldOrder) {
    return h.cart.reduce((n, l) => n + l.qty, 0);
  }

  // ---------- Customer ----------
  customerOpen = signal(false);
  customerSearch = signal('');
  customerOptions: OrderCustomer[] = [
    { name: 'Hilal Achmad', phone: '' },
    ...CUSTOMERS.map((c) => ({ name: c.name, phone: c.phone })),
  ];
  customerMatches = computed(() => {
    const q = this.customerSearch().trim().toLowerCase();
    return this.customerOptions.filter(
      (c) => !q || `${c.name} ${c.phone}`.toLowerCase().includes(q),
    );
  });

  openCustomer() {
    this.customerSearch.set('');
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

  // ---------- Table modal ----------
  tableOpen = signal(false);
  tables = signal<DiningTable[]>(mockTables(Date.now()));
  tableStatus = TABLE_STATUS;

  pickTable(t: DiningTable) {
    if (t.status !== 'available') return;
    this.table.set(t.name);
    this.tableOpen.set(false);
  }

  // ---------- Modifier modal ----------
  modifierOpen = signal(false);
  editing = signal<number | null>(null);
  draftMods = signal<string[]>([]);
  draftNote = signal('');
  editingName = computed(() => {
    const i = this.editing();
    return i === null ? '' : (this.cart()[i]?.item.name ?? '');
  });

  openModifiers(index: number) {
    const line = this.cart()[index];
    this.editing.set(index);
    this.draftMods.set([...line.modifiers]);
    this.draftNote.set(line.instructions);
    this.modifierOpen.set(true);
  }

  toggleMod(mod: string) {
    this.draftMods.update((list) =>
      list.includes(mod) ? list.filter((m) => m !== mod) : [...list, mod],
    );
  }

  saveModifiers() {
    const index = this.editing();
    if (index === null) return;
    this.cart.update((lines) =>
      lines.map((l, i) =>
        i === index
          ? { ...l, modifiers: this.draftMods(), instructions: this.draftNote().trim() }
          : l,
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
  perGuest = computed(() => Math.ceil((this.total() * 100) / Math.max(this.guests() ?? 1, 1)) / 100);

  printSplit() {
    this.splitOpen.set(false);
    // TODO: POST /api/orders/{id}/split
    this.toast.info('Printing bills', 'Split bills have been sent to the printer.');
  }

  // ---------- Payment modal ----------
  paymentOpen = signal(false);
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

  /** Exact + the next round notes above the total (฿700, ฿1,000…) */
  quickCash = computed(() => {
    const total = this.total();
    const amounts = [100, 500, 1000]
      .map((step) => Math.ceil(total / step) * step)
      .filter((v, i, all) => v > total && all.indexOf(v) === i);
    return [{ label: 'Exact', value: total }, ...amounts.map((v) => ({ label: this.baht.transform(v), value: v }))];
  });
  shortBy = computed(() => {
    const cash = this.cashReceived();
    return cash !== null && cash < this.total() ? round2(this.total() - cash) : 0;
  });
  change = computed(() => round2(Math.max((this.cashReceived() ?? this.total()) - this.total(), 0)));
  remaining = computed(() =>
    round2(this.total() - this.splitCash() - this.splitCard() - this.splitQr()),
  );
  payNote = computed(() =>
    this.payMethod() === 'card'
      ? `Charge ${this.baht.transform(this.total(), 2)} on the card terminal, then complete.`
      : `Show the QR code for ${this.baht.transform(this.total(), 2)}. Complete once the payment arrives.`,
  );
  canComplete = computed(() => {
    if (this.total() <= 0) return false;
    if (this.splitPay()) return this.remaining() === 0;
    return this.payMethod() !== 'cash' || this.shortBy() === 0;
  });

  openPayment() {
    if (!this.canCharge()) return;
    this.splitPay.set(false);
    this.payMethod.set('cash');
    this.cashReceived.set(null);
    this.splitCash.set(this.total());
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

  completePayment() {
    if (!this.canComplete()) return;
    // TODO: POST /api/orders/{id}/payments
    if (this.splitPay()) this.paidBy.set('Split payment');
    else if (this.payMethod() === 'cash') {
      const received = this.cashReceived() ?? this.total();
      this.paidBy.set(
        `Cash ${this.baht.transform(received, 2)} · Change ${this.baht.transform(this.change(), 2)}`,
      );
    } else this.paidBy.set(this.payMethod() === 'card' ? 'Card' : 'QR payment');
    this.paidAt.set(new Date());
    this.paymentOpen.set(false);
    this.closeSheet();
    this.receiptOpen.set(true);
  }

  print() {
    window.print();
  }

  /** after the receipt closes, start a fresh order */
  newOrder() {
    this.receiptOpen.set(false);
    if (this.orderType() === 'takeaway') this.pickupNo.update((n) => n + 1);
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
}
