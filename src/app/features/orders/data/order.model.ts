import { OrderType } from '../../../shared/enums/order-type';

/** what the Orders screen shows (pos-api OrderResponse.stage) */
export type OrderStatus =
  | 'open'
  | 'held'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'paid'
  | 'part_refunded'
  | 'refunded'
  | 'voided';

export type PayMethod = 'cash' | 'card' | 'promptpay';
export type TicketStatus = 'queued' | 'preparing' | 'ready' | 'served' | 'voided';

/** order_item_modifiers: name and price copied when the item was ordered */
export interface LineModifier {
  name: string;
  priceDelta: number;
}

export interface OrderLine {
  /** order_items.id */
  id?: number;
  productId?: number;
  /** pending = not sent to the kitchen yet; void = removed after sending (crossed out) */
  status?: 'pending' | 'sent' | 'void';
  voidReason?: string;
  name: string;
  qty: number;
  price: number; // unit price without modifiers
  modifiers?: LineModifier[];
  note?: string;
}

/** kitchen_tickets: one per station each time items are sent */
export interface KitchenTicket {
  id?: number;
  no: string; // KOT-1042
  station: string; // Kitchen | Bar
  status: TicketStatus;
  items: { name: string; qty: number; void?: boolean }[];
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
  /** order_no shown to staff, e.g. ORD-1042 */
  id: string;
  /** orders.id, for the API */
  key?: number;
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
  /** totals worked out by pos-api; prices include VAT */
  total?: number;
  discount?: number;
  tax?: number;
}

export const TAX_PERCENT = 7; // prices include VAT, as in Store

export const STATUS_STYLE: Record<OrderStatus, { label: string; badge: string }> = {
  open: { label: 'Open', badge: 'bg-gray-100 text-gray-500' },
  held: { label: 'On hold', badge: 'bg-blue-50 text-blue-600' },
  preparing: { label: 'Preparing', badge: 'bg-amber-50 text-amber-600' },
  ready: { label: 'Ready', badge: 'bg-blue-50 text-blue-600' },
  served: { label: 'Served', badge: 'bg-indigo-50 text-indigo-600' },
  paid: { label: 'Paid', badge: 'bg-green-50 text-green-600' },
  part_refunded: { label: 'Part refunded', badge: 'bg-red-50 text-red-600' },
  refunded: { label: 'Refunded', badge: 'bg-red-50 text-red-600' },
  voided: { label: 'Voided', badge: 'bg-gray-100 text-gray-400 line-through' },
};

/** statuses where the order is finished and no longer counts as open */
export const CLOSED_STATUSES: OrderStatus[] = ['paid', 'part_refunded', 'refunded', 'voided'];

export const TICKET_STYLE: Record<TicketStatus, { label: string; badge: string }> = {
  queued: { label: 'Queued', badge: 'bg-gray-100 text-gray-500' },
  preparing: { label: 'Preparing', badge: 'bg-amber-50 text-amber-600' },
  ready: { label: 'Ready', badge: 'bg-blue-50 text-blue-600' },
  served: { label: 'Served', badge: 'bg-indigo-50 text-indigo-600' },
  voided: { label: 'Voided', badge: 'bg-gray-100 text-gray-400 line-through' },
};

export const PAY_METHODS: Record<PayMethod, { label: string; icon: string }> = {
  cash: { label: 'Cash', icon: 'hgi-money-03' },
  card: { label: 'Card', icon: 'hgi-credit-card' },
  promptpay: { label: 'PromptPay', icon: 'hgi-qr-code' },
};

export const TYPE_ICON: Record<OrderType, string> = {
  dine_in: 'hgi-restaurant-02',
  takeaway: 'hgi-shopping-bag-02',
  delivery: 'hgi-delivery-truck-01',
};

export const REFUND_REASONS = [
  'Item missing',
  'Wrong item',
  'Quality issue',
  'Customer cancelled',
  'Charged twice',
  'Other',
];

export const RECEIPT_PRINTER = 'EPSON TM-T88VI (Counter)'; // TODO: from Store → Printers

