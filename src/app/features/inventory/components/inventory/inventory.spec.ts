import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Inventory, stockInCost, stockStatus } from './inventory';
import { StoreService } from '../../../../core/store/store.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ToastService } from '../../../../core/notify/toast.service';
import {
  BoughtInItem,
  Ingredient,
  ItemKind,
  Movement,
  MovementType,
} from '../../data/inventory.modal';

// ---------- fixtures ----------
const INGREDIENTS: Ingredient[] = [
  {
    id: 1,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Chicken Breast',
    sku: 'SKU-0119',
    unit: 'g',
    stockQty: 800,
    reorderLevel: 5000,
    costPerUnit: 0.12,
  },
  {
    id: 2,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Green Tea Leaves',
    sku: 'SKU-0231',
    unit: 'g',
    stockQty: 300,
    reorderLevel: 1200,
    costPerUnit: 1.2,
  },
  {
    id: 3,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Coffee Beans',
    sku: 'SKU-0087',
    unit: 'g',
    stockQty: 500,
    reorderLevel: 1500,
    costPerUnit: 0.8,
  },
  {
    id: 4,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Salmon Fillet',
    sku: 'SKU-0142',
    unit: 'g',
    stockQty: 3600,
    reorderLevel: 2000,
    costPerUnit: 0.65,
  },
  {
    id: 5,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Cooking Oil',
    sku: 'SKU-0154',
    unit: 'ml',
    stockQty: 4000,
    reorderLevel: 6000,
    costPerUnit: 0.06,
  },
  {
    id: 6,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Jasmine Rice',
    sku: 'SKU-0150',
    unit: 'g',
    stockQty: 18000,
    reorderLevel: 10000,
    costPerUnit: 0.04,
  },
  {
    id: 7,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Coconut Milk',
    sku: 'SKU-0164',
    unit: 'ml',
    stockQty: 0,
    reorderLevel: 2000,
    costPerUnit: 0.06,
  },
  {
    id: 8,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Rice Noodles',
    sku: 'SKU-0151',
    unit: 'g',
    stockQty: 6000,
    reorderLevel: 3000,
    costPerUnit: 0.05,
  },
  {
    id: 9,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Shrimp',
    sku: 'SKU-0143',
    unit: 'g',
    stockQty: 2400,
    reorderLevel: 1500,
    costPerUnit: 0.4,
  },
  {
    id: 10,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Eggs',
    sku: 'SKU-0170',
    unit: 'pcs',
    stockQty: 90,
    reorderLevel: 30,
    costPerUnit: 4.5,
  },
  {
    id: 11,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Cheddar Cheese',
    sku: 'SKU-0175',
    unit: 'g',
    stockQty: 1800,
    reorderLevel: 1000,
    costPerUnit: 0.45,
  },
  {
    id: 12,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Thai Chili',
    sku: 'SKU-0180',
    unit: 'g',
    stockQty: 700,
    reorderLevel: 300,
    costPerUnit: 0.1,
  },
  {
    id: 13,
    storeId: 1,
    storeName: 'Main Store',
    name: 'Fresh Milk',
    sku: 'SKU-0102',
    unit: 'ml',
    stockQty: 8000,
    reorderLevel: 4000,
    costPerUnit: 0.05,
  },
];

const BOUGHT_IN: BoughtInItem[] = [
  {
    id: 101,
    name: 'Bottled Water',
    sku: 'SKU-0320',
    category: 'Drinks',
    stockQty: 48,
    reorderLevel: 24,
    costPrice: 7,
  },
  {
    id: 102,
    name: 'Coke (can)',
    sku: 'SKU-0321',
    category: 'Drinks',
    stockQty: 9,
    reorderLevel: 24,
    costPrice: 12,
  },
  {
    id: 103,
    name: 'Mango Sticky Rice (pre-made)',
    sku: 'SKU-0330',
    category: 'Desserts',
    stockQty: 0,
    reorderLevel: 6,
    costPrice: 45,
  },
  {
    id: 104,
    name: 'Ice Cream Cup',
    sku: 'SKU-0331',
    category: 'Desserts',
    stockQty: 14,
    reorderLevel: 10,
    costPrice: 25,
  },
];

