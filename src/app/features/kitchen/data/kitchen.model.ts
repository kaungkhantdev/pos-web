import { OrderType } from '../../../shared/enums/order-type';

/** the board's columns; "completed" is pos-api's "served" */
export type TicketStatus = 'queued' | 'preparing' | 'ready' | 'completed';

export interface TicketItem {
  qty: number;
  name: string;
  note?: string;
  /** shown as tags under the item (flowchart 13) */
  modifiers: string[];
  /** voided after sending: crossed out (flowchart 11) */
  void: boolean;
}

export interface Ticket {
  id: number;
  /** KOT-1042 */
  ticketNo: string;
  orderNo: string;
  type: OrderType;
  ref: string; // table for dine-in, pickup / delivery code otherwise
  station: string;
  status: TicketStatus;
  /** marked priority by staff: top of the column */
  flagged: boolean;
  items: TicketItem[];
  createdAt: number;
  startedAt?: number;
  servedAt?: number;
}

/** GET /api/v1/kitchen-ticket (pos-api KitchenTicketResponse) */
export interface ApiTicket {
  id: number;
  ticketNo: string;
  orderId: number;
  orderNo: string;
  orderType: OrderType;
  ref: string;
  stationId: number;
  stationName: string;
  status: 'queued' | 'preparing' | 'ready' | 'served';
  isPriority: boolean;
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
}
