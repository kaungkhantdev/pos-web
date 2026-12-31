import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { errorMessage } from '../../../../core/api/error-messages';
import { Pagination } from '../../../../core/api/api.types';
import { InventoryService, StockChange } from '../../data/inventory.service';
import {
  ADJUST_REASONS,
  AdjustReason,
  BoughtInItem,
  Ingredient,
  ITEM_KINDS,
  ItemKind,
  Movement,
  MOVEMENT_TYPES,
  MovementType,
  STOCK_STATUS,
  StockItem,
  StockStatus,
  StockUnit,
} from '../../data/inventory.modal';

type Tab = 'stock' | 'movements' | 'lowstock';

/** Movement History shows the newest ones */
const MOVEMENTS_SHOWN = 100;
type KindFilter = 'all' | ItemKind;

/** picker value, e.g. "ingredient:3" or "product:101" */
export const itemKey = (i: { kind: ItemKind; id: number }) => `${i.kind}:${i.id}`;

export function stockStatus(i: { stockQty: number; reorderLevel: number }): StockStatus {
  if (i.stockQty <= 0) return 'out';
  return i.stockQty <= i.reorderLevel ? 'low' : 'ok';
}

const fromIngredient = (i: Ingredient): StockItem => ({
  kind: 'ingredient',
  ...i,
  cost: i.costPerUnit,
});
const fromBoughtIn = (p: BoughtInItem): StockItem => ({
  kind: 'product',
  unit: 'pcs',
  ...p,
  cost: p.costPrice,
});

/** unit costs can be small (฿0.12 per g), so up to 4 decimals */
export const baht = (n: number, maxDecimals = 4) =>
  '฿' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: maxDecimals });
const perUnit = (unit: StockUnit) => (unit === 'pcs' ? ' per piece' : ` per ${unit}`);
const BULK: Partial<Record<StockUnit, string>> = { g: 'kg', ml: 'L' };

export interface StockInCost {
  text: string;
  /** the price looks like a typo (less than half or over twice the current cost) */
  warn: boolean;
  /** price paid per unit on this delivery */
  unitCost?: number;
  /** running average once this delivery is in */
  newCost?: number;
}

/** what a Stock In with a price does to the item's cost per unit */
export function stockInCost(
  item: StockItem | undefined,
  qty: number | null,
  paid: number | null,
): StockInCost | null {
  if (!item) return null;
  const per = perUnit(item.unit);
  const now = item.cost ?? 0;
  if (paid == null) {
    return {
      warn: false,
      text:
        now > 0
          ? `Leave empty to keep the current cost of ${baht(now)}${per}.`
          : 'Add what you paid so recipe costs and profit stay right.',
    };
  }
  if (!qty || qty <= 0)
    return { warn: false, text: `Enter the quantity to work out the cost${per}.` };

  // 4 decimals, like ingredients.cost_per_unit and stock_movements.unit_cost
  const round4 = (n: number) => Math.round(n * 10000) / 10000;
  const unitCost = round4(paid / qty);
  const inStock = Math.max(0, item.stockQty);
  // stock already on hand keeps its old cost, the new delivery adds its own
  const newCost = round4(
    inStock > 0 && now > 0 ? (inStock * now + qty * (paid / qty)) / (inStock + qty) : paid / qty,
  );
  if (now > 0 && (unitCost > now * 2 || unitCost < now / 2)) {
    return {
      warn: true,
      unitCost,
      newCost,
      text:
        `${baht(unitCost)}${per} is ${unitCost > now ? 'far more' : 'far less'} than the usual ${baht(now)}. ` +
        `Check the quantity is in ${item.unit} and the total is for this delivery only.`,
    };
  }
  return {
    warn: false,
    unitCost,
    newCost,
    text:
      `${baht(unitCost)}${per} on this delivery. ` +
      (now > 0 && inStock > 0
        ? `Average cost becomes ${baht(newCost)}${per} (now ${baht(now)}).`
        : `Cost becomes ${baht(newCost)}${per}.`),
  };
}

@Component({
  selector: 'app-inventory',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, DecimalPipe, HeaderTools, Modal],
  styleUrl: './inventory.css',
  templateUrl: './inventory.html',
  host: { class: 'block' },
})
export class Inventory implements OnInit {
  private fb = inject(FormBuilder).nonNullable;
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private inventory = inject(InventoryService);

