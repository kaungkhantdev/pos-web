import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { costSummary, Products } from './products';
import { StoreService } from '../../../../core/store/store.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { Category } from '../../../categories/data/category.modal';
import { Station } from '../../../store/data/stations.model';
import { Ingredient } from '../../../inventory/data/inventory.modal';
import { Modifier, Product } from '../../data/product.model';

const API = '/api/v1';

// ---------- fixtures ----------
const CATEGORIES: Category[] = [
  {
    id: 1,
    name: 'Main Course',
    description: null,
    isActive: true,
    itemCount: 2,
    sortOrder: 1,
    createdAt: '2026-01-12',
  },
  {
    id: 2,
    name: 'Drinks',
    description: null,
    isActive: true,
    itemCount: 1,
    sortOrder: 2,
    createdAt: '2026-01-05',
  },
];

const STATIONS: Station[] = [
  { id: 1, name: 'Kitchen', type: 'kitchen', printerId: null },
  { id: 2, name: 'Bar', type: 'bar', printerId: null },
];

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
];

const MODIFIERS: Modifier[] = [
  {
    id: 1,
    storeId: 1,
    storeName: 'Main Store',
    ingredientId: null,
    ingredientName: null,
    name: 'Extra spicy',
    priceDelta: 0,
    ingredientQty: null,
    isAvailable: true,
  },
  {
    id: 2,
    storeId: 1,
    storeName: 'Main Store',
    ingredientId: null,
    ingredientName: null,
    name: 'Extra cheese',
    priceDelta: 20,
    ingredientQty: null,
    isAvailable: false,
  },
];

const product = (p: Partial<Product> & Pick<Product, 'id' | 'name'>): Product => ({
  storeId: 1,
  storeName: 'Main Store',
  categoryId: 1,
  categoryName: 'Main Course',
  stationId: 1,
  stationName: 'Kitchen',
  sku: null,
  barcode: null,
  description: null,
  price: 120,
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
    name: 'Chicken Rice Set',
    recipe: [
      {
        ingredientId: 1,
        ingredientName: 'Chicken Breast',
        unit: 'g',
        qty: 180,
        costPerUnit: 0.12,
        lineCost: 21.6,
      },
      {
        ingredientId: 6,
        ingredientName: 'Jasmine Rice',
        unit: 'g',
        qty: 200,
        costPerUnit: 0.04,
        lineCost: 8,
      },
    ],
    modifiers: [{ id: 1, name: 'Extra spicy', priceDelta: 0, isAvailable: true }],
  }),
  product({
    id: 2,
    name: 'Pad Thai',
    recipe: [
      {
        ingredientId: 8,
        ingredientName: 'Rice Noodles',
        unit: 'g',
        qty: 150,
        costPerUnit: 0.05,
        lineCost: 7.5,
      },
    ],
  }),
  product({
    id: 3,
    name: 'Bottled Water',
    categoryId: 2,
    categoryName: 'Drinks',
    stationId: 2,
    stationName: 'Bar',
    price: 20,
    costPrice: 7,
    unitCost: 7,
    trackStock: true,
    stockQty: 4,
  }),
];

const isList = (r: HttpRequest<unknown>) => r.method === 'GET' && r.url === `${API}/product`;
/** the API's paged response: items in data, page numbers in meta.pagination */
const pageOf = (items: Product[]) => ({
  data: items,
  meta: { pagination: { page: 0, size: 20, totalElements: items.length, totalPages: 1 } },
});

