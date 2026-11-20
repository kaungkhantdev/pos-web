import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Inventory, stockInCost, stockStatus } from './inventory';
import { StoreService } from '../../../../core/store/store.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ToastService } from '../../../../core/notify/toast.service';
import { INGREDIENTS } from '../../data/inventory.mock';
import { InventoryService } from '../../data/inventory.service';
import { Ingredient, IngredientResponse } from '../../data/inventory.modal';

const API = '/api/v1';
const toResponse = (i: Ingredient): IngredientResponse => ({
  id: i.id,
  storeId: 1,
  storeName: 'Test Store',
  name: i.name,
  sku: i.sku,
  unit: i.unit,
  reorderLevel: i.reorderLevel,
  costPerUnit: i.costPerUnit,
  stockQty: i.onHand,
});

describe('Inventory', () => {
  let component: Inventory;
  let fixture: ComponentFixture<Inventory>;
  let http: HttpTestingController;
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
    await fixture.whenStable();

    http
      .expectOne((r) => r.method === 'GET' && r.url === `${API}/ingredients` && r.params.get('storeId') === '1')
      .flush({ data: INGREDIENTS.map(toResponse) });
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

    expect(component.boughtIn().find((i) => i.id === coke.id)!.onHand).toBe(coke.onHand + 24);
    const m = component.movements()[0];
    expect(component.movements().length).toBe(before + 1);
    expect(m).toMatchObject({
      itemKind: 'product',
      itemId: coke.id,
      type: 'stock_in',
      change: 24,
      balance: coke.onHand + 24,
      note: 'Supplier delivery',
    });
    // ingredients untouched
    expect(component.ingredients()).toBe(ingredientsBefore);
  });

  it('adjust records the difference with the reason', () => {
    const eggs = component.ingredientItems().find((i) => i.name === 'Eggs')!;
    component.openAdjust(eggs);
    component.adjustForm.patchValue({ quantity: eggs.onHand - 6, reason: 'damaged' });
    component.saveAdjust();

    expect(component.ingredients().find((i) => i.id === eggs.id)!.onHand).toBe(eggs.onHand - 6);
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
    expect(component.lowStock()[0].onHand).toBe(0);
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

    const req = http.expectOne(`${API}/ingredients`);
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
    req.flush({
      data: toResponse({ id: 99, name: 'Oat Milk', sku: 'SKU-0300', unit: 'ml', onHand: 5000, reorderLevel: 2000, costPerUnit: 0.08 }),
    });
    await fixture.whenStable();

    expect(component.ingredientOpen()).toBe(false);
    expect(component.ingredients().find((i) => i.id === 99)?.onHand).toBe(5000);
    expect(rowNames()).toContain('Oat Milk');
  });

  it('does not send an invalid ingredient', () => {
    component.addIngredient();
    component.saveIngredient();
    expect(component.ingredientOpen()).toBe(true);
    http.expectNone(`${API}/ingredients`);
  });

  it('edits ingredient details without sending stock', () => {
    const eggs = component.ingredientItems().find((i) => i.name === 'Eggs')!;
    component.editIngredient(eggs);
    expect(component.ingredientForm.controls.openingStock.disabled).toBe(true);
    component.ingredientForm.patchValue({ name: 'Free-range Eggs', reorderLevel: 40 });
    component.saveIngredient();

    const req = http.expectOne(`${API}/ingredients/${eggs.id}`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      name: 'Free-range Eggs',
      sku: eggs.sku,
      unit: 'pcs',
      reorderLevel: 40,
      costPerUnit: eggs.cost,
    });
    req.flush({ data: { ...toResponse(INGREDIENTS.find((i) => i.id === eggs.id)!), name: 'Free-range Eggs', reorderLevel: 40 } });

    const updated = component.ingredients().find((i) => i.id === eggs.id)!;
    expect(updated.name).toBe('Free-range Eggs');
    expect(updated.onHand).toBe(eggs.onHand);
  });

  it('keeps an ingredient the server refuses to delete', async () => {
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    const eggs = component.ingredientItems().find((i) => i.name === 'Eggs')!;

    await component.removeIngredient(eggs);
    http
      .expectOne(`${API}/ingredients/${eggs.id}`)
      .flush(
        { error: { code: 'INGREDIENT_IN_USE', message: 'it is used in a product recipe', details: [] } },
        { status: 409, statusText: 'Conflict' },
      );

    expect(error).toHaveBeenCalled();
    expect(component.ingredients().some((i) => i.id === eggs.id)).toBe(true);
  });

  it('deletes an ingredient once confirmed', async () => {
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    const chili = component.ingredientItems().find((i) => i.name === 'Thai Chili')!;

    await component.removeIngredient(chili);
    const req = http.expectOne(`${API}/ingredients/${chili.id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ data: null });

    expect(component.ingredients().some((i) => i.id === chili.id)).toBe(false);
  });

  it('every ingredient uses an ERD unit', () => {
    expect(component.ingredients().every((i) => ['g', 'ml', 'pcs'].includes(i.unit))).toBe(true);
  });

  it('shows the cost per unit, and "Not set" when there is none', async () => {
    const rice = el().querySelectorAll('[role=tabpanel] tbody tr');
    const row = [...rice].find((r) => r.textContent!.includes('Jasmine Rice'))!;
    expect(row.textContent).toContain('฿0.04');

    TestBed.inject(InventoryService).setCost(INGREDIENTS[0].id, 0);
    await fixture.whenStable();
    const chicken = [...el().querySelectorAll('[role=tabpanel] tbody tr')].find((r) => r.textContent!.includes('Chicken Breast'))!;
    expect(chicken.textContent).toContain('Not set');
  });

  it('works out the cost per unit from the bill total on Stock In', () => {
    const chicken = component.ingredientItems().find((i) => i.name === 'Chicken Breast')!; // 800 g at ฿0.12
    expect(stockInCost(chicken, null, null)!.text).toContain('keep the current cost of ฿0.12 per g');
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
    expect(el().querySelector('#inPaidHint')?.textContent).toContain('Average cost becomes ฿0.1286 per g');

    component.saveStockIn();

    expect(component.movements()[0]).toMatchObject({ type: 'stock_in', change: 5000, unitCost: 0.13 });
    expect(component.ingredients().find((i) => i.id === chicken.id)!.costPerUnit).toBe(0.1286);
  });

  it('stock in without a price keeps the cost', () => {
    const coke = component.productItems().find((i) => i.name === 'Coke (can)')!;
    component.openStockIn(coke);
    component.stockInForm.patchValue({ quantity: 24 });
    component.saveStockIn();

    expect(component.movements()[0].unitCost).toBeUndefined();
    expect(component.boughtIn().find((i) => i.id === coke.id)!.costPrice).toBe(12);
  });

  it('shows the bulk price under Cost per Unit', async () => {
    component.addIngredient();
    await fixture.whenStable();
    expect(el().querySelector('#ingCostHint')?.textContent).toContain('a 1 kg pack for ฿120 is 0.12');

    component.ingredientForm.patchValue({ unit: 'ml', costPerUnit: 0.05 });
    await fixture.whenStable();
    expect(el().querySelector('#ingCostHint')?.textContent).toContain('= ฿50.00 per L');
  });
});
