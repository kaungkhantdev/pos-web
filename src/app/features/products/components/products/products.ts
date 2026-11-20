import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  FormControl,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import {
  CATEGORY_OPTIONS,
  INGREDIENT_OPTIONS,
  MAX_IMAGE_BYTES,
  MODIFIERS,
  PRODUCTS,
  STATION_OPTIONS,
  STOCK_BADGE,
  stockLevel,
} from '../../data/products.mock';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { Modifier, Product, RecipeLine } from '../../data/product.model';

type Tab = 'items' | 'modifiers';
type StatusFilter = 'all' | 'available' | 'unavailable' | 'low';
type RecipeRow = FormGroup<{
  ingredientId: FormControl<number | null>;
  qty: FormControl<number | null>;
}>;

const PAGE_SIZE = 10;

export interface CostSummary {
  /** cost of one: the typed cost (bought-in) or recipe amounts x ingredient cost; null = nothing to go on */
  cost: number | null;
  /** price − cost; null until both are known */
  profit: number | null;
  /** profit as a share of the price, 0–100 */
  margin: number | null;
  /** recipe lines whose ingredient has no cost yet */
  missing: number;
}

/** cost and margin of one item, from the form values */
export function costSummary(
  price: number | null,
  cost: number | null,
  missing = 0,
): CostSummary {
  // 4 decimals, like order_items.unit_cost, so 180 × 0.12 + 200 × 0.04 is 29.6, not 29.599999…
  if (cost != null) cost = Math.round(cost * 10000) / 10000;
  if (cost == null || price == null || price <= 0) return { cost, profit: null, margin: null, missing };
  const profit = Math.round((price - cost) * 10000) / 10000;
  return { cost, profit, margin: Math.round((profit / price) * 100), missing };
}
const TONES = [
  'bg-[#00c066]/10 text-[#00994f]',
  'bg-blue-50 text-blue-500',
  'bg-amber-50 text-amber-500',
  'bg-purple-50 text-purple-500',
];

@Component({
  selector: 'app-products',
  imports: [ReactiveFormsModule, RouterLink, HeaderTools, Modal, BahtPipe],
  templateUrl: './products.html',
  host: { class: 'block' },
})
export class Products {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  categories = CATEGORY_OPTIONS;
  stations = STATION_OPTIONS;
  ingredients = INGREDIENT_OPTIONS;
  stockBadge = STOCK_BADGE;
  stockLevel = stockLevel;

  tab = signal<Tab>('items');

  products = signal<Product[]>(PRODUCTS);
  modifierList = signal<Modifier[]>(MODIFIERS);

  categoryName = computed(() => new Map(this.categories.map((c) => [c.id, c.name])));
  stationById = computed(() => new Map(this.stations.map((s) => [s.id, s])));
  ingredientById = computed(() => new Map(this.ingredients.map((i) => [i.id, i])));
  modifierById = computed(() => new Map(this.modifierList().map((m) => [m.id, m])));

