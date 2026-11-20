import {
  AdjustReason,
  BoughtInItem,
  Ingredient,
  ItemKind,
  Movement,
  MovementType,
  StockStatus,
} from './inventory.modal';

// TODO: replace with data/inventory.service.ts
//   GET /api/ingredients, GET /api/stock-movements,
//   POST /api/stock-movements/stock-in, POST /api/stock-movements/adjust
// Products (menu items) read id, name and unit from INGREDIENTS for recipes, so keep ids stable.
export const INGREDIENTS: Ingredient[] = [
  { id: 1, name: 'Chicken Breast', sku: 'SKU-0119', unit: 'g', onHand: 800, reorderLevel: 5000, costPerUnit: 0.12 },
  { id: 2, name: 'Green Tea Leaves', sku: 'SKU-0231', unit: 'g', onHand: 300, reorderLevel: 1200, costPerUnit: 1.2 },
  { id: 3, name: 'Coffee Beans', sku: 'SKU-0087', unit: 'g', onHand: 500, reorderLevel: 1500, costPerUnit: 0.8 },
  { id: 4, name: 'Salmon Fillet', sku: 'SKU-0142', unit: 'g', onHand: 3600, reorderLevel: 2000, costPerUnit: 0.65 },
  { id: 5, name: 'Cooking Oil', sku: 'SKU-0154', unit: 'ml', onHand: 4000, reorderLevel: 6000, costPerUnit: 0.06 },
  { id: 6, name: 'Jasmine Rice', sku: 'SKU-0150', unit: 'g', onHand: 18000, reorderLevel: 10000, costPerUnit: 0.04 },
  { id: 7, name: 'Coconut Milk', sku: 'SKU-0164', unit: 'ml', onHand: 0, reorderLevel: 2000, costPerUnit: 0.06 },
  { id: 8, name: 'Rice Noodles', sku: 'SKU-0151', unit: 'g', onHand: 6000, reorderLevel: 3000, costPerUnit: 0.05 },
  { id: 9, name: 'Shrimp', sku: 'SKU-0143', unit: 'g', onHand: 2400, reorderLevel: 1500, costPerUnit: 0.4 },
  { id: 10, name: 'Eggs', sku: 'SKU-0170', unit: 'pcs', onHand: 90, reorderLevel: 30, costPerUnit: 4.5 },
  { id: 11, name: 'Cheddar Cheese', sku: 'SKU-0175', unit: 'g', onHand: 1800, reorderLevel: 1000, costPerUnit: 0.45 },
  { id: 12, name: 'Thai Chili', sku: 'SKU-0180', unit: 'g', onHand: 700, reorderLevel: 300, costPerUnit: 0.1 },
  { id: 13, name: 'Fresh Milk', sku: 'SKU-0102', unit: 'ml', onHand: 8000, reorderLevel: 4000, costPerUnit: 0.05 },
];

// TODO: comes from products where trackStock is true (GET /api/products?trackStock=true)
export const BOUGHT_IN: BoughtInItem[] = [
  {
    id: 101,
    name: 'Bottled Water',
    sku: 'SKU-0320',
    category: 'Drinks',
    onHand: 48,
    reorderLevel: 24,
    costPrice: 7,
  },
  { id: 102, name: 'Coke (can)', sku: 'SKU-0321', category: 'Drinks', onHand: 9, reorderLevel: 24, costPrice: 12 },
  {
    id: 103,
    name: 'Mango Sticky Rice (pre-made)',
    sku: 'SKU-0330',
    category: 'Desserts',
    onHand: 0,
    reorderLevel: 6,
    costPrice: 45,
  },
  {
    id: 104,
    name: 'Ice Cream Cup',
    sku: 'SKU-0331',
    category: 'Desserts',
    onHand: 14,
    reorderLevel: 10,
    costPrice: 25,
  },
];

const m = (
  id: number,
  itemKind: ItemKind,
  itemId: number,
  type: MovementType,
  change: number,
  balance: number,
  by: string,
  at: string,
  ref: { orderNo?: string; note?: string; unitCost?: number } = {},
): Movement => ({ id, itemKind, itemId, type, change, balance, by, at, ...ref });

export const MOVEMENTS: Movement[] = [
  m(7, 'product', 102, 'sale', -2, 9, 'Cashier 1', '2026-07-07T12:31:00', { orderNo: 'ORD-1042' }),
  m(6, 'ingredient', 1, 'sale', -400, 800, 'Cashier 1', '2026-07-07T12:31:00', {
    orderNo: 'ORD-1042',
  }),
  m(5, 'product', 103, 'sale', -1, 0, 'Cashier 1', '2026-07-07T12:05:00', { orderNo: 'ORD-1040' }),
  m(4, 'product', 101, 'stock_in', 48, 48, 'Admin', '2026-07-07T09:30:00', {
    note: 'Supplier delivery',
  }),
  m(3, 'ingredient', 4, 'stock_in', 2000, 3600, 'Admin', '2026-07-07T09:12:00', {
    note: 'Supplier delivery',
    unitCost: 0.65,
  }),
  m(2, 'product', 104, 'adjustment', -2, 14, 'Somchai K.', '2026-07-06T21:10:00', {
    note: 'Expired',
  }),
  m(1, 'ingredient', 3, 'adjustment', -250, 500, 'Admin', '2026-07-06T18:40:00', {
    note: 'Stock count correction',
  }),
];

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
