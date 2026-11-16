/** ERD units: g | ml | pcs */
export type StockUnit = 'g' | 'ml' | 'pcs';

export interface Ingredient {
  id: number;
  name: string;
  sku: string;
  unit: StockUnit;
  onHand: number;
  reorderLevel: number;
}

/** a ready-made product sold as is (products.track_stock = true), counted in pcs */
export interface BoughtInItem {
  id: number;
  name: string;
  sku: string;
  category: string;
  onHand: number;
  reorderLevel: number;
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
}
