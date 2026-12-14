/** ERD units: g | ml | pcs */
export type StockUnit = 'g' | 'ml' | 'pcs';

/** GET/POST/PUT /api/v1/ingredients (pos-api IngredientResponse), used as is */
export interface Ingredient {
  id: number;
  storeId: number;
  storeName: string;
  name: string;
  sku: string;
  unit: StockUnit;
  reorderLevel: number;
  costPerUnit: number;
  stockQty: number;
}

/** PUT /api/v1/ingredients/{id}: details only, stock changes go through Stock In / Adjust */
export interface IngredientRequest {
  name: string;
  sku: string;
  unit: StockUnit;
  reorderLevel: number;
  costPerUnit: number;
}

/** POST /api/v1/ingredients: the opening stock is recorded as a stock_in movement */
export interface CreateIngredientRequest extends IngredientRequest {
  openingStock: number | null;
}

/** a ready-made product sold as is (products.track_stock = true), counted in pcs */
export interface BoughtInItem {
  id: number;
  name: string;
  sku: string;
  category: string;
  stockQty: number;
  reorderLevel: number;
  /** products.cost_price: what one piece costs to buy; null = not set */
  costPrice: number | null;
}

export type ItemKind = 'ingredient' | 'product';

/** ingredients and bought-in items in one shape, for the tables and the item picker */
export interface StockItem {
  kind: ItemKind;
  id: number;
  name: string;
  sku: string;
  unit: StockUnit;
  stockQty: number;
  reorderLevel: number;
  /** cost of 1 unit (ingredients.cost_per_unit / products.cost_price); null or 0 = not set */
  cost: number | null;
  category?: string;
}

export type StockStatus = 'ok' | 'low' | 'out';

export type MovementType = 'stock_in' | 'sale' | 'adjustment';
export type AdjustReason = 'damaged' | 'expired' | 'count_correction' | 'theft_loss';

export interface Movement {
  id: number;
  itemKind: ItemKind;
  itemId: number;
  type: MovementType;
  change: number; // +400, -2
  balance: number; // on hand after this movement
  by: string;
  at: string; // ISO
  /** sales only: the order that used the stock (ORD-1042) */
  orderNo?: string;
  /** supplier note, or the adjust reason */
  note?: string;
  /** stock_in: price paid per unit (stock_movements.unit_cost), when the bill was entered */
  unitCost?: number;
}

export const MOVEMENT_TYPES: Record<MovementType, { label: string; badge: string }> = {
  stock_in: { label: 'Stock In', badge: 'bg-green-50 text-green-600' },
  sale: { label: 'Sale', badge: 'bg-blue-50 text-blue-600' },
  adjustment: { label: 'Adjustment', badge: 'bg-amber-50 text-amber-600' },
};

/** small tag under an item name (ui-kit `.inv-kind`) */
export const ITEM_KINDS: Record<ItemKind, { label: string; icon: string; tag: string }> = {
  ingredient: { label: 'Ingredient', icon: 'hgi-leaf-01', tag: '' },
  product: { label: 'Bought-in item', icon: 'hgi-package', tag: 'inv-kind-product' },
};

export const STOCK_STATUS: Record<StockStatus, { label: string; badge: string }> = {
  ok: { label: 'In stock', badge: 'bg-green-50 text-green-600' },
  low: { label: 'Low', badge: 'bg-amber-50 text-amber-600' },
  out: { label: 'Out of stock', badge: 'bg-red-50 text-red-500' },
};

export const ADJUST_REASONS: { value: AdjustReason; label: string }[] = [
  { value: 'damaged', label: 'Damaged' },
  { value: 'expired', label: 'Expired' },
  { value: 'count_correction', label: 'Stock count correction' },
  { value: 'theft_loss', label: 'Theft / Loss' },
];
