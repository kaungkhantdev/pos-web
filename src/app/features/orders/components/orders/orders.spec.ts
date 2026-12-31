import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { HttpRequest, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Orders } from './orders';
import { OrderDetail } from '../order-detail/order-detail';
import { apiErrorInterceptor } from '../../../../core/api/api-error.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { StoreService } from '../../../../core/store/store.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ToastService } from '../../../../core/notify/toast.service';
import { ApiOrder, OrderSummary } from '../../data/order.model';

const API = '/api/v1';

// ---------- fixtures ----------
const today = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const staff = { id: 2, name: 'Nok S.' };

/** ORD-1041: dine-in at T3 + T4, paid with cash and card */
const PAID: ApiOrder = {
  id: 41,
  orderNo: 'ORD-1041',
  pickupNo: null,
  storeId: 1,
  orderType: 'dine_in',
  status: 'paid',
  stage: 'paid',
  tables: [
    { id: 3, name: 'T3' },
    { id: 4, name: 'T4' },
  ],
  guests: 5,
  customer: null,
  delivery: null,
  cashier: staff,
  note: 'Split payment.',
  subtotal: 1250,
  discountType: null,
  discountValue: 0,
  discountAmount: 0,
  taxRate: 7,
  taxAmount: 81.78,
  total: 1250,
  paid: 1250,
  refunded: 0,
  due: 0,
  openedAt: today('10:02'),
  heldAt: null,
  closedAt: today('10:51'),
  items: [
    {
      id: 1,
      productId: 1,
      name: 'Green Curry',
      qty: 2,
      unitPrice: 180,
      lineTotal: 360,
      note: null,
      status: 'sent',
      voidReason: null,
      modifiers: [],
    },
    {
      id: 2,
      productId: 2,
      name: 'Massaman Curry',
      qty: 1,
      unitPrice: 220,
      lineTotal: 220,
      note: null,
      status: 'sent',
      voidReason: null,
      modifiers: [],
    },
    {
      id: 3,
      productId: 3,
      name: 'Fried Rice',
      qty: 2,
      unitPrice: 110,
      lineTotal: 220,
      note: null,
      status: 'sent',
      voidReason: null,
      modifiers: [],
    },
    {
      id: 4,
      productId: 4,
      name: 'Pad Thai',
      qty: 3,
      unitPrice: 130,
      lineTotal: 390,
      note: null,
      status: 'sent',
      voidReason: null,
      modifiers: [],
    },
    {
      id: 5,
      productId: 5,
      name: 'Iced Coffee',
      qty: 1,
      unitPrice: 40,
      lineTotal: 60,
      note: null,
      status: 'sent',
      voidReason: null,
      modifiers: [{ modifierId: 9, name: 'Extra shot', priceDelta: 20 }],
    },
  ],
  tickets: [
    {
      id: 38,
      ticketNo: 'KOT-1038',
      stationId: 1,
      stationName: 'Kitchen',
      status: 'served',
      isPriority: false,
      added: false,
      createdAt: today('10:04'),
      startedAt: today('10:06'),
      readyAt: today('10:18'),
      servedAt: today('10:21'),
      items: [
        { orderItemId: 1, name: 'Green Curry', qty: 2, note: null, modifiers: [], isVoid: false },
      ],
    },
  ],
  payments: [
    {
      id: 1,
      method: 'cash',
      amount: 300,
      cashReceived: 300,
      changeGiven: 0,
      transactionRef: null,
      reason: null,
      note: null,
      by: staff,
      approvedBy: null,
      paidAt: today('10:50'),
    },
    {
      id: 2,
      method: 'card',
      amount: 950,
      cashReceived: 0,
      changeGiven: 0,
      transactionRef: 'Visa •••• 4821',
      reason: null,
      note: null,
      by: staff,
      approvedBy: null,
      paidAt: today('10:51'),
    },
  ],
  receipt: { receiptNo: 'INV-1046', issuedBy: staff, issuedAt: today('10:51') },
};

/** ORD-1038: dine-in at T5, nothing paid yet */
const OPEN: ApiOrder = {
  ...PAID,
  id: 38,
  orderNo: 'ORD-1038',
  status: 'open',
  stage: 'open',
  tables: [{ id: 5, name: 'T5' }],
  guests: 4,
  note: null,
  paid: 0,
  due: 1250,
  closedAt: null,
  payments: [],
  receipt: null,
};

