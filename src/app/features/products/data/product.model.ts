import { StockUnit } from '../../inventory/data/inventory.modal';

/** a recipe row in the form and in ProductRequest */
export interface RecipeLine {
  ingredientId: number;
  qty: number; // in the inventory's unit (g, ml, pcs)
}

/** GET/POST/PUT /api/v1/product (pos-api ProductResponse) */
export interface Product {
  id: number;
  storeId: number;
  storeName: string;
  categoryId: number;
  categoryName: string;
  stationId: number;
  stationName: string;
  sku: string | null;
  barcode: string | null;
  name: string;
  description: string | null;
  price: number;
  /** bought-in items only */
  costPrice: number | null;
  /** costPrice, or the recipe total; null = unknown */
  unitCost: number | null;
  imageUrl: string | null;
  isAvailable: boolean;
  isFavorite: boolean;
  trackStock: boolean;
  stockQty: number;
  recipe: RecipeItem[];
  modifiers: ProductModifier[];
}

export interface RecipeItem {
  ingredientId: number;
  ingredientName: string;
  unit: StockUnit;
  qty: number;
  costPerUnit: number;
  lineCost: number;
}

/** a modifier offered on one product */
export interface ProductModifier {
  id: number;
  name: string;
  priceDelta: number;
  isAvailable: boolean;
}

/** GET /api/v1/modifier?storeId= (pos-api ModifierResponse) */
export interface Modifier {
  id: number;
  storeId: number;
  storeName: string;
  ingredientId: number | null;
  ingredientName: string | null;
  name: string;
  priceDelta: number;
  ingredientQty: number | null;
  isAvailable: boolean;
}

/** POST/PUT /api/v1/modifier; storeId is added by ProductService */
export interface ModifierRequest {
  /** null = no stock deducted when the modifier is chosen */
  ingredientId: number | null;
  name: string;
  priceDelta: number;
  /** only with an ingredient */
  ingredientQty: number | null;
  isAvailable: boolean;
}

/** POST/PUT /api/v1/product; storeId is added by ProductService */
export interface ProductRequest {
  categoryId: number;
  stationId: number;
  sku: string | null;
  barcode: string | null;
  name: string;
  description: string | null;
  price: number;
  costPrice: number | null;
  imageUrl: string | null;
  isAvailable: boolean;
  isFavorite: boolean;
  trackStock: boolean;
  /** create only, bought-in items only */
  openingStock: number | null;
  recipe: RecipeLine[];
  modifierIds: number[];
}

export type StockLevel = 'out' | 'critical' | 'low' | 'ok';
