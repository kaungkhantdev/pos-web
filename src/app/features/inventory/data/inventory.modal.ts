/** ERD units: g | ml | pcs */
export type StockUnit = 'g' | 'ml' | 'pcs';

export interface Ingredient {
  id: number;
  name: string;
  sku: string;
  unit: StockUnit;
  onHand: number;
  reorderLevel: number;
  costPerUnit: number;
}

/** GET/POST/PUT /api/v1/ingredients response (pos-api IngredientResponse) */
export interface IngredientResponse {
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
  onHand: number;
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
  onHand: number;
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
