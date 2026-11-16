import { OrderType } from '../../../shared/enums/order-type';

export type OrderStatus =
  'open' | 'preparing' | 'ready' | 'served' | 'paid' | 'part_refunded' | 'refunded' | 'voided';

export type PayMethod = 'cash' | 'card' | 'promptpay';
export type TicketStatus = 'queued' | 'preparing' | 'ready' | 'served' | 'voided';

/** order_item_modifiers: name and price copied when the item was ordered */
export interface LineModifier {
  name: string;
  priceDelta: number;
}

export interface OrderLine {
  name: string;
  qty: number;
  price: number; // unit price without modifiers
  modifiers?: LineModifier[];
  note?: string;
}

/** kitchen_tickets: one per station each time items are sent */
export interface KitchenTicket {
  no: string; // KOT-1042
  station: string; // Kitchen | Bar
  status: TicketStatus;
  items: { name: string; qty: number }[];
  added?: boolean; // items added to an open order later
  sentAt: string; // ISO
  startedAt?: string;
  readyAt?: string;
  servedAt?: string;
}

/** payments: a refund is a payment with a negative amount */
export interface Payment {
  method: PayMethod;
  amount: number;
  cashReceived?: number; // cash only
  ref?: string; // card / PromptPay reference
  at: string; // ISO
  by: string; // staff
  reason?: string; // refunds
  note?: string;
  approvedBy?: string;
}

export interface Receipt {
  no: string; // INV-1043
  issuedBy: string;
  at: string; // ISO
}

export interface OrderCustomer {
  name: string;
  phone?: string;
  address?: string;
}

export interface Order {
  id: string;
  type: OrderType;
  tables?: string[]; // dine-in; more than one when tables are merged
  ref?: string; // takeaway / delivery code (A-231, D-118)
  guests?: number;
  cashier: string;
  customer?: OrderCustomer;
  note?: string;
  status: OrderStatus;
  lines: OrderLine[];
  tickets: KitchenTicket[];
  payments: Payment[];
  receipt?: Receipt;
  createdAt: string; // ISO, when the order was opened
  closedAt?: string;
}