const m = (
  id: number,
  itemKind: ItemKind,
  itemId: number,
  type: MovementType,
  change: number,
  balance: number,
  by: string,
  at: string,
  ref: { orderNo?: string; note?: string; unitCost?: number } = {},
): Movement => ({ id, itemKind, itemId, type, change, balance, by, at, ...ref });

const MOVEMENTS: Movement[] = [
  m(7, 'product', 102, 'sale', -2, 9, 'Cashier 1', '2026-07-07T12:31:00', { orderNo: 'ORD-1042' }),
  m(6, 'ingredient', 1, 'sale', -400, 800, 'Cashier 1', '2026-07-07T12:31:00', {
    orderNo: 'ORD-1042',
  }),
  m(5, 'product', 103, 'sale', -1, 0, 'Cashier 1', '2026-07-07T12:05:00', { orderNo: 'ORD-1040' }),
  m(4, 'product', 101, 'stock_in', 48, 48, 'Admin', '2026-07-07T09:30:00', {
    note: 'Supplier delivery',
  }),
  m(3, 'ingredient', 4, 'stock_in', 2000, 3600, 'Admin', '2026-07-07T09:12:00', {
    note: 'Supplier delivery',
    unitCost: 0.65,
  }),
  m(2, 'product', 104, 'adjustment', -2, 14, 'Somchai K.', '2026-07-06T21:10:00', {
    note: 'Expired',
  }),
  m(1, 'ingredient', 3, 'adjustment', -250, 500, 'Admin', '2026-07-06T18:40:00', {
    note: 'Stock count correction',
  }),
];

const REASON_KEY: Record<string, string> = {
  Damaged: 'damaged',
  Expired: 'expired',
  'Stock count correction': 'count_correction',
};
/** a fixture movement as pos-api sends it */
const apiMovement = (m: Movement) => ({
  id: m.id,
  itemKind: m.itemKind,
  itemId: m.itemId,
  itemName: 'x',
  type: m.type,
  change: m.change,
  balance: m.balance,
  unitCost: m.unitCost ?? null,
  reason: m.type === 'adjustment' ? (REASON_KEY[m.note ?? ''] ?? 'count_correction') : m.type,
  note: m.type === 'adjustment' ? null : (m.note ?? null),
  orderNo: m.orderNo ?? null,
  by: m.by,
  at: m.at,
});
/** pos-api's answer to Stock In / Adjust */
const change = (
  itemKind: ItemKind,
  itemId: number,
  type: MovementType,
  qty: number,
  balance: number,
  unitCost: number | null,
  reason: string,
  note: string | null,
  cost: number | null,
) => ({
  data: {
    movement: {
      id: 999,
      itemKind,
      itemId,
      itemName: 'x',
      type,
      change: qty,
      balance,
      unitCost,
      reason,
      note,
      orderNo: null,
      by: 'Admin',
      at: new Date().toISOString(),
    },
    stockQty: balance,
    cost,
  },
});

const API = '/api/v1';
const isList = (r: HttpRequest<unknown>) =>
  r.method === 'GET' && r.url === `${API}/ingredient` && r.params.get('storeId') === '1';
/** the API's paged response: items in data, page numbers in meta.pagination */
const pageOf = (items: Ingredient[]) => ({
  data: items,
  meta: { pagination: { page: 0, size: 20, totalElements: items.length, totalPages: 1 } },
});
const oatMilk: Ingredient = {
  id: 99,
  storeId: 1,
  storeName: 'Main Store',
  name: 'Oat Milk',
  sku: 'SKU-0300',
  unit: 'ml',
  stockQty: 5000,
  reorderLevel: 2000,
  costPerUnit: 0.08,
};

