export interface RecipeLine {
  ingredientId: number;
  qty: number; // in the inventory's unit (g, ml, pcs)
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  categoryId: number;
  stationId: number; // where its ticket goes: Kitchen or Bar
  price: number;
  /** true = bought-in item (bottled water, cake slice) counted in pcs; false = made from its recipe */
  trackStock: boolean;
  stock: number; // only used when trackStock is on; changed through stock movements, not edited here
  /** bought-in items: what one piece costs (products.cost_price); null = not set, or made from its recipe */
  costPrice: number | null;
  recipe: RecipeLine[]; // only used when trackStock is off
  available: boolean;
  modifierIds: number[];
  image: string | null; // URL from the API (data URL in the mock)
}

export interface Modifier {
  id: number;
  name: string;
  priceDelta: number; // 0 = free
  ingredientId: number | null; // stock it uses, e.g. Extra cheese → Cheddar Cheese
  ingredientQty: number | null;
  available: boolean;
}

export type StockLevel = 'out' | 'critical' | 'low' | 'ok';
