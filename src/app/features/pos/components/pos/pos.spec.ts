import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpRequest, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Pos, toMenuItem } from './pos';
import { apiErrorInterceptor } from '../../../../core/api/api-error.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { StoreService } from '../../../../core/store/store.service';
import { ToastService } from '../../../../core/notify/toast.service';
import { Product } from '../../../products/data/product.model';
import { ApiOrder } from '../../../orders/data/order.model';
import { DiningTableResponse } from '../../../tables/data/table.modal';

const API = '/api/v1';

// ---------- fixtures ----------
const product = (p: Partial<Product> & Pick<Product, 'id' | 'name' | 'price'>): Product => ({
  storeId: 1,
  storeName: 'Main Store',
  categoryId: 1,
  categoryName: 'Main Course',
  stationId: 1,
  stationName: 'Kitchen',
  sku: null,
  barcode: null,
  description: null,
  costPrice: null,
  unitCost: null,
  imageUrl: null,
  isAvailable: true,
  isFavorite: false,
  trackStock: false,
  stockQty: 0,
  recipe: [],
  modifiers: [],
  ...p,
});

const PRODUCTS: Product[] = [
  product({
    id: 1,
    name: 'Pad Thai',
    price: 120,
    modifiers: [
      { id: 7, name: 'Extra egg', priceDelta: 15, isAvailable: true },
      { id: 8, name: 'Oat milk', priceDelta: 20, isAvailable: false },
    ],
  }),
  product({ id: 2, name: 'Green Curry', price: 180 }),
  product({
    id: 3,
    name: 'Iced Tea',
    price: 50,
    categoryName: 'Drinks',
    trackStock: true,
    stockQty: 0,
  }),
  product({ id: 4, name: 'Yakitori', price: 160, isAvailable: false }),
];

const FLOOR: DiningTableResponse[] = [
  {
    id: 5,
    storeId: 1,
    name: 'T5',
    section: 'main_hall',
    seats: 4,
    status: 'available',
    reservedFor: null,
    reservedCustomerId: null,
    reservedCustomerName: null,
    posX: null,
    posY: null,
    openOrder: null,
  },
];

/** what pos-api answers after a save */
const saved = (o: Partial<ApiOrder>): ApiOrder => ({
  id: 12,
  orderNo: 'ORD-0012',
  pickupNo: null,
  storeId: 1,
  orderType: 'dine_in',
  status: 'open',
  stage: 'open',
  tables: [{ id: 5, name: 'T5' }],
  guests: null,
  customer: null,
  delivery: null,
  cashier: { id: 1, name: 'Admin' },
  note: null,
  subtotal: 375,
  discountType: null,
  discountValue: 0,
  discountAmount: 0,
  taxRate: 7,
  taxAmount: 24.53,
  total: 375,
  paid: 0,
  refunded: 0,
  due: 375,
  openedAt: new Date().toISOString(),
  heldAt: null,
  closedAt: null,
  items: [
    {
      id: 101,
      productId: 1,
      name: 'Pad Thai',
      qty: 1,
      unitPrice: 120,
      lineTotal: 135,
      note: null,
      status: 'sent',
      voidReason: null,
      modifiers: [{ modifierId: 7, name: 'Extra egg', priceDelta: 15 }],
    },
    {
      id: 102,
      productId: 2,
      name: 'Green Curry',
      qty: 1,
      unitPrice: 180,
      lineTotal: 180,
      note: null,
      status: 'sent',
      voidReason: null,
      modifiers: [],
    },
  ],
  tickets: [],
  payments: [],
  receipt: null,
  ...o,
});

const isMenu = (r: HttpRequest<unknown>) => r.url === `${API}/product`;
const isActive = (r: HttpRequest<unknown>) => r.url === `${API}/order` && r.method === 'GET';
const isFloor = (r: HttpRequest<unknown>) => r.url === `${API}/dining-table`;
const emptyPage = {
  data: [],
  meta: { pagination: { page: 0, size: 50, totalElements: 0, totalPages: 0 } },
};

describe('toMenuItem', () => {
  it('greys out items switched off or out of stock', () => {
    const menu = PRODUCTS.map(toMenuItem);
    expect(menu.map((m) => !!m.soldOut)).toEqual([false, false, true, true]);
    expect(menu[0].modifiers[1].available).toBe(false);
  });
});