describe('Inventory', () => {
  let component: Inventory;
  let fixture: ComponentFixture<Inventory>;
  let http: HttpTestingController;
  /** answer the ingredient list request (first load, or the reload after a save) */
  const flushList = (items: Ingredient[]) => {
    TestBed.tick(); // first change detection runs ngOnInit, which sends the first request
    http.expectOne(isList).flush(pageOf(items));
  };
  const el = () => fixture.nativeElement as HTMLElement;
  const rowNames = () =>
    [...el().querySelectorAll('[role=tabpanel] tbody tr td:first-child')].map((td) =>
      td.textContent!.trim(),
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Inventory],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);

    // the AppShell's storeResolver normally does this
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Test Store' } });

    fixture = TestBed.createComponent(Inventory);
    component = fixture.componentInstance;
    flushList(INGREDIENTS);
    http
      .expectOne(`${API}/stock/bought-in?storeId=1`)
      .flush({ data: BOUGHT_IN.map((i) => ({ ...i })) });
    http
      .expectOne((r) => r.url === `${API}/stock/movements`)
      .flush({
        data: MOVEMENTS.map(apiMovement),
        meta: {
          pagination: { page: 0, size: 100, totalElements: MOVEMENTS.length, totalPages: 1 },
        },
      });
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('switches the stock list between ingredients and bought-in items', async () => {
    expect(rowNames()).toContain('Rice Noodles');
    expect(rowNames()).not.toContain('Bottled Water');

    const productBtn = [...el().querySelectorAll<HTMLButtonElement>('[aria-pressed]')].find((b) =>
      b.textContent!.includes('Bought-in items'),
    )!;
    productBtn.click();
    await fixture.whenStable();

    expect(rowNames()).toContain('Bottled Water');
    expect(rowNames()).not.toContain('Rice Noodles');
    expect(el().textContent).toContain('48 pcs');
  });

  it('stock in for a bought-in item updates its quantity and logs a movement', () => {
    const coke = component.productItems().find((i) => i.name === 'Coke (can)')!;
    const before = component.movements().length;
    const ingredientsBefore = component.ingredients();

    component.openStockIn(coke);
    component.stockInForm.patchValue({ quantity: 24, note: 'Supplier delivery' });
    component.saveStockIn();

    const req = http.expectOne(`${API}/stock/stock-in`);
    expect(req.request.body).toEqual({
      storeId: 1,
      itemKind: 'product',
      itemId: coke.id,
      quantity: 24,
      paid: null,
      note: 'Supplier delivery',
    });
    req.flush(
      change(
        'product',
        coke.id,
        'stock_in',
        24,
        coke.stockQty + 24,
        null,
        'stock_in',
        'Supplier delivery',
        12,
      ),
    );

    expect(component.boughtIn().find((i) => i.id === coke.id)!.stockQty).toBe(coke.stockQty + 24);
    const m = component.movements()[0];
    expect(component.movements().length).toBe(before + 1);
    expect(m).toMatchObject({
      itemKind: 'product',
      itemId: coke.id,
      type: 'stock_in',
      change: 24,
      balance: coke.stockQty + 24,
      note: 'Supplier delivery',
    });
    // ingredients untouched
    expect(component.ingredients()).toBe(ingredientsBefore);
  });

  it('adjust records the difference with the reason', () => {
    const eggs = component.ingredientItems().find((i) => i.name === 'Eggs')!;
    component.openAdjust(eggs);
    component.adjustForm.patchValue({ quantity: eggs.stockQty - 6, reason: 'damaged' });
    component.saveAdjust();

    const req = http.expectOne(`${API}/stock/adjust`);
    expect(req.request.body).toEqual({
      storeId: 1,
      itemKind: 'ingredient',
      itemId: eggs.id,
      countedQty: eggs.stockQty - 6,
      reason: 'damaged',
      note: null,
    });
    req.flush(
      change(
        'ingredient',
        eggs.id,
        'adjustment',
        -6,
        eggs.stockQty - 6,
        null,
        'damaged',
        null,
        4.5,
      ),
    );

    expect(component.ingredients().find((i) => i.id === eggs.id)!.stockQty).toBe(eggs.stockQty - 6);
    expect(component.movements()[0]).toMatchObject({
      itemKind: 'ingredient',
      change: -6,
      note: 'Damaged',
    });
  });

  it('filters movement history by item kind', () => {
    const all = component.movements().length;
    component.movementFilter.set('product');
    expect(component.filteredMovements().every((m) => m.itemKind === 'product')).toBe(true);
    component.movementFilter.set('ingredient');
    expect(component.filteredMovements().every((m) => m.itemKind === 'ingredient')).toBe(true);
    component.movementFilter.set('all');
    expect(component.filteredMovements().length).toBe(all);
  });

  it('shows the order number as the reference for sales', async () => {
    component.tab.set('movements');
    await fixture.whenStable();
    expect(el().textContent).toContain('ORD-1042');
  });

  it('low stock covers both ingredients and bought-in items', () => {
    const kinds = new Set(component.lowStock().map((i) => i.kind));
    expect(kinds).toEqual(new Set(['ingredient', 'product']));
    expect(component.lowStock().every((i) => stockStatus(i) !== 'ok')).toBe(true);
    // emptiest first
    expect(component.lowStock()[0].stockQty).toBe(0);
  });

  it('adds an ingredient with its opening stock', async () => {
    component.addIngredient();
    component.ingredientForm.setValue({
      name: ' Oat Milk ',
      sku: 'SKU-0300',
      unit: 'ml',
      reorderLevel: 2000,
      costPerUnit: 0.08,
      openingStock: 5000,
    });
    component.saveIngredient();

    const req = http.expectOne(`${API}/ingredient`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      name: 'Oat Milk',
      sku: 'SKU-0300',
      unit: 'ml',
      reorderLevel: 2000,
      costPerUnit: 0.08,
      openingStock: 5000,
      storeId: 1,
    });
    req.flush({ data: oatMilk });
    flushList([...INGREDIENTS, oatMilk]); // the page reloads after a save
    await fixture.whenStable();

    expect(component.ingredientOpen()).toBe(false);
    expect(component.ingredients().find((i) => i.id === 99)?.stockQty).toBe(5000);
    expect(rowNames()).toContain('Oat Milk');
  });

  it('does not send an invalid ingredient', () => {
    component.addIngredient();
    component.saveIngredient();
    expect(component.ingredientOpen()).toBe(true);
    http.expectNone(`${API}/ingredient`);
  });

  it('edits ingredient details without sending stock', async () => {
    const eggs = component.ingredientItems().find((i) => i.name === 'Eggs')!;
    component.editIngredient(eggs);
    expect(component.ingredientForm.controls.openingStock.disabled).toBe(true);
    component.ingredientForm.patchValue({ name: 'Free-range Eggs', reorderLevel: 40 });
    component.saveIngredient();

    const req = http.expectOne(`${API}/ingredient/${eggs.id}`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      name: 'Free-range Eggs',
      sku: eggs.sku,
      unit: 'pcs',
      reorderLevel: 40,
      costPerUnit: eggs.cost,
    });
    const saved = {
      ...INGREDIENTS.find((i) => i.id === eggs.id)!,
      name: 'Free-range Eggs',
      reorderLevel: 40,
    };
    req.flush({ data: saved });
    flushList(INGREDIENTS.map((i) => (i.id === saved.id ? saved : i)));
    await fixture.whenStable();

    const updated = component.ingredients().find((i) => i.id === eggs.id)!;
    expect(updated.name).toBe('Free-range Eggs');
    expect(updated.stockQty).toBe(eggs.stockQty);
  });

  it('keeps an ingredient the server refuses to delete', async () => {
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    const eggs = component.ingredientItems().find((i) => i.name === 'Eggs')!;

    await component.removeIngredient(eggs);
    http.expectOne(`${API}/ingredient/${eggs.id}`).flush(
      {
        error: {
          code: 'INGREDIENT_IN_USE',
          message: 'it is used in a product recipe',
          details: [],
        },
      },
      { status: 409, statusText: 'Conflict' },
    );

    expect(error).toHaveBeenCalled();
    expect(component.ingredients().some((i) => i.id === eggs.id)).toBe(true);
  });

  it('deletes an ingredient once confirmed', async () => {
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    const chili = component.ingredientItems().find((i) => i.name === 'Thai Chili')!;

    await component.removeIngredient(chili);
    const req = http.expectOne(`${API}/ingredient/${chili.id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ data: null });
    flushList(INGREDIENTS.filter((i) => i.id !== chili.id));
    await fixture.whenStable();

    expect(component.ingredients().some((i) => i.id === chili.id)).toBe(false);
  });

  it('asks for the next page', async () => {
    component.loadIngredients(1);
    const req = http.expectOne(isList);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('20');
    req.flush({
      data: [oatMilk],
      meta: { pagination: { page: 1, size: 20, totalElements: 21, totalPages: 2 } },
    });
    await fixture.whenStable();

    expect(rowNames()).toEqual(['Oat Milk']);
    expect(el().querySelector('[data-pager]')?.textContent).toContain('Page 2 of 2');
  });

  it('shows a retry row when the list fails to load', async () => {
    component.loadIngredients();
    http.expectOne(isList).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    const row = el().querySelector<HTMLElement>('[data-load-error]')!;
    expect(row.textContent).toContain("Couldn't load ingredients");

    row.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne(isList).flush(pageOf(INGREDIENTS));
    await fixture.whenStable();
    expect(el().querySelector('[data-load-error]')).toBeNull();
    expect(rowNames()).toContain('Rice Noodles');
  });

  it('every ingredient uses an ERD unit', () => {
    expect(component.ingredients().every((i) => ['g', 'ml', 'pcs'].includes(i.unit))).toBe(true);
  });

  it('shows the cost per unit, and "Not set" when there is none', async () => {
    const rice = el().querySelectorAll('[role=tabpanel] tbody tr');
    const row = [...rice].find((r) => r.textContent!.includes('Jasmine Rice'))!;
    expect(row.textContent).toContain('฿0.04');

    component.loadIngredients();
    flushList(INGREDIENTS.map((i, n) => (n === 0 ? { ...i, costPerUnit: 0 } : i)));
    await fixture.whenStable();
    const chicken = [...el().querySelectorAll('[role=tabpanel] tbody tr')].find((r) =>
      r.textContent!.includes('Chicken Breast'),
    )!;
    expect(chicken.textContent).toContain('Not set');
  });

  it('works out the cost per unit from the bill total on Stock In', () => {
    const chicken = component.ingredientItems().find((i) => i.name === 'Chicken Breast')!; // 800 g at ฿0.12
    expect(stockInCost(chicken, null, null)!.text).toContain(
      'keep the current cost of ฿0.12 per g',
    );
    expect(stockInCost(chicken, null, 650)!.text).toContain('Enter the quantity');

    const ok = stockInCost(chicken, 5000, 650)!;
    expect(ok.unitCost).toBeCloseTo(0.13);
    // (800 × 0.12 + 5000 × 0.13) / 5800
    expect(ok.newCost).toBe(0.1286);
    expect(ok.warn).toBe(false);

    // 5 typed instead of 5000: ฿130 per g is flagged
    const typo = stockInCost(chicken, 5, 650)!;
    expect(typo.warn).toBe(true);
    expect(typo.text).toContain('far more');
  });

  it('stock in with a price records the unit cost and updates the average cost', async () => {
    const chicken = component.ingredientItems().find((i) => i.name === 'Chicken Breast')!;
    component.openStockIn(chicken);
    component.stockInForm.patchValue({ quantity: 5000, paid: 650 });
    await fixture.whenStable();
    expect(el().querySelector('#inPaidHint')?.textContent).toContain(
      'Average cost becomes ฿0.1286 per g',
    );

    component.saveStockIn();
    const req = http.expectOne(`${API}/stock/stock-in`);
    expect(req.request.body.paid).toBe(650);
    req.flush(
      change('ingredient', chicken.id, 'stock_in', 5000, 5800, 0.13, 'stock_in', null, 0.1286),
    );

    expect(component.movements()[0]).toMatchObject({
      type: 'stock_in',
      change: 5000,
      unitCost: 0.13,
    });
    expect(component.ingredients().find((i) => i.id === chicken.id)!.costPerUnit).toBe(0.1286);
  });

  it('stock in without a price keeps the cost', () => {
    const coke = component.productItems().find((i) => i.name === 'Coke (can)')!;
    component.openStockIn(coke);
    component.stockInForm.patchValue({ quantity: 24 });
    component.saveStockIn();
    http
      .expectOne(`${API}/stock/stock-in`)
      .flush(
        change('product', coke.id, 'stock_in', 24, coke.stockQty + 24, null, 'stock_in', null, 12),
      );

    expect(component.movements()[0].unitCost).toBeUndefined();
    expect(component.boughtIn().find((i) => i.id === coke.id)!.costPrice).toBe(12);
  });

  it('shows the bulk price under Cost per Unit', async () => {
    component.addIngredient();
    await fixture.whenStable();
    expect(el().querySelector('#ingCostHint')?.textContent).toContain(
      'a 1 kg pack for ฿120 is 0.12',
    );

    component.ingredientForm.patchValue({ unit: 'ml', costPerUnit: 0.05 });
    await fixture.whenStable();
    expect(el().querySelector('#ingCostHint')?.textContent).toContain('= ฿50.00 per L');
  });
});
