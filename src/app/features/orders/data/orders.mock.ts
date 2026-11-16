import { OrderType } from '../../../shared/enums/order-type';
import {
  KitchenTicket,
  Order,
  OrderLine,
  OrderStatus,
  PayMethod,
  Payment,
  TicketStatus,
} from './order.model';

// TODO: replace with data/orders.service.ts
//   GET  /api/orders?type=&status=&q=&page=
//   GET  /api/orders/{id}            (items, modifiers, kitchen tickets, payments, receipt)
//   POST /api/orders/{id}/refunds    { amount, method, reason, note, managerPin }
//   POST /api/orders/{id}/void
//   POST /api/receipts/{no}/reprint
export const TAX_PERCENT = 7; // prices include VAT, as in Settings

export const STATUS_STYLE: Record<OrderStatus, { label: string; badge: string }> = {
  open: { label: 'Open', badge: 'bg-gray-100 text-gray-500' },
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

export const RECEIPT_PRINTER = 'EPSON TM-T88VI (Counter)'; // TODO: from Settings → Printers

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

/** today at hh:mm, as ISO */
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

const l = (
  name: string,
  qty: number,
  price: number,
  extra: Pick<OrderLine, 'modifiers' | 'note'> = {},
): OrderLine => ({ name, qty, price, ...extra });

/** items like 'Pad Thai ×2, Tom Yum Soup ×1' */
const t = (
  station: string,
  no: string,
  status: TicketStatus,
  items: string,
  times: { sent: string; started?: string; ready?: string; served?: string; added?: boolean },
): KitchenTicket => ({
  no,
  station,
  status,
  items: items.split(', ').map((s) => {
    const [name, qty] = s.split(' ×');
    return { name, qty: Number(qty) };
  }),
  added: times.added,
  sentAt: at(times.sent),
  startedAt: times.started && at(times.started),
  readyAt: times.ready && at(times.ready),
  servedAt: times.served && at(times.served),
});

const pay = (
  method: PayMethod,
  amount: number,
  time: string,
  by: string,
  extra: Partial<Payment> = {},
): Payment => ({ method, amount, at: at(time), by, ...extra });

export const ORDERS: Order[] = [
  {
    id: 'ORD-1042',
    type: 'dine_in',
    tables: ['T1'],
    guests: 2,
    cashier: 'Nok S.',
    status: 'preparing',
    createdAt: at('10:24'),
    lines: [
      l('Pad Thai', 2, 120, { modifiers: [{ name: 'No peanuts', priceDelta: 0 }] }),
      l('Tom Yum Soup', 1, 150, {
        modifiers: [{ name: 'Extra shrimp', priceDelta: 40 }],
        note: 'Less spicy',
      }),
      l('Thai Iced Tea', 1, 50),
    ],
    tickets: [
      t('Kitchen', 'KOT-1042', 'preparing', 'Pad Thai ×2, Tom Yum Soup ×1', {
        sent: '10:25',
        started: '10:27',
      }),
      t('Bar', 'KOT-1043', 'ready', 'Thai Iced Tea ×1', { sent: '10:25', ready: '10:29' }),
    ],
    payments: [],
  },
  {
    id: 'ORD-1041',
    type: 'dine_in',
    tables: ['T3', 'T4'],
    guests: 5,
    cashier: 'Nok S.',
    note: 'Merged tables T3 and T4. Split payment.',
    status: 'paid',
    createdAt: at('10:02'),
    closedAt: at('10:51'),
    lines: [
      l('Green Curry', 2, 180),
      l('Massaman Curry', 1, 220),
      l('Som Tam', 1, 120, { note: 'Not spicy' }),
      l('Mango Sticky Rice', 2, 120),
      l('Fried Rice', 2, 110),
      l('Iced Coffee', 1, 70, { modifiers: [{ name: 'Extra shot', priceDelta: 20 }] }),
    ],
    tickets: [
      t(
        'Kitchen',
        'KOT-1038',
        'served',
        'Green Curry ×2, Massaman Curry ×1, Som Tam ×1, Fried Rice ×2',
        { sent: '10:04', served: '10:21' },
      ),
      t('Kitchen', 'KOT-1041', 'served', 'Mango Sticky Rice ×2', {
        sent: '10:36',
        served: '10:42',
        added: true,
      }),
      t('Bar', 'KOT-1039', 'served', 'Iced Coffee ×1', { sent: '10:04', served: '10:09' }),
    ],
    payments: [
      pay('cash', 300, '10:50', 'Nok S.', { cashReceived: 300 }),
      pay('card', 950, '10:51', 'Nok S.', { ref: 'Visa •••• 4821 · Auth 553201' }),
    ],
    receipt: { no: 'INV-1046', issuedBy: 'Nok S.', at: at('10:51') },
  },
  {
    id: 'ORD-1040',
    type: 'takeaway',
    ref: 'A-231',
    cashier: 'Mint T.',
    status: 'ready',
    createdAt: at('09:58'),
    lines: [
      l('Basil Chicken Rice', 1, 120, { modifiers: [{ name: 'Fried egg', priceDelta: 15 }] }),
      l('Thai Iced Tea', 1, 40, { modifiers: [{ name: 'Less sugar', priceDelta: 0 }] }),
    ],
    tickets: [
      t('Kitchen', 'KOT-1040', 'ready', 'Basil Chicken Rice ×1', { sent: '09:58', ready: '10:08' }),
      t('Bar', 'KOT-1037', 'ready', 'Thai Iced Tea ×1', { sent: '09:58', ready: '10:01' }),
    ],
    payments: [pay('promptpay', 175, '09:58', 'Mint T.', { ref: 'PromptPay ref PP-88412' })],
    receipt: { no: 'INV-1045', issuedBy: 'Mint T.', at: at('09:58') },
  },
  {
    id: 'ORD-1039',
    type: 'delivery',
    ref: 'D-118',
    cashier: 'Mint T.',
    customer: {
      name: 'Anong Prasert',
      phone: '081-234-5678',
      address: '88/12 Sukhumvit 31, Bangkok',
    },
    note: 'Leave at reception.',
    status: 'preparing',
    createdAt: at('09:47'),
    lines: [
      l('Pad See Ew', 2, 130),
      l('Spring Rolls', 1, 90),
      l('Green Curry', 1, 180, { modifiers: [{ name: 'Extra chicken', priceDelta: 30 }] }),
      l('Thai Iced Tea', 2, 40),
    ],
    tickets: [
      t('Kitchen', 'KOT-1036', 'preparing', 'Pad See Ew ×2, Spring Rolls ×1, Green Curry ×1', {
        sent: '09:48',
        started: '09:52',
      }),
      t('Bar', 'KOT-1035', 'queued', 'Thai Iced Tea ×2', { sent: '09:48' }),
    ],
    payments: [pay('card', 640, '09:47', 'Mint T.', { ref: 'Mastercard •••• 1190 · Auth 771045' })],
    receipt: { no: 'INV-1044', issuedBy: 'Mint T.', at: at('09:47') },
  },
  {
    id: 'ORD-1038',
    type: 'dine_in',
    tables: ['T5'],
    guests: 4,
    cashier: 'Nok S.',
    status: 'open',
    createdAt: at('09:40'),
    lines: [
      l('Tom Yum Soup', 1, 150),
      l('Pad Thai', 2, 120),
      l('Grilled Pork Neck', 1, 160),
      l('Fried Rice', 1, 110, { note: 'No onions' }),
      l('Singha Beer', 2, 100),
    ],
    tickets: [
      t(
        'Kitchen',
        'KOT-1034',
        'queued',
        'Tom Yum Soup ×1, Pad Thai ×2, Grilled Pork Neck ×1, Fried Rice ×1',
        { sent: '09:41' },
      ),
      t('Bar', 'KOT-1033', 'served', 'Singha Beer ×2', { sent: '09:41', served: '09:44' }),
    ],
    payments: [],
  },
  {
    id: 'ORD-1037',
    type: 'takeaway',
    ref: 'A-230',
    cashier: 'Mint T.',
    status: 'paid',
    createdAt: at('09:32'),
    closedAt: at('09:45'),
    lines: [l('Pad Thai', 1, 120), l('Spring Rolls', 1, 90), l('Thai Iced Tea', 2, 40)],
    tickets: [
      t('Kitchen', 'KOT-1032', 'served', 'Pad Thai ×1, Spring Rolls ×1', {
        sent: '09:33',
        served: '09:44',
      }),
      t('Bar', 'KOT-1031', 'served', 'Thai Iced Tea ×2', { sent: '09:33', served: '09:36' }),
    ],
    payments: [pay('cash', 290, '09:32', 'Mint T.', { cashReceived: 500 })],
    receipt: { no: 'INV-1043', issuedBy: 'Mint T.', at: at('09:32') },
  },
  {
    id: 'ORD-1036',
    type: 'delivery',
    ref: 'D-117',
    cashier: 'Nok S.',
    customer: { name: 'Somchai Kaew', phone: '089-555-0142', address: '45 Rama IX Rd, Bangkok' },
    status: 'part_refunded',
    createdAt: at('09:20'),
    closedAt: at('09:58'),
    lines: [l('Massaman Curry', 1, 220), l('Spring Rolls', 1, 90)],
    tickets: [
      t('Kitchen', 'KOT-1030', 'served', 'Massaman Curry ×1, Spring Rolls ×1', {
        sent: '09:21',
        served: '09:38',
      }),
    ],
    payments: [
      pay('card', 310, '09:20', 'Nok S.', { ref: 'Visa •••• 0457 · Auth 410982' }),
      pay('card', -90, '10:05', 'Somchai K.', {
        reason: 'Item missing',
        note: 'Spring rolls not in the bag',
        approvedBy: 'Somchai K.',
      }),
    ],
    receipt: { no: 'INV-1042', issuedBy: 'Nok S.', at: at('09:20') },
  },
];
