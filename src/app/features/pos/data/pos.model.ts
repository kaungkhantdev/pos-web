import { OrderType } from '../../../shared/enums/order-type';

/** a modifier the cashier can pick for a menu item */
export interface MenuModifier {
  id: number;
  name: string;
  priceDelta: number;
  /** switched off by staff: greyed out */
  available: boolean;
}

/** a product on the POS menu (from GET /api/v1/product) */
export interface MenuItem {
  id: number;
  name: string;
  note: string;
  price: number;
  category: string;
  /** photo URL; null = no photo */
  image: string | null;
  soldOut?: boolean; // 86'd or out of stock: shown greyed out, can't be added
  modifiers: MenuModifier[];
}

/** a line not sent to the kitchen yet: editable */
export interface CartLine {
  item: MenuItem;
  qty: number;
  modifiers: MenuModifier[];
  instructions: string;
}

/** a line already sent to the kitchen: read-only (void it on the Orders screen) */
export interface SentLine {
  id: number;
  name: string;
  qty: number;
  lineTotal: number;
  extras: string;
  void: boolean;
}

/** a card above the menu: an open order, or one on hold */
export interface ActiveOrder {
  /** orders.id */
  key: number;
  /** ORD-1042 */
  id: string;
  type: OrderType;
  place: string;
  customer: string;
  progress: number; // %
  items: number;
  held: boolean;
}

/** unit price with the chosen modifiers */
export const lineUnit = (l: CartLine) =>
  l.item.price + l.modifiers.reduce((s, m) => s + m.priceDelta, 0);
