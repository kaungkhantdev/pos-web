import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { Products } from './products';

describe('Products', () => {
  let component: Products;
  let fixture: ComponentFixture<Products>;
  let confirm: ConfirmService;
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Products],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Products);
    component = fixture.componentInstance;
    confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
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
    expect(padThai.textContent).toContain('Recipe ·');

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

  it('fills the recipe when editing a made-to-order item', () => {
    const padThai = component.products().find((p) => p.name === 'Pad Thai')!;
    component.openEdit(padThai);
    expect(component.recipeRows.length).toBe(padThai.recipe.length);
    expect(component.recipeRows.at(0).controls.qty.value).toBe(padThai.recipe[0].qty);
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

  it('saves a bought-in item with stock and no recipe', () => {
    component.openCreate();
    component.form.patchValue({
      name: 'Coke (can)',
      categoryId: component.categories[0].id,
      price: 30,
      trackStock: true,
      stock: 24,
    });
    component.save();

    const saved = component.products().find((p) => p.name === 'Coke (can)')!;
    expect(saved.trackStock).toBe(true);
    expect(saved.stock).toBe(24);
    expect(saved.recipe).toEqual([]);
  });

  it('toggles a modifier on and off', () => {
    const cheese = component.modifierList().find((m) => m.name === 'Extra cheese')!;
    expect(cheese.available).toBe(false);
    component.toggleModifier(cheese);
    expect(component.modifierList().find((m) => m.id === cheese.id)!.available).toBe(true);
  });

  it('deletes a modifier after confirming, and removes it from items', async () => {
    const spicy = component.modifierList().find((m) => m.name === 'Extra spicy')!;
    const done = component.removeModifier(spicy);
    expect(confirm.current()?.title).toBe('Delete modifier?');
    confirm.done(true);
    await done;

    expect(component.modifierList().some((m) => m.id === spicy.id)).toBe(false);
    expect(component.products().some((p) => p.modifierIds.includes(spicy.id))).toBe(false);
  });

  it('keeps the modifier when the delete is dismissed', async () => {
    const egg = component.modifierList().find((m) => m.name === 'Add egg')!;
    const done = component.removeModifier(egg);
    confirm.done(false);
    await done;
    expect(component.modifierList().some((m) => m.id === egg.id)).toBe(true);
  });

  it('works out cost and margin from the recipe', async () => {
    const chickenRice = component.products().find((p) => p.name === 'Chicken Rice Set')!;
    component.openEdit(chickenRice); // 180 g chicken × 0.12 + 200 g rice × 0.04 = 29.60, price 120
    await fixture.whenStable();

    expect(component.cost()).toMatchObject({ cost: 29.6, margin: 75, missing: 0 });
    expect(component.cost().profit).toBeCloseTo(90.4);
    expect(el().querySelector('[data-cost-summary]')?.textContent).toContain('Profit ฿90.40 · 75% margin');

    component.form.controls.price.setValue(20);
    await fixture.whenStable();
    expect(el().querySelector('[data-cost-summary]')?.textContent).toContain('Loses ฿9.60 on each one');
  });

  it('uses the cost per piece for bought-in items, and keeps it on save', () => {
    const water = component.products().find((p) => p.name === 'Bottled Water')!;
    component.openEdit(water);
    expect(component.cost()).toMatchObject({ cost: 7, profit: 13, margin: 65 });

    component.form.controls.costPrice.setValue(8);
    component.save();
    expect(component.products().find((p) => p.id === water.id)!.costPrice).toBe(8);
  });

  it('drops the cost per piece when an item switches to a recipe', () => {
    const water = component.products().find((p) => p.name === 'Bottled Water')!;
    component.openEdit(water);
    component.form.controls.trackStock.setValue(false);
    component.save();
    expect(component.products().find((p) => p.id === water.id)!.costPrice).toBeNull();
  });

  it('only asks for an amount when the modifier uses an inventory', () => {
    component.openModCreate();
    expect(component.modForm.controls.ingredientQty.disabled).toBe(true);

    component.modForm.controls.ingredientId.setValue(component.ingredients[0].id);
    component.onModIngredient();
    expect(component.modForm.controls.ingredientQty.enabled).toBe(true);
  });
});
