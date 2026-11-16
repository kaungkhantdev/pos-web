import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import {
  ADJUST_REASONS,
  BOUGHT_IN,
  INGREDIENTS,
  ITEM_KINDS,
  MOVEMENT_TYPES,
  MOVEMENTS,
  STOCK_STATUS,
} from '../../data/inventory.mock';
import {
  AdjustReason,
  BoughtInItem,
  Ingredient,
  ItemKind,
  Movement,
  MovementType,
  StockItem,
  StockStatus,
} from '../../data/inventory.modal';

type Tab = 'stock' | 'movements' | 'lowstock';
type KindFilter = 'all' | ItemKind;

/** picker value, e.g. "ingredient:3" or "product:101" */
export const itemKey = (i: { kind: ItemKind; id: number }) => `${i.kind}:${i.id}`;

export function stockStatus(i: { onHand: number; reorderLevel: number }): StockStatus {
  if (i.onHand <= 0) return 'out';
  return i.onHand <= i.reorderLevel ? 'low' : 'ok';
}

const fromIngredient = (i: Ingredient): StockItem => ({ kind: 'ingredient', ...i });
const fromBoughtIn = (p: BoughtInItem): StockItem => ({ kind: 'product', unit: 'pcs', ...p });

@Component({
  selector: 'app-inventory',
  imports: [ReactiveFormsModule, DatePipe, DecimalPipe, HeaderTools, Modal],
  templateUrl: './inventory.html',
  host: { class: 'block' },
})
export class Inventory {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);

  private userName = 'Somchai K.'; // TODO: from AuthService

  types = MOVEMENT_TYPES;
  kinds = ITEM_KINDS;
  statuses = STOCK_STATUS;
  reasons = ADJUST_REASONS;
  stockStatus = stockStatus;
  itemKey = itemKey;

  ingredients = signal<Ingredient[]>(INGREDIENTS);
  boughtIn = signal<BoughtInItem[]>(BOUGHT_IN);
  movements = signal<Movement[]>(MOVEMENTS);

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
      .sort((a, b) => a.onHand / a.reorderLevel - b.onHand / b.reorderLevel),
  );

  stats = computed(() => {
    const out = this.lowStock().filter((i) => i.onHand <= 0).length;
    return [
      {
        label: 'Items Tracked',
        value: this.allItems().length,
        hint: `${this.ingredients().length} ingredients · ${this.boughtIn().length} bought-in`,
        icon: 'hgi-package',
      },
      { label: 'Low Stock', value: this.lowStock().length - out, hint: '', icon: 'hgi-alert-02' },
      { label: 'Out of Stock', value: out, hint: '', icon: 'hgi-unavailable' },
    ];
  });

  movementItem(m: Movement) {
    return this.byKey().get(itemKey({ kind: m.itemKind, id: m.itemId }));
  }

  /** red when empty or at 20% of reorder level or less, amber otherwise */
  levelClass(i: StockItem) {
    return i.onHand <= 0 || i.onHand / i.reorderLevel <= 0.2
      ? 'bg-red-50 text-red-500'
      : 'bg-amber-50 text-amber-600';
  }

  // ---------- Stock in ----------
  stockInOpen = signal(false);
  stockInForm = this.fb.group({
    item: this.fb.control<string | null>(null, Validators.required),
    quantity: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    note: ['', Validators.maxLength(120)],
  });
  private stockInItemKey = toSignal(this.stockInForm.controls.item.valueChanges, {
    initialValue: null,
  });
  stockInItem = computed(() => this.byKey().get(this.stockInItemKey() ?? ''));

  openStockIn(item?: StockItem) {
    this.stockInForm.reset({ item: item ? itemKey(item) : null, quantity: null, note: '' });
    this.stockInOpen.set(true);
  }

  saveStockIn() {
    if (this.stockInForm.invalid) {
      this.stockInForm.markAllAsTouched();
      return;
    }
    const { item, quantity, note } = this.stockInForm.getRawValue();
    // TODO: POST /api/stock-movements/stock-in
    this.record(item!, 'stock_in', quantity!, note.trim());
    this.stockInOpen.set(false);
    this.toast.success('Stock added', 'Inventory levels have been updated.');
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
    return it && quantity != null ? quantity - it.onHand : null;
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
    const { item, reason } = this.adjustForm.getRawValue();
    const label = this.reasons.find((r) => r.value === reason)!.label;
    // TODO: POST /api/stock-movements/adjust
    this.record(item!, 'adjustment', diff, label);
    this.adjustOpen.set(false);
    this.toast.warning('Stock adjusted', 'The adjustment has been recorded.');
  }

  // ---------- Shared ----------
  private record(key: string, type: MovementType, change: number, note: string) {
    const item = this.byKey().get(key);
    if (!item) return;
    const balance = item.onHand + change;
    const setQty = <T extends { id: number; onHand: number }>(list: T[]) =>
      list.map((i) => (i.id === item.id ? { ...i, onHand: balance } : i));

    if (item.kind === 'ingredient') this.ingredients.update(setQty);
    else this.boughtIn.update(setQty);

    this.movements.update((list) => [
      {
        id: Math.max(0, ...list.map((m) => m.id)) + 1,
        itemKind: item.kind,
        itemId: item.id,
        type,
        change,
        balance,
        by: this.userName,
        at: new Date().toISOString(),
        note: note || undefined,
      },
      ...list,
    ]);
  }

  invalid(form: 'stockInForm' | 'adjustForm', name: string) {
    const c = (this[form] as FormGroup).get(name);
    return !!c && c.invalid && c.touched;
  }
}
