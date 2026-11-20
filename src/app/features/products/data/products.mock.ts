import { CATEGORIES } from '../../categories/data/categories.mock';
import { INGREDIENTS } from '../../inventory/data/inventory.mock';
import { Modifier, Product, RecipeLine, StockLevel } from './product.model';

// TODO: replace with data/products.service.ts
//   GET/POST/PUT/DELETE /api/products, PATCH /api/products/{id}/availability,
//   categories from a shared CategoryService instead of the categories mock
export const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ id: c.id, name: c.name }));

// TODO: load from the stations API (GET /api/stations) once Store saves them
export const STATION_OPTIONS = [
  { id: 1, name: 'Kitchen', badge: 'bg-amber-50 text-amber-600' },
  { id: 2, name: 'Bar', badge: 'bg-sky-50 text-sky-600' },
];

// TODO: shared IngredientService (GET /api/ingredients) instead of the inventory mock
export const INGREDIENT_OPTIONS = INGREDIENTS.map((i) => ({
  id: i.id,
  name: i.name,
  unit: i.unit,
  costPerUnit: i.costPerUnit,
}));

export const LOW_STOCK_AT = 5;
export const CRITICAL_STOCK_AT = 2;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return 'out';
  if (stock <= CRITICAL_STOCK_AT) return 'critical';
  if (stock <= LOW_STOCK_AT) return 'low';
  return 'ok';
}

export const STOCK_BADGE: Record<StockLevel, string> = {
  out: 'bg-red-50 text-red-500',
  critical: 'bg-red-50 text-red-500',
  low: 'bg-amber-50 text-amber-600',
  ok: 'bg-green-50 text-green-600',
};

/** inventory id by name; the inventory list may change, so missing names are skipped */
const ing = (name: string) => INGREDIENTS.find((i) => i.name === name)?.id ?? null;

const recipe = (...lines: [string, number][]): RecipeLine[] =>
  lines.flatMap(([name, qty]) => {
    const ingredientId = ing(name);
    return ingredientId === null ? [] : [{ ingredientId, qty }];
  });

// TODO: GET/POST/PUT/DELETE /api/modifiers, PATCH /api/modifiers/{id}/availability
const m = (
  id: number,
  name: string,
  priceDelta: number,
  ingredient: string | null = null,
  qty: number | null = null,
  available = true,
): Modifier => {
  const ingredientId = ingredient ? ing(ingredient) : null;
  return {
    id,
    name,
    priceDelta,
    ingredientId,
    ingredientQty: ingredientId === null ? null : qty,
    available,
  };
};

export const MODIFIERS: Modifier[] = [
  m(1, 'Extra spicy', 0, 'Thai Chili', 5),
  m(2, 'No onions', 0),
  m(3, 'No peanuts', 0),
  m(4, 'Extra cheese', 20, 'Cheddar Cheese', 30, false),
  m(5, 'Add egg', 15, 'Eggs', 1),
  m(6, 'Less ice', 0),
];

const p = (
  id: number,
  name: string,
  sku: string,
  barcode: string,
  categoryId: number,
  stationId: number,
  price: number,
  made: RecipeLine[] | { stock: number; cost: number | null },
  available = true,
  modifierIds: number[] = [],
): Product => ({
  id,
  name,
  sku,
  barcode,
  categoryId,
  stationId,
  price,
  trackStock: !Array.isArray(made),
  stock: Array.isArray(made) ? 0 : made.stock,
  costPrice: Array.isArray(made) ? null : made.cost,
  recipe: Array.isArray(made) ? made : [],
  available,
  modifierIds,
  image: null,
});

export const PRODUCTS: Product[] = [
  p(
    1,
    'Chicken Rice Set',
    'SKU-0119',
    '885001234567',
    1,
    1,
    120,
    recipe(['Chicken Breast', 180], ['Jasmine Rice', 200]),
    true,
    [1, 2],
  ),
  p(
    2,
    'Salmon Nigiri',
    'SKU-0202',
    '885001987654',
    2,
    1,
    80,
    recipe(['Salmon Fillet', 40], ['Jasmine Rice', 60]),
  ),
  p(
    3,
    'Iced Coffee',
    'SKU-0087',
    '885003456789',
    3,
    2,
    55,
    recipe(['Coffee Beans', 18], ['Fresh Milk', 150]),
    false,
    [6],
  ),
  p(
    4,
    'Pad Thai',
    'SKU-0101',
    '885001234568',
    1,
    1,
    110,
    recipe(['Rice Noodles', 150], ['Shrimp', 80], ['Eggs', 1]),
    true,
    [1, 3, 5],
  ),
  p(
    5,
    'Green Curry',
    'SKU-0104',
    '885001234571',
    1,
    1,
    120,
    recipe(['Chicken Breast', 120], ['Coconut Milk', 150], ['Thai Chili', 5]),
    true,
    [1],
  ),
  p(
    6,
    'Makizushi',
    'SKU-0205',
    '885001987657',
    2,
    1,
    140,
    recipe(['Salmon Fillet', 60], ['Jasmine Rice', 120]),
  ),
  p(
    7,
    'Iced Tea',
    'SKU-0090',
    '885003456792',
    3,
    2,
    45,
    recipe(['Green Tea Leaves', 5]),
    true,
    [6],
  ),
  p(8, 'Mango Sticky Rice', 'SKU-0301', '885004567890', 4, 1, 120, { stock: 0, cost: 45 }, false),
  p(
    9,
    'Caesar Salad',
    'SKU-0401',
    '885005678901',
    5,
    1,
    150,
    recipe(['Chicken Breast', 100], ['Cheddar Cheese', 20]),
    true,
    [4],
  ),
  p(10, 'Bottled Water', 'SKU-0320', '885006789012', 3, 2, 20, { stock: 4, cost: 7 }),
];