/** icons are the kit's own SVGs */
export const TYPE_STYLE: Record<OrderType, { badge: string; paths: string[] }> = {
  dine_in: {
    badge: 'bg-blue-50 text-blue-600',
    paths: ['M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0', 'M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
  },
  takeaway: {
    badge: 'bg-amber-50 text-amber-600',
    paths: ['M6 8h12l-1 11H7L6 8Z', 'M9 8V6.5a3 3 0 0 1 6 0V8'],
  },
  delivery: {
    badge: 'bg-purple-50 text-purple-600',
    paths: [
      'M4 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
      'M15 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
      'M8 17h7M4 8h6l2 7M14 10h4l2 4v3h-1',
    ],
  },
};

// ---------- pos-api shapes ----------

/** GET /api/v1/order/{id} (pos-api OrderResponse) */
export interface ApiOrder {
  id: number;
  orderNo: string;
  pickupNo: string | null;
  storeId: number;
  orderType: OrderType;
  status: 'open' | 'held' | 'served' | 'paid' | 'completed' | 'cancel';
  stage: OrderStatus;
  tables: { id: number; name: string }[];
  guests: number | null;
  customer: { id: number; name: string; phone: string } | null;
  delivery: {
    recipientName: string | null;
    phone: string | null;
    address: string;
    note: string | null;
  } | null;
  cashier: { id: number; name: string } | null;
  note: string | null;
  subtotal: number;
  discountType: 'percent' | 'amount' | null;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  paid: number;
  refunded: number;
  due: number;
  openedAt: string;
  heldAt: string | null;
  closedAt: string | null;
  items: {
    id: number;
    productId: number;
    name: string;
    qty: number;
    unitPrice: number;
    lineTotal: number;
    note: string | null;
    status: 'pending' | 'sent' | 'void_';
    voidReason: string | null;
    modifiers: { modifierId: number; name: string; priceDelta: number }[];
  }[];
  tickets: {
    id: number;
    ticketNo: string;
    stationId: number;
    stationName: string;
    status: 'queued' | 'preparing' | 'ready' | 'served';
    isPriority: boolean;
    added: boolean;
    createdAt: string;
    startedAt: string | null;
    readyAt: string | null;
    servedAt: string | null;
    items: {
      orderItemId: number;
      name: string;
      qty: number;
      note: string | null;
      modifiers: string[];
      isVoid: boolean;
    }[];
  }[];
  payments: {
    id: number;
    method: PayMethod;
    amount: number;
    cashReceived: number;
    changeGiven: number;
    transactionRef: string | null;
    reason: string | null;
    note: string | null;
    by: { id: number; name: string } | null;
    approvedBy: { id: number; name: string } | null;
    paidAt: string;
  }[];
  receipt: {
    receiptNo: string;
    issuedBy: { id: number; name: string } | null;
    issuedAt: string;
  } | null;
}

/** GET /api/v1/order (pos-api OrderSummaryResponse): a row of the Orders list */
export interface OrderSummary {
  id: number;
  orderNo: string;
  pickupNo: string | null;
  orderType: OrderType;
  status: ApiOrder['status'];
  stage: OrderStatus;
  tableNames: string[];
  customerName: string | null;
  cashierName: string | null;
  itemCount: number;
  total: number;
  openedAt: string;
  closedAt: string | null;
}

/** POST/PUT /api/v1/order: the POS cart; prices come from the products */
export interface OrderLineRequest {
  productId: number;
  qty: number;
  note: string | null;
  modifierIds: number[];
}

export interface OrderRequest {
  orderType: OrderType;
  tableIds: number[];
  guests: number | null;
  customerId: number | null;
  delivery: {
    recipientName: string | null;
    phone: string | null;
    address: string;
    note: string | null;
  } | null;
  /** the lines not sent to the kitchen yet */
  items: OrderLineRequest[];
  discountType: 'percent' | 'amount' | null;
  discountValue: number | null;
  note: string | null;
}

export interface PaymentRequest {
  method: PayMethod;
  amount: number;
  cashReceived: number | null;
  transactionRef: string | null;
}

export interface RefundRequest {
  amount: number;
  method: PayMethod;
  reason: string;
  note: string | null;
}