describe('Pos', () => {
  let component: Pos;
  let fixture: ComponentFixture<Pos>;
  let http: HttpTestingController;
  let toasts: ToastService;
  const item = (name: string) => component.items().find((m) => m.name === name)!;
  /** answers the reloads that follow a send / payment / hold */
  const flushReloads = () => {
    TestBed.tick();
    for (const r of http.match(isActive)) r.flush(emptyPage);
    for (const r of http.match(isFloor)) r.flush({ data: FLOOR });
    for (const r of http.match(isMenu))
      r.flush({
        data: PRODUCTS,
        meta: { pagination: { page: 0, size: 500, totalElements: 4, totalPages: 1 } },
      });
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Pos],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);

    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({
      data: {
        id: 1,
        name: 'Main Store',
        address: '88 Sukhumvit Rd',
        taxRate: 7,
        pricesIncludeTax: true,
      },
    });

    TestBed.inject(AuthService).permissions.set(new Set(['pos', 'discount']));

    fixture = TestBed.createComponent(Pos);
    component = fixture.componentInstance;
    toasts = TestBed.inject(ToastService);
    flushReloads();
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('loads the menu with categories', () => {
    expect(component.items().length).toBe(4);
    expect(component.categories()).toEqual(['All', 'Main Course', 'Drinks']);
  });

  it('stacks a plain item but keeps a customised line separate', () => {
    component.add(item('Pad Thai'));
    component.add(item('Pad Thai'));
    expect(component.cart()[0].qty).toBe(2);

    component.openModifiers(0);
    component.toggleMod(component.modifierOptions()[0]);
    component.saveModifiers();
    component.add(item('Pad Thai'));
    expect(component.cart().length).toBe(2);
    expect(component.inOrder().get(1)).toBe(3);
    expect(component.lineTotal(component.cart()[0])).toBe(270); // (120 + 15) x 2
  });

  it('offers only the modifiers the product has, and not ones switched off', () => {
    component.add(item('Pad Thai'));
    component.openModifiers(0);
    expect(component.modifierOptions().map((m) => m.name)).toEqual(['Extra egg', 'Oat milk']);
    component.toggleMod(component.modifierOptions()[1]);
    expect(component.draftMods()).toEqual([]);
  });

  it('does not add a sold-out item', () => {
    component.add(item('Yakitori'));
    component.add(item('Iced Tea'));
    expect(component.cart().length).toBe(0);
  });

  it('works out totals the way pos-api does (VAT included in the price)', () => {
    component.add(item('Pad Thai'));
    component.add(item('Green Curry'));
    component.discountMode.set('amount');
    component.discountValue.set(100);
    expect(component.subtotal()).toBe(300);
    expect(component.total()).toBe(200);
    expect(component.tax()).toBe(13.08); // 200 x 7 / 107
  });

  it('explains what blocks sending and charging', () => {
    component.add(item('Green Curry'));
    expect(component.blocker()?.message).toContain('table');
    expect(component.canSend()).toBe(false);
    expect(component.canCharge()).toBe(false);

    component.setOrderType('delivery');
    expect(component.blocker()?.message).toContain('address');
    component.delivery.set({ phone: '', address: '12 Soi Thonglor' });
    expect(component.blocker()).toBeNull();
    // takeaway and delivery are sent once paid
    expect(component.canSend()).toBe(false);
    expect(component.canCharge()).toBe(true);
  });

  it('sends a dine-in order: creates it with send=true and shows the sent lines', () => {
    component.pickTable({ id: 5, name: 'T5', seats: 4, section: 'main_hall', status: 'available' });
    component.add(item('Pad Thai'));
    component.openModifiers(0);
    component.toggleMod(component.modifierOptions()[0]);
    component.saveModifiers();
    component.add(item('Green Curry'));
    component.sendToKitchen();

    const req = http.expectOne((r) => r.method === 'POST' && r.url === `${API}/order`);
    expect(req.request.params.get('send')).toBe('true');
    expect(req.request.body).toEqual({
      orderType: 'dine_in',
      tableIds: [5],
      guests: null,
      customerId: null,
      delivery: null,
      items: [
        { productId: 1, qty: 1, note: null, modifierIds: [7] },
        { productId: 2, qty: 1, note: null, modifierIds: [] },
      ],
      discountType: null,
      discountValue: null,
      note: null,
      storeId: 1,
    });
    req.flush({ data: saved({}) });
    flushReloads();

    expect(component.orderLabel()).toBe('#ORD-0012');
    expect(component.cart().length).toBe(0);
    expect(component.sent().map((l) => l.name)).toEqual(['Pad Thai', 'Green Curry']);
    expect(component.total()).toBe(315);
    expect(toasts.toasts()[0].title).toBe('Sent: #ORD-0012');
  });

  it('charges a takeaway order: saves it, pays the amount due, shows the receipt', async () => {
    component.setOrderType('takeaway');
    component.add(item('Green Curry'));
    component.openPayment();

    const create = http.expectOne((r) => r.method === 'POST' && r.url === `${API}/order`);
    expect(create.request.params.get('send')).toBe('false');
    create.flush({
      data: saved({
        orderType: 'takeaway',
        tables: [],
        pickupNo: 'A-7',
        due: 180,
        total: 180,
        items: [{ ...saved({}).items[1], status: 'pending' }],
      }),
    });
    expect(component.paymentOpen()).toBe(true);
    expect(component.dueAmount()).toBe(180);
    expect(component.pickupNo()).toBe('A-7');

    component.setCash(500);
    expect(component.change()).toBe(320);
    component.completePayment();

    const pay = http.expectOne(`${API}/order/12/payments`);
    expect(pay.request.body).toEqual({
      method: 'cash',
      amount: 180,
      cashReceived: 500,
      transactionRef: null,
    });
    pay.flush({
      data: saved({
        orderType: 'takeaway',
        tables: [],
        pickupNo: 'A-7',
        status: 'paid',
        stage: 'paid',
        due: 0,
        paid: 180,
        total: 180,
        items: [saved({}).items[1]],
        closedAt: new Date().toISOString(),
        receipt: {
          receiptNo: 'INV-0009',
          issuedBy: { id: 1, name: 'Admin' },
          issuedAt: new Date().toISOString(),
        },
      }),
    });
    flushReloads();
    await fixture.whenStable();

    expect(component.receiptOpen()).toBe(true);
    expect(component.receiptNo()).toBe('INV-0009');
    expect(component.receiptLines().map((l) => l.name)).toEqual(['Green Curry']);

    component.newOrder();
    expect(component.orderKey()).toBeNull();
    expect(component.hasItems()).toBe(false);
  });

  it('a split payment makes one payment per method', () => {
    component.setOrderType('takeaway');
    component.add(item('Green Curry'));
    component.openPayment();
    http
      .expectOne((r) => r.method === 'POST' && r.url === `${API}/order`)
      .flush({ data: saved({ orderType: 'takeaway', tables: [], due: 180, total: 180 }) });

    component.splitPay.set(true);
    component.splitCash.set(100);
    component.splitCard.set(80);
    expect(component.remaining()).toBe(0);
    component.completePayment();

    http.expectOne(`${API}/order/12/payments`).flush({ data: saved({ due: 80, paid: 100 }) });
    const card = http.expectOne(`${API}/order/12/payments`);
    expect(card.request.body).toEqual({
      method: 'card',
      amount: 80,
      cashReceived: null,
      transactionRef: null,
    });
    card.flush({ data: saved({ status: 'paid', stage: 'paid', due: 0, paid: 180 }) });
    flushReloads();
    expect(component.receiptOpen()).toBe(true);
  });

  it('holds the order and starts a new one', () => {
    component.setOrderType('takeaway');
    component.add(item('Green Curry'));
    component.hold();

    http
      .expectOne((r) => r.method === 'POST' && r.url === `${API}/order`)
      .flush({ data: saved({ orderType: 'takeaway', tables: [] }) });
    http
      .expectOne(`${API}/order/12/hold`)
      .flush({ data: saved({ status: 'held', stage: 'held' }) });
    flushReloads();

    expect(component.orderKey()).toBeNull();
    expect(component.cart().length).toBe(0);
    expect(toasts.toasts()[0].title).toBe('Order #ORD-0012 on hold');
  });

  it('keeps the cart and says why when pos-api refuses the order', () => {
    component.pickTable({ id: 5, name: 'T5', seats: 4, section: 'main_hall', status: 'available' });
    component.add(item('Green Curry'));
    component.sendToKitchen();

    http
      .expectOne((r) => r.method === 'POST' && r.url === `${API}/order`)
      .flush(
        {
          error: { code: 'TABLE_NOT_AVAILABLE', message: "Table T5 isn't available", details: [] },
        },
        { status: 409, statusText: 'Conflict' },
      );
    flushReloads();
    expect(component.cart().length).toBe(1);
    expect(toasts.toasts()[0].title).toBe('Order not sent');
  });

  it('clears the cart with undo instead of a confirm box', () => {
    component.add(item('Green Curry'));
    component.add(item('Green Curry'));
    component.clearOrder();
    expect(component.cart().length).toBe(0);
    toasts.act(toasts.toasts()[0].id);
    expect(component.itemCount()).toBe(2);
  });

  it('rounds split shares up so they cover the bill', () => {
    component.add(item('Pad Thai'));
    component.add(item('Green Curry'));
    component.add(item('Green Curry'));
    component.guests.set(3);
    expect(component.perGuest()).toBe(160); // 480 / 3
    component.guests.set(7);
    expect(component.perGuest()).toBe(68.58);
  });

  it('a search covers the whole menu', () => {
    component.category.set('Drinks');
    component.onSearch('curry');
    expect(component.category()).toBe('All');
    expect(component.menu().map((m) => m.name)).toEqual(['Green Curry']);
  });

  it('shows a discount but not the button without the discount permission', () => {
    const button = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button.ui-link.money')].length;
    component.add(item('Pad Thai'));
    component.discountValue.set(20);
    fixture.detectChanges();
    expect(button()).toBe(1);

    TestBed.inject(AuthService).permissions.set(new Set(['pos']));
    fixture.detectChanges();
    expect(button()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('−฿20');
  });
});