  // ---------- Search, filters, paging ----------
  search = signal('');
  categoryFilter = signal<number | null>(null);
  stationFilter = signal<number | null>(null);
  status = signal<StatusFilter>('all');
  filterOpen = signal(false);
  page = signal(1);
  statusOptions: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All items' },
    { value: 'available', label: 'Available' },
    { value: 'unavailable', label: 'Unavailable' },
    { value: 'low', label: 'Low / out of stock' },
  ];

  filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const cat = this.categoryFilter();
    const station = this.stationFilter();
    const s = this.status();
    return this.products().filter(
      (p) =>
        (cat === null || p.categoryId === cat) &&
        (station === null || p.stationId === station) &&
        (s === 'all' ||
          (s === 'available' && p.available) ||
          (s === 'unavailable' && !p.available) ||
          (s === 'low' && p.trackStock && stockLevel(p.stock) !== 'ok')) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.includes(q)),
    );
  });
  pageCount = computed(() => Math.max(Math.ceil(this.filtered().length / PAGE_SIZE), 1));
  rows = computed(() => {
    const start = (Math.min(this.page(), this.pageCount()) - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });
  pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i + 1));

  onSearch(v: string) {
    this.search.set(v);
    this.page.set(1);
  }
  onCategory(v: string) {
    this.categoryFilter.set(v ? Number(v) : null);
    this.page.set(1);
  }
  onStation(v: string) {
    this.stationFilter.set(v ? Number(v) : null);
    this.page.set(1);
  }
  setStatus(v: StatusFilter) {
    this.status.set(v);
    this.filterOpen.set(false);
    this.page.set(1);
  }
  goTo(p: number) {
    this.page.set(Math.min(Math.max(p, 1), this.pageCount()));
  }

  tone(p: Product) {
    return TONES[(p.id - 1) % TONES.length];
  }

  stockText(p: Product) {
    const level = stockLevel(p.stock);
    if (level === 'out') return 'Out of stock';
    return level === 'ok' ? `${p.stock} in stock` : `${p.stock} left`;
  }

  unit(ingredientId: number | null) {
    return ingredientId === null ? '' : (this.ingredientById().get(ingredientId)?.unit ?? '');
  }

  // ---------- Quick availability toggle (86 an item) ----------
  toggleAvailable(p: Product) {
    const available = !p.available;
    // TODO: PATCH /api/products/{id}/availability
    this.products.update((list) => list.map((x) => (x.id === p.id ? { ...x, available } : x)));
    available
      ? this.toast.success('Back on the menu', `${p.name} is available again.`)
      : this.toast.warning('Marked unavailable', `${p.name} is hidden from the POS menu.`);
  }

  // ---------- Create / edit item ----------
  formOpen = signal(false);
  editing = signal<Product | null>(null);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    sku: ['', Validators.pattern(/^[A-Za-z0-9-]{3,20}$/)],
    barcode: ['', Validators.pattern(/^\d{8,14}$/)],
    categoryId: this.fb.control<number | null>(null, Validators.required),
    stationId: this.fb.control<number | null>(null, Validators.required),
    price: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    trackStock: [false],
    stock: this.fb.control<number | null>(0, [
      Validators.required,
      Validators.min(0),
      Validators.pattern(/^\d+$/),
    ]),
    /** bought-in only; made items get their cost from the recipe */
    costPrice: this.fb.control<number | null>(null, Validators.min(0)),
    recipe: this.fb.array<RecipeRow>([]),
    available: [true],
  });

  get recipeRows() {
    return this.form.controls.recipe;
  }

  /** mirrors the Track stock switch so the template can show recipe or stock */
  trackStock = signal(false);

  private formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** live "Cost each … · Profit … · margin" under the stock / recipe part of the form */
  cost = computed(() => {
    const v = this.formValue();
    const price = v.price ?? null;
    if (v.trackStock) return costSummary(price, v.costPrice ?? null);
    const byId = new Map(this.ingredients.map((i) => [i.id, i.costPerUnit]));
    let total = 0;
    let lines = 0;
    let missing = 0;
    for (const r of v.recipe ?? []) {
      if (r.ingredientId == null || !r.qty || r.qty <= 0) continue;
      const unitCost = byId.get(r.ingredientId) ?? 0;
      if (!unitCost) missing++;
      total += r.qty * unitCost;
      lines++;
    }
    return costSummary(price, lines ? total : null, missing);
  });

  constructor() {
    this.form.controls.trackStock.valueChanges.subscribe((on) => this.trackStock.set(on));
  }

  invalid(c: AbstractControl) {
    return c.invalid && c.touched;
  }

  private recipeRow(line?: RecipeLine): RecipeRow {
    return this.fb.group({
      ingredientId: this.fb.control<number | null>(line?.ingredientId ?? null, Validators.required),
      qty: this.fb.control<number | null>(line?.qty ?? null, [
        Validators.required,
        Validators.min(0.01),
      ]),
    });
  }

  addRecipeRow() {
    this.recipeRows.push(this.recipeRow());
  }

  removeRecipeRow(i: number) {
    this.recipeRows.removeAt(i);
  }

  /** ingredients not already used in another recipe row */
  ingredientChoices(i: number) {
    const taken = new Set(
      this.recipeRows.controls.filter((_, j) => j !== i).map((r) => r.controls.ingredientId.value),
    );
    return this.ingredients.filter((x) => !taken.has(x.id));
  }

  openCreate() {
    this.editing.set(null);
    this.form.reset({
      name: '',
      sku: '',
      barcode: '',
      categoryId: this.categoryFilter(),
      stationId: this.stationFilter() ?? this.stations[0].id,
      price: null,
      trackStock: false,
      stock: 0,
      costPrice: null,
      available: true,
    });
    this.setRecipe([]);
    this.resetExtras([], null);
    this.formOpen.set(true);
  }

  openEdit(p: Product) {
    this.editing.set(p);
    this.form.reset({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      categoryId: p.categoryId,
      stationId: p.stationId,
      price: p.price,
      trackStock: p.trackStock,
      stock: p.stock,
      costPrice: p.costPrice,
      available: p.available,
    });
    this.setRecipe(p.recipe);
    this.resetExtras(p.modifierIds, p.image);
    this.formOpen.set(true);
  }

  private setRecipe(lines: RecipeLine[]) {
    this.recipeRows.clear();
    // a new item starts with one empty row to fill in
    for (const line of lines.length ? lines : [undefined])
      this.recipeRows.push(this.recipeRow(line));
  }

  private resetExtras(modifierIds: number[], image: string | null) {
    this.selectedMods.set([...modifierIds]);
    this.imagePreview.set(image);
    this.imageFile = null;
  }

  save() {
    const raw = this.form.getRawValue();
    // only the part that applies counts: recipe for made items, stock for bought-in ones
    const recipeLines = raw.recipe.filter((r) => r.ingredientId !== null || r.qty !== null);
    const recipeBad =
      !raw.trackStock &&
      this.recipeRows.controls.some(
        (r) => (r.value.ingredientId !== null || r.value.qty !== null) && r.invalid,
      );
    const stockBad =
      raw.trackStock &&
      ((!this.editing() && this.form.controls.stock.invalid) || this.form.controls.costPrice.invalid);
    const rest = ['name', 'sku', 'barcode', 'categoryId', 'stationId', 'price'] as const;

    if (rest.some((k) => this.form.controls[k].invalid) || recipeBad || stockBad) {
      this.form.markAllAsTouched();
      return;
    }

    const current = this.editing();
    const value = {
      name: raw.name.trim(),
      sku: raw.sku.trim().toUpperCase(),
      barcode: raw.barcode.trim(),
      categoryId: raw.categoryId!,
      stationId: raw.stationId!,
      price: raw.price!,
      trackStock: raw.trackStock,
      // stock only changes through Stock In / Adjust once the item exists
      stock: raw.trackStock ? (current?.trackStock ? current.stock : (raw.stock ?? 0)) : 0,
      costPrice: raw.trackStock ? raw.costPrice : null,
      recipe: raw.trackStock
        ? []
        : recipeLines.map((r) => ({ ingredientId: r.ingredientId!, qty: r.qty! })),
      available: raw.available,
      modifierIds: this.selectedMods(),
      image: this.imagePreview(),
    };

    const others = this.products().filter((p) => p.id !== current?.id);
    let clash = false;
    if (value.sku && others.some((p) => p.sku === value.sku)) {
      this.form.controls.sku.setErrors({ duplicate: true });
      clash = true;
    }
    if (value.barcode && others.some((p) => p.barcode === value.barcode)) {
      this.form.controls.barcode.setErrors({ duplicate: true });
      clash = true;
    }
    if (clash) return;

    if (current) {
      // TODO: PUT /api/products/{id} (multipart when imageFile is set)
      this.products.update((list) =>
        list.map((p) => (p.id === current.id ? { ...p, ...value } : p)),
      );
      this.toast.success('Changes saved', 'The item has been updated.');
    } else {
      // TODO: POST /api/products (multipart with imageFile)
      const id = Math.max(0, ...this.products().map((p) => p.id)) + 1;
      this.products.update((list) => [{ id, ...value }, ...list]);
      this.page.set(1);
      this.toast.success('Item created', 'The new item is now on the menu.');
    }
    this.formOpen.set(false);
  }

  // ---------- Photo ----------
  imagePreview = signal<string | null>(null);
  imageFile: File | null = null;

  onImage(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // allow picking the same file again
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      this.toast.error('Wrong file type', 'Use a PNG or JPG image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      this.toast.error('Image too large', 'Choose a photo up to 2 MB.');
      return;
    }
    this.imageFile = file;
    const reader = new FileReader();
    reader.onload = () => this.imagePreview.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  removeImage() {
    this.imageFile = null;
    this.imagePreview.set(null);
  }

  // ---------- Modifiers offered on this item ----------
  selectedMods = signal<number[]>([]);
  modChoices = computed(() => {
    const picked = new Set(this.selectedMods());
    return this.modifierList().filter((m) => !picked.has(m.id));
  });

  addSelectedMod(v: string) {
    const id = Number(v);
    if (id && !this.selectedMods().includes(id)) this.selectedMods.update((l) => [...l, id]);
  }

  removeSelectedMod(id: number) {
    this.selectedMods.update((list) => list.filter((x) => x !== id));
  }

  // ---------- Delete item ----------
  async remove(p: Product) {
    const ok = await this.confirm.ask({
      title: 'Delete menu item?',
      message: `Are you sure you want to delete ${p.name}? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    // TODO: DELETE /api/products/{id}
    this.products.update((list) => list.filter((x) => x.id !== p.id));
    this.toast.success('Item deleted', `${p.name} has been removed from the menu.`);
  }

  // =================== Modifiers tab ===================
  modSearch = signal('');
  modRows = computed(() => {
    const q = this.modSearch().trim().toLowerCase();
    return this.modifierList().filter((m) => !q || m.name.toLowerCase().includes(q));
  });

  /** how many menu items offer this modifier */
  modUsage = computed(() => {
    const counts = new Map<number, number>();
    for (const p of this.products())
      for (const id of p.modifierIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  });

  toggleModifier(m: Modifier) {
    const available = !m.available;
    // TODO: PATCH /api/modifiers/{id}/availability
    this.modifierList.update((list) => list.map((x) => (x.id === m.id ? { ...x, available } : x)));
    available
      ? this.toast.success('Modifier available', `${m.name} can be added to orders again.`)
      : this.toast.warning('Modifier unavailable', `${m.name} is hidden on the POS.`);
  }

  modFormOpen = signal(false);
  editingMod = signal<Modifier | null>(null);

  modForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(40)]],
    priceDelta: this.fb.control<number | null>(0, [Validators.required, Validators.min(0)]),
    ingredientId: this.fb.control<number | null>(null),
    ingredientQty: this.fb.control<number | null>({ value: null, disabled: true }, [
      Validators.required,
      Validators.min(0.01),
    ]),
    available: [true],
  });

  /** the amount only applies when the modifier uses an inventory */
  modIngredient = signal<number | null>(null);

  private syncModQty(id: number | null) {
    this.modIngredient.set(id);
    const qty = this.modForm.controls.ingredientQty;
    if (id === null) {
      qty.setValue(null);
      qty.disable();
    } else {
      qty.enable();
    }
  }

  onModIngredient() {
    this.syncModQty(this.modForm.controls.ingredientId.value);
  }

  openModCreate() {
    this.editingMod.set(null);
    this.modForm.reset({
      name: '',
      priceDelta: 0,
      ingredientId: null,
      ingredientQty: null,
      available: true,
    });
    this.syncModQty(null);
    this.modFormOpen.set(true);
  }

  openModEdit(m: Modifier) {
    this.editingMod.set(m);
    this.modForm.reset({
      name: m.name,
      priceDelta: m.priceDelta,
      ingredientId: m.ingredientId,
      ingredientQty: m.ingredientQty,
      available: m.available,
    });
    this.syncModQty(m.ingredientId);
    this.modFormOpen.set(true);
  }

  saveModifier() {
    if (this.modForm.invalid) {
      this.modForm.markAllAsTouched();
      return;
    }
    const raw = this.modForm.getRawValue();
    const value = {
      name: raw.name.trim(),
      priceDelta: raw.priceDelta!,
      ingredientId: raw.ingredientId,
      ingredientQty: raw.ingredientId === null ? null : raw.ingredientQty,
      available: raw.available,
    };
    const current = this.editingMod();
    const others = this.modifierList().filter((m) => m.id !== current?.id);
    if (others.some((m) => m.name.toLowerCase() === value.name.toLowerCase())) {
      this.modForm.controls.name.setErrors({ duplicate: true });
      return;
    }

    if (current) {
      // TODO: PUT /api/modifiers/{id}
      this.modifierList.update((list) =>
        list.map((m) => (m.id === current.id ? { ...m, ...value } : m)),
      );
      this.toast.success('Changes saved', `${value.name} has been updated.`);
    } else {
      // TODO: POST /api/modifiers
      const id = Math.max(0, ...this.modifierList().map((m) => m.id)) + 1;
      this.modifierList.update((list) => [...list, { id, ...value }]);
      this.toast.success('Modifier created', `${value.name} can now be added to menu items.`);
    }
    this.modFormOpen.set(false);
  }

  async removeModifier(m: Modifier) {
    const used = this.modUsage().get(m.id) ?? 0;
    const ok = await this.confirm.ask({
      title: 'Delete modifier?',
      message: used
        ? `${m.name} is offered on ${used} menu item${used > 1 ? 's' : ''}. It will be removed from them. This action cannot be undone.`
        : `Are you sure you want to delete ${m.name}? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    // TODO: DELETE /api/modifiers/{id}
    this.modifierList.update((list) => list.filter((x) => x.id !== m.id));
    this.products.update((list) =>
      list.map((p) =>
        p.modifierIds.includes(m.id)
          ? { ...p, modifierIds: p.modifierIds.filter((id) => id !== m.id) }
          : p,
      ),
    );
    this.toast.success('Modifier deleted', `${m.name} has been removed.`);
  }
}