  types = MOVEMENT_TYPES;
  kinds = ITEM_KINDS;
  statuses = STOCK_STATUS;
  reasons = ADJUST_REASONS;
  stockStatus = stockStatus;
  itemKey = itemKey;
  baht = baht;
  abs = Math.abs;

  /** one page of ingredients from GET /api/v1/ingredients */
  readonly pageSize = 20;
  ingredients = signal<Ingredient[]>([]);
  pagination = signal<Pagination | null>(null);
  loading = signal(false);
  loadFailed = signal(false);
  /** GET /api/v1/stock/bought-in */
  boughtIn = signal<BoughtInItem[]>([]);
  /** GET /api/v1/stock/movements: the newest ones */
  movements = signal<Movement[]>([]);
  /** Stock In / Adjust waiting for pos-api */
  savingStock = signal(false);

  tab = signal<Tab>('stock');
  tabs: { key: Tab; label: string }[] = [
    { key: 'stock', label: 'Stock' },
    { key: 'movements', label: 'Movement History' },
    { key: 'lowstock', label: 'Low Stock' },
  ];

  /** which list the Stock tab shows */
  stockKind = signal<ItemKind>('ingredient');
  kindOptions: { value: ItemKind; label: string }[] = [
    { value: 'ingredient', label: 'Ingredients' },
    { value: 'product', label: 'Bought-in items' },
  ];