describe('Products', () => {
  let component: Products;
  let fixture: ComponentFixture<Products>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const find = (name: string) => PRODUCTS.find((p) => p.name === name)!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Products],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);

    // the AppShell's storeResolver normally does this
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });

    fixture = TestBed.createComponent(Products);
    component = fixture.componentInstance;
    http.expectOne(`${API}/category/options?storeId=1`).flush({ data: CATEGORIES });
    http.expectOne(`${API}/station/options?storeId=1`).flush({ data: STATIONS });
    http.expectOne(`${API}/ingredient/options?storeId=1`).flush({ data: INGREDIENTS });
    http.expectOne(`${API}/modifier?storeId=1`).flush({ data: MODIFIERS });
    TestBed.tick(); // starts the product list request
    http.expectOne(isList).flush(pageOf(PRODUCTS));
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('asks the API for the first page, sorted by name', () => {
    component.list.reload();
    TestBed.tick();
    const req = http.expectOne(isList);
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('20');
    expect(req.request.params.get('sort')).toBe('name');
    expect(req.request.params.get('storeId')).toBe('1');
    req.flush(pageOf(PRODUCTS));
  });

  it('switches between the Menu Items and Modifiers tabs', async () => {
    expect(el().querySelector('#panelItems')).not.toBeNull();
    expect(el().querySelector('#panelModifiers')).toBeNull();

    el().querySelector<HTMLButtonElement>('#tabModifiers')!.click();
    await fixture.whenStable();

    expect(el().querySelector('#panelItems')).toBeNull();
    expect(el().querySelector('#panelModifiers')?.textContent).toContain('Extra spicy');
    expect(el().querySelector('.page-head button')?.textContent).toContain('Add Modifier');
  });

  it('shows the station and recipe or stock for each item', () => {
    const rows = [...el().querySelectorAll('#panelItems tbody tr')];
    const padThai = rows.find((r) => r.textContent?.includes('Pad Thai'))!;
    expect(padThai.textContent).toContain('Kitchen');
    expect(padThai.textContent).toContain('Recipe · 1 ingredient');

    const water = rows.find((r) => r.textContent?.includes('Bottled Water'))!;
    expect(water.textContent).toContain('Bar');
    expect(water.textContent).toContain('4 left');
  });

  it('adds and removes recipe rows', () => {
    component.openCreate();
    expect(component.recipeRows.length).toBe(1); // starts with one empty row

    component.addRecipeRow();
    expect(component.recipeRows.length).toBe(2);

    component.removeRecipeRow(0);
    expect(component.recipeRows.length).toBe(1);
  });

  it('fills the recipe and modifiers when editing a made-to-order item', () => {
    const chickenRice = find('Chicken Rice Set');
    component.openEdit(chickenRice);
    expect(component.recipeRows.length).toBe(2);
    expect(component.recipeRows.at(0).controls.qty.value).toBe(180);
    expect(component.selectedMods()).toEqual([1]);
  });

  it('shows the recipe or the stock depending on Track stock', async () => {
    component.openCreate();
    await fixture.whenStable();
    const modal = () => document.body;
    expect(modal().querySelector('[formArrayName="recipe"]')).not.toBeNull();
    expect(modal().querySelector('#pStock')).toBeNull();

    component.form.controls.trackStock.setValue(true);
    await fixture.whenStable();
    expect(modal().querySelector('[formArrayName="recipe"]')).toBeNull();
    expect(modal().querySelector('#pStock')).not.toBeNull();
  });

  it('creates a bought-in item with opening stock and no recipe', () => {
    component.openCreate();
    component.form.patchValue({
      name: 'Coke (can)',
      categoryId: CATEGORIES[1].id,
      stationId: STATIONS[1].id,
      price: 30,
      trackStock: true,
      stock: 24,
      costPrice: 12,
    });
    component.save();

    const req = http.expectOne(`${API}/product`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      name: 'Coke (can)',
      categoryId: 2,
      stationId: 2,
      price: 30,
      trackStock: true,
      openingStock: 24,
      costPrice: 12,
      recipe: [],
      storeId: 1,
    });
    req.flush({ data: product({ id: 4, name: 'Coke (can)', trackStock: true, stockQty: 24 }) });
    TestBed.tick();
    http.expectOne(isList).flush(pageOf(PRODUCTS)); // the list reloads after a save

    expect(component.formOpen()).toBe(false);
  });

  it('does not send an item without a name or price', () => {
    component.openCreate();
    component.save();
    http.expectNone(`${API}/product`);
    expect(component.formOpen()).toBe(true);
  });

  it('drops the cost per piece when an item switches to a recipe', () => {
    component.openEdit(find('Bottled Water'));
    component.form.controls.trackStock.setValue(false);
    component.recipeRows.at(0).setValue({ ingredientId: 6, qty: 100 });
    component.save();

    const req = http.expectOne(`${API}/product/3`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toMatchObject({
      trackStock: false,
      costPrice: null,
      openingStock: null,
      recipe: [{ ingredientId: 6, qty: 100 }],
    });
    req.flush({ data: find('Bottled Water') });
    TestBed.tick();
    http.expectOne(isList).flush(pageOf(PRODUCTS));
  });

  const modifier = (name: string) => component.modifierList().find((m) => m.name === name)!;

  it('saves a modifier toggle, and puts it back when the save fails', () => {
    const cheese = modifier('Extra cheese');
    expect(cheese.isAvailable).toBe(false);
    component.toggleModifier(cheese);
    expect(modifier('Extra cheese').isAvailable).toBe(true); // moves straight away

    const req = http.expectOne(`${API}/modifier/2`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      ingredientId: null,
      name: 'Extra cheese',
      priceDelta: 20,
      ingredientQty: null,
      isAvailable: true,
      storeId: 1,
    });
    req.flush({ data: { ...cheese, isAvailable: true } });
    expect(modifier('Extra cheese').isAvailable).toBe(true);

    component.toggleModifier(modifier('Extra cheese'));
    http
      .expectOne(`${API}/modifier/2`)
      .flush(
        { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', details: [] } },
        { status: 500, statusText: 'Server Error' },
      );
    expect(modifier('Extra cheese').isAvailable).toBe(true);
  });

  it('creates a modifier and lists it by name', () => {
    component.openModCreate();
    component.modForm.patchValue({ name: ' Add egg ', priceDelta: 15 });
    component.saveModifier();

    const req = http.expectOne(`${API}/modifier`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      name: 'Add egg',
      priceDelta: 15,
      ingredientId: null,
      ingredientQty: null,
      isAvailable: true,
      storeId: 1,
    });
    req.flush({
      data: { ...MODIFIERS[0], id: 3, name: 'Add egg', priceDelta: 15 },
    });

    expect(component.modFormOpen()).toBe(false);
    expect(component.modifierList().map((m) => m.name)).toEqual([
      'Add egg',
      'Extra cheese',
      'Extra spicy',
    ]);
  });

  it('does not send a modifier whose name is taken', () => {
    component.openModCreate();
    component.modForm.patchValue({ name: 'extra SPICY' });
    component.saveModifier();
    http.expectNone(`${API}/modifier`);
    expect(component.modForm.controls.name.hasError('duplicate')).toBe(true);
  });

  it('deletes a modifier after confirming', async () => {
    const spicy = modifier('Extra spicy');
    const confirm = TestBed.inject(ConfirmService);
    vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    await component.removeModifier(spicy);

    const req = http.expectOne(`${API}/modifier/1`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ data: null });
    expect(component.modifierList().some((m) => m.id === spicy.id)).toBe(false);
  });

  it('keeps a modifier the server refuses to delete', async () => {
    const spicy = modifier('Extra spicy');
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    await component.removeModifier(spicy);

    http
      .expectOne(`${API}/modifier/1`)
      .flush(
        { error: { code: 'MODIFIER_IN_USE', message: 'it is on past orders', details: [] } },
        { status: 409, statusText: 'Conflict' },
      );
    expect(component.modifierList().some((m) => m.id === spicy.id)).toBe(true);
  });

  it('works out cost and margin from the recipe', async () => {
    component.openEdit(find('Chicken Rice Set')); // 180 g × 0.12 + 200 g × 0.04 = 29.60, price 120
    await fixture.whenStable();

    expect(component.cost()).toMatchObject({ cost: 29.6, margin: 75, missing: 0 });
    expect(component.cost().profit).toBeCloseTo(90.4);
    expect(el().querySelector('[data-cost-summary]')?.textContent).toContain(
      'Profit ฿90.40 · 75% margin',
    );

    component.form.controls.price.setValue(20);
    await fixture.whenStable();
    expect(el().querySelector('[data-cost-summary]')?.textContent).toContain(
      'Loses ฿9.60 on each one',
    );
  });

  it('uses the cost per piece for bought-in items', () => {
    component.openEdit(find('Bottled Water'));
    expect(component.cost()).toMatchObject({ cost: 7, profit: 13, margin: 65 });
  });

  it('has no profit until there is a price', () => {
    expect(costSummary(null, 10)).toEqual({ cost: 10, profit: null, margin: null, missing: 0 });
  });

  it('only asks for an amount when the modifier uses an inventory', () => {
    component.openModCreate();
    expect(component.modForm.controls.ingredientQty.disabled).toBe(true);

    component.modForm.controls.ingredientId.setValue(component.ingredients()[0].id);
    component.onModIngredient();
    expect(component.modForm.controls.ingredientQty.enabled).toBe(true);
  });
});
