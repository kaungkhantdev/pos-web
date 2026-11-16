import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Inventory, stockStatus } from './inventory';

describe('Inventory', () => {
  let component: Inventory;
  let fixture: ComponentFixture<Inventory>;
  const el = () => fixture.nativeElement as HTMLElement;
  const rowNames = () =>
    [...el().querySelectorAll('[role=tabpanel] tbody tr td:first-child')].map((td) =>
      td.textContent!.trim(),
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Inventory],
    }).compileComponents();

    fixture = TestBed.createComponent(Inventory);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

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

  it('every ingredient uses an ERD unit', () => {
    expect(component.ingredients().every((i) => ['g', 'ml', 'pcs'].includes(i.unit))).toBe(true);
  });
});