  movementFilter = signal<KindFilter>('all');
  movementFilters: { value: KindFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'ingredient', label: 'Ingredients' },
    { value: 'product', label: 'Bought-in items' },
  ];

  ngOnInit() {
    this.loadIngredients(0);
    this.loadStock();
  }

  /** bought-in items and the movement history */
  loadStock() {
    this.inventory.boughtIn().subscribe({
      next: (items) => this.boughtIn.set(items),
      error: (e) => this.toast.error("Couldn't load bought-in items", errorMessage(e)),
    });
    this.inventory.movements({ page: 0, size: MOVEMENTS_SHOWN }).subscribe({
      next: ({ items }) => this.movements.set(items),
      error: (e) => this.toast.error("Couldn't load the movement history", errorMessage(e)),
    });
  }

  /** loads one page of ingredients; with no page given, reloads the current one */
  loadIngredients(page = this.pagination()?.page ?? 0) {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.inventory
      .list({ page, size: this.pageSize })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ items, pagination }) => {
          // deleting the last row of the last page leaves that page empty: step back one
          if (items.length === 0 && page > 0) return this.loadIngredients(page - 1);
          this.ingredients.set(items);
          this.pagination.set(pagination);
        },
        error: () => this.loadFailed.set(true),
      });
  }

  /** the stock and cost pos-api returned after a Stock In / Adjust */
  private patchIngredient(id: number, patch: Partial<Ingredient>) {
    this.ingredients.update((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  // ---------- Derived ----------
  ingredientItems = computed(() => this.ingredients().map(fromIngredient));
  productItems = computed(() => this.boughtIn().map(fromBoughtIn));
  allItems = computed(() => [...this.ingredientItems(), ...this.productItems()]);
  byKey = computed(() => new Map(this.allItems().map((i) => [itemKey(i), i])));

  stockRows = computed(() =>
    this.stockKind() === 'ingredient' ? this.ingredientItems() : this.productItems(),
  );

  filteredMovements = computed(() => {
    const f = this.movementFilter();
    return f === 'all' ? this.movements() : this.movements().filter((m) => m.itemKind === f);
  });

  /** at or below reorder level, including out of stock, both kinds; emptiest first */
  lowStock = computed(() =>
    this.allItems()
      .filter((i) => stockStatus(i) !== 'ok')
      .sort((a, b) => a.stockQty / a.reorderLevel - b.stockQty / b.reorderLevel),
  );

  stats = computed(() => {
    const out = this.lowStock().filter((i) => i.stockQty <= 0).length;
    return [
      {
        label: 'Items Tracked',
        value: this.allItems().length,
        hint: `${this.pagination()?.totalElements ?? 0} ingredients · ${this.boughtIn().length} bought-in`,
        icon: 'hgi-package',
      },
      { label: 'Low Stock', value: this.lowStock().length - out, hint: '', icon: 'hgi-alert-02' },
      { label: 'Out of Stock', value: out, hint: '', icon: 'hgi-unavailable' },
    ];
  });

  movementItem(m: Movement) {
    return this.byKey().get(itemKey({ kind: m.itemKind, id: m.itemId }));
  }

  /** same colours as the Status column: red when out, amber when low */
  levelClass(i: StockItem) {
    return this.statuses[stockStatus(i)].badge;
  }

  // ---------- Add / edit ingredient ----------
  units: StockUnit[] = ['g', 'ml', 'pcs'];
  ingredientOpen = signal(false);
  editingIngredient = signal<Ingredient | null>(null);
  savingIngredient = signal(false);
  ingredientForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    sku: ['', [Validators.required, Validators.maxLength(255)]],
    unit: this.fb.control<StockUnit>('g', Validators.required),
    reorderLevel: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    costPerUnit: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    /** create only: saved as a stock_in movement, not editable afterwards */
    openingStock: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.pattern(/^\d+$/),
    ]),
  });
  private ingredientValue = toSignal(this.ingredientForm.valueChanges, {
    initialValue: this.ingredientForm.getRawValue(),
  });

  /** under Cost per Unit: an example while empty, the bulk price once typed (catches 120 vs 0.12) */
  costHint = computed(() => {
    const { unit = 'g', costPerUnit } = this.ingredientValue();
    const bulk = BULK[unit];
    if (costPerUnit == null) {
      return bulk
        ? `What you pay for 1 ${unit}. E.g. a 1 ${bulk} pack for ฿120 is 0.12.`
        : 'What you pay for one piece.';
    }
    return (
      (bulk ? `= ${baht(costPerUnit * 1000, 2)} per ${bulk}. ` : '') +
      'Used for recipe cost and profit. Stock In with a price keeps it up to date.'
    );
  });

  addIngredient() {
    this.editingIngredient.set(null);
    this.ingredientForm.reset();
    this.ingredientForm.controls.openingStock.enable();
    this.ingredientOpen.set(true);
  }

  editIngredient(item: StockItem) {
    const i = this.ingredients().find((x) => x.id === item.id);
    if (!i) return;
    this.editingIngredient.set(i);
    this.ingredientForm.reset({
      name: i.name,
      sku: i.sku,
      unit: i.unit,
      reorderLevel: i.reorderLevel,
      costPerUnit: i.costPerUnit,
      openingStock: null,
    });
    this.ingredientForm.controls.openingStock.disable();
    this.ingredientOpen.set(true);
  }

  saveIngredient() {
    if (this.ingredientForm.invalid) {
      this.ingredientForm.markAllAsTouched();
      return;
    }
    const { name, sku, unit, reorderLevel, costPerUnit, openingStock } =
      this.ingredientForm.getRawValue();
    const details = {
      name: name.trim(),
      sku: sku.trim(),
      unit,
      reorderLevel: reorderLevel!,
      costPerUnit: costPerUnit!,
    };
    const editing = this.editingIngredient();
    const request = editing
      ? this.inventory.update(editing.id, details)
      : this.inventory.create({ ...details, openingStock });

    this.savingIngredient.set(true);
    request.pipe(finalize(() => this.savingIngredient.set(false))).subscribe({
      next: (i) => {
        this.toast.success(editing ? 'Ingredient updated' : 'Ingredient added', i.name);
        this.ingredientOpen.set(false);
        this.loadIngredients();
      },
      error: (e) => this.toast.error('Ingredient not saved', errorMessage(e)),
    });
  }

  async removeIngredient(item: StockItem) {
    const ok = await this.confirm.ask({
      title: 'Delete ingredient?',
      message: `Remove ${item.name}? Ingredients used in a recipe or modifier, or with stock history, can't be deleted.`,
      confirmText: 'Delete',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    this.inventory.delete(item.id).subscribe({
      next: () => {
        this.toast.success('Ingredient deleted', `${item.name} has been removed.`);
        this.loadIngredients();
      },
      error: (e) => this.toast.error('Ingredient not deleted', errorMessage(e)),
    });
  }

  // ---------- Stock in ----------
  stockInOpen = signal(false);
  stockInForm = this.fb.group({
    item: this.fb.control<string | null>(null, Validators.required),
    quantity: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    /** optional: the bill total, sets stock_movements.unit_cost and the new average cost */
    paid: this.fb.control<number | null>(null, Validators.min(0)),
    note: ['', Validators.maxLength(120)],
  });
  private stockInValue = toSignal(this.stockInForm.valueChanges, {
    initialValue: this.stockInForm.getRawValue(),
  });
  private stockInItemKey = toSignal(this.stockInForm.controls.item.valueChanges, {
    initialValue: null,
  });
  stockInItem = computed(() => this.byKey().get(this.stockInItemKey() ?? ''));
  stockInCost = computed(() => {
    const { quantity, paid } = this.stockInValue();
    return stockInCost(this.stockInItem(), quantity ?? null, paid ?? null);
  });

  openStockIn(item?: StockItem) {
    this.stockInForm.reset({
      item: item ? itemKey(item) : null,
      quantity: null,
      paid: null,
      note: '',
    });
    this.stockInOpen.set(true);
  }

  saveStockIn() {
    if (this.stockInForm.invalid) {
      this.stockInForm.markAllAsTouched();
      return;
    }
    const { item, quantity, paid, note } = this.stockInForm.getRawValue();
    const target = this.byKey().get(item!);
    if (!target || this.savingStock()) return;
    this.savingStock.set(true);
    this.inventory
      .stockIn(target.kind, target.id, quantity!, paid, note.trim() || null)
      .pipe(finalize(() => this.savingStock.set(false)))
      .subscribe({
        next: (r) => {
          this.applyChange(target, r);
          this.stockInOpen.set(false);
          this.toast.success(
            'Stock added',
            paid != null && r.cost != null
              ? `Stock and cost updated: ${baht(r.cost)} per ${target.unit}.`
              : 'Inventory levels have been updated.',
          );
        },
        error: (e) => this.toast.error('Stock not added', errorMessage(e)),
      });
  }

  // ---------- Adjust ----------
  adjustOpen = signal(false);
  adjustForm = this.fb.group({
    item: this.fb.control<string | null>(null, Validators.required),
    quantity: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    reason: this.fb.control<AdjustReason>('count_correction', Validators.required),
  });
  private adjustItemKey = toSignal(this.adjustForm.controls.item.valueChanges, {
    initialValue: null,
  });
  adjustItem = computed(() => this.byKey().get(this.adjustItemKey() ?? ''));

  openAdjust(item?: StockItem) {
    this.adjustForm.reset({
      item: item ? itemKey(item) : null,
      quantity: null,
      reason: 'count_correction',
    });
    this.adjustOpen.set(true);
  }

  /** counted − on hand, for the preview line */
  adjustDiff(): number | null {
    const { item, quantity } = this.adjustForm.getRawValue();
    const it = item ? this.byKey().get(item) : undefined;
    return it && quantity != null ? quantity - it.stockQty : null;
  }

  saveAdjust() {
    if (this.adjustForm.invalid) {
      this.adjustForm.markAllAsTouched();
      return;
    }
    const diff = this.adjustDiff()!;
    if (diff === 0) {
      this.toast.info('No change', 'The counted quantity matches what is on hand.');
      return;
    }
    const { item, quantity, reason } = this.adjustForm.getRawValue();
    const target = this.byKey().get(item!);
    if (!target || this.savingStock()) return;
    this.savingStock.set(true);
    this.inventory
      .adjust(target.kind, target.id, quantity!, reason)
      .pipe(finalize(() => this.savingStock.set(false)))
      .subscribe({
        next: (r) => {
          this.applyChange(target, r);
          this.adjustOpen.set(false);
          this.toast.warning('Stock adjusted', 'The adjustment has been recorded.');
        },
        error: (e) => this.toast.error('Stock not adjusted', errorMessage(e)),
      });
  }

  // ---------- Shared ----------
  /** the stock and cost pos-api saved, and the new movement on top of the history */
  private applyChange(item: StockItem, r: StockChange) {
    if (item.kind === 'ingredient') {
      this.patchIngredient(item.id, { stockQty: r.stockQty, costPerUnit: r.cost ?? 0 });
    } else {
      this.boughtIn.update((list) =>
        list.map((p) => (p.id === item.id ? { ...p, stockQty: r.stockQty, costPrice: r.cost } : p)),
      );
    }
    this.movements.update((list) => [r.movement, ...list]);
  }

  invalid(form: 'stockInForm' | 'adjustForm' | 'ingredientForm', name: string) {
    const c = (this[form] as FormGroup).get(name);
    return !!c && c.invalid && c.touched;
  }
}