const summary = (o: ApiOrder): OrderSummary => ({
  id: o.id,
  orderNo: o.orderNo,
  pickupNo: o.pickupNo,
  orderType: o.orderType,
  status: o.status,
  stage: o.stage,
  tableNames: o.tables.map((t) => t.name),
  customerName: o.customer?.name ?? null,
  cashierName: o.cashier?.name ?? null,
  itemCount: o.items.reduce((n, i) => n + i.qty, 0),
  total: o.total,
  openedAt: o.openedAt,
  closedAt: o.closedAt,
});
const pageOf = (items: ApiOrder[]) => ({
  data: items.map(summary),
  meta: { pagination: { page: 0, size: 10, totalElements: items.length, totalPages: 1 } },
});
const isList = (r: HttpRequest<unknown>) => r.method === 'GET' && r.url === `${API}/order`;
const isOpenList = (r: HttpRequest<unknown>) => isList(r) && r.params.get('tab') === 'open';
const isPageList = (r: HttpRequest<unknown>) => isList(r) && r.params.get('tab') !== 'open';

describe('Orders', () => {
  let component: Orders;
  let fixture: ComponentFixture<Orders>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const detail = () =>
    fixture.debugElement.query(By.directive(OrderDetail)).componentInstance as OrderDetail;
  const row = (id: string) => el().querySelector<HTMLElement>(`[data-order-row="${id}"]`)!;
  const panelOpen = () => !!el().querySelector('.od-wrap.open');
  const settle = async () => {
    await Promise.resolve(); // let awaited confirm answers run first
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  /** answers the list reload and the stat-card reload after a change */
  const reloadLists = (list: ApiOrder[]) => {
    TestBed.tick();
    http.expectOne(isPageList).flush(pageOf(list));
    http.expectOne(isOpenList).flush(pageOf(list.filter((o) => o.stage === 'open')));
  };
  const openOrder = async (o: ApiOrder) => {
    row(o.orderNo).click();
    http.expectOne(`${API}/order/${o.id}`).flush({ data: o });
    await settle();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Orders],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);

    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });

    TestBed.inject(AuthService).permissions.set(new Set(['pos', 'void']));

    fixture = TestBed.createComponent(Orders);
    component = fixture.componentInstance;
    reloadLists([PAID, OPEN]);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('lists orders with where they are and counts open ones', () => {
    expect(row('ORD-1041').textContent).toContain('Tables T3, T4');
    expect(row('ORD-1041').textContent).toContain('9'); // items
    expect(component.stats()[0].value).toBe(1);
    expect(component.stats()[1].value).toBe(1); // dine-in
  });

  it('asks the API for completed orders on the Completed tab', () => {
    component.setTab('completed');
    TestBed.tick();
    const req = http.expectOne(isPageList);
    expect(req.request.params.get('tab')).toBe('completed');
    expect(req.request.params.get('type')).toBeNull();
    req.flush(pageOf([PAID]));
  });

  it('opens the detail panel from a row, with a split payment and receipt', async () => {
    await openOrder(PAID);

    expect(panelOpen()).toBe(true);
    expect(el().querySelector('#odTitle')?.textContent).toContain('ORD-1041');
    expect(el().querySelector('[data-od-status]')?.textContent).toContain('Paid');
    expect(el().querySelectorAll('[data-od-payments] li').length).toBe(2);
    expect(el().querySelector('.od-panel')?.textContent).toContain('INV-1046');
    expect(el().querySelector('.od-panel')?.textContent).toContain('KOT-1038');
  });

  it('validates a refund, then sends it and shows the result', async () => {
    const toast = TestBed.inject(ToastService);
    await openOrder(PAID);
    el().querySelector<HTMLButtonElement>('[data-od-refund]')!.click();
    await settle();

    const submit = () =>
      el().querySelector<HTMLButtonElement>(
        'form[aria-labelledby="rfTitle"] button[type="submit"]',
      )!;
    const error = () => el().querySelector('[data-rf-error]')?.textContent ?? '';

    submit().click();
    await settle();
    expect(error()).toContain('Choose a reason');

    detail().refundForm.patchValue({ kind: 'partial', amount: 2000, reason: 'Wrong item' });
    await settle();
    submit().click();
    await settle();
    expect(error()).toContain('up to ฿1,250');

    detail().refundForm.patchValue({ amount: 200 });
    await settle();
    submit().click();

    const req = http.expectOne(`${API}/order/41/refunds`);
    expect(req.request.body).toEqual({
      amount: 200,
      method: 'card',
      reason: 'Wrong item',
      note: null,
    });
    req.flush({
      data: {
        ...PAID,
        stage: 'part_refunded',
        refunded: 200,
        payments: [
          ...PAID.payments,
          {
            id: 3,
            method: 'card',
            amount: -200,
            cashReceived: 0,
            changeGiven: 0,
            transactionRef: null,
            reason: 'Wrong item',
            note: null,
            by: staff,
            approvedBy: staff,
            paidAt: today('11:00'),
          },
        ],
      } satisfies ApiOrder,
    });
    reloadLists([{ ...PAID, stage: 'part_refunded' }, OPEN]);
    await settle();

    expect(detail().refundOpen()).toBe(false);
    const refunds = el().querySelectorAll('[data-od-payments] [data-refund]');
    expect(refunds.length).toBe(1);
    expect(refunds[0].textContent).toContain('−฿200');
    expect(el().querySelector('[data-od-status]')?.textContent).toContain('Part refunded');
    expect(row('ORD-1041').textContent).toContain('Part refunded');
    expect(toast.toasts()[0].title).toBe('Refund recorded');
  });

  it('shows why the API refused a refund', async () => {
    await openOrder(PAID);
    el().querySelector<HTMLButtonElement>('[data-od-refund]')!.click();
    await settle();
    detail().refundForm.patchValue({ reason: 'Other' });
    el()
      .querySelector<HTMLButtonElement>('form[aria-labelledby="rfTitle"] button[type="submit"]')!
      .click();

    http.expectOne(`${API}/order/41/refunds`).flush(
      {
        error: {
          code: 'REFUND_TOO_MUCH',
          message: 'At most 1000.00 can be refunded',
          details: [],
        },
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();
    expect(el().querySelector('[data-rf-error]')?.textContent).toContain('At most 1000.00');
    expect(detail().refundOpen()).toBe(true);
  });

  it('voids an unpaid order after confirming', async () => {
    const confirm = TestBed.inject(ConfirmService);
    await openOrder(OPEN);

    el().querySelector<HTMLButtonElement>('[data-od-void]')!.click();
    expect(confirm.current()?.title).toBe('Void #ORD-1038?');
    confirm.done(true);
    await settle();

    http
      .expectOne(`${API}/order/38/void`)
      .flush({ data: { ...OPEN, status: 'cancel', stage: 'voided' } });
    reloadLists([PAID, { ...OPEN, status: 'cancel', stage: 'voided' }]);
    await settle();

    expect(el().querySelector('[data-od-status]')?.textContent).toContain('Voided');
    expect(row('ORD-1038').textContent).toContain('Voided');
    expect(el().querySelector('[data-od-void]')).toBeNull();
  });

  it('keeps the order when the void is dismissed', async () => {
    const confirm = TestBed.inject(ConfirmService);
    await openOrder(OPEN);
    el().querySelector<HTMLButtonElement>('[data-od-void]')!.click();
    confirm.done(false);
    await settle();
    http.expectNone(`${API}/order/38/void`);
    expect(row('ORD-1038').textContent).toContain('Open');
  });

  it('Escape closes the refund first, then the panel', async () => {
    await openOrder(PAID);
    el().querySelector<HTMLButtonElement>('[data-od-refund]')!.click();
    await settle();
    expect(detail().refundOpen()).toBe(true);

    esc();
    await settle();
    expect(detail().refundOpen()).toBe(false);
    expect(panelOpen()).toBe(true);

    esc();
    await settle();
    expect(panelOpen()).toBe(false);
  });

  it('shows a voided line crossed out with its reason', async () => {
    await openOrder({
      ...OPEN,
      items: [{ ...OPEN.items[0], status: 'void_', voidReason: 'Spilled' }, ...OPEN.items.slice(1)],
    });
    const voided = el().querySelector('[data-void]')!;
    expect(voided.textContent).toContain('Spilled');
  });

  it('hides void and refund without the void permission', async () => {
    TestBed.inject(AuthService).permissions.set(new Set(['pos']));
    await openOrder(OPEN);
    expect(el().querySelector('[data-od-void]')).toBeNull();
    expect(el().querySelector('footer')?.textContent).toContain('payment');
    await openOrder(PAID);
    expect(el().querySelector('[data-od-refund]')).toBeNull();
    expect(el().querySelector('footer')?.textContent).toContain('Done');
  });

  it('hides taking orders and payments without the pos permission', async () => {
    TestBed.inject(AuthService).permissions.set(new Set(['void']));
    await openOrder(OPEN);
    expect(el().querySelector('[data-od-void]')).not.toBeNull();
    expect(el().querySelector('footer')?.textContent).not.toContain('payment');
    expect(el().querySelector('a[href="/pos"]')).toBeNull();
  });
});
