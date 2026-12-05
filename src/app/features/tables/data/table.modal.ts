export type TableStatus = 'available' | 'occupied' | 'reserved' | 'billing';
export type Section = 'main_hall' | 'terrace' | 'bar' | 'private_room';

export interface DiningTable {
  id: number;
  name: string;
  seats: number;
  section: Section;
  status: TableStatus;
  guests?: number;
  bill?: number;
  seatedAt?: number; // ms timestamp
  reservation?: { time: string; name: string };
  mergedInto?: number; // id of the table holding the shared bill
  /** the unpaid order seated here */
  orderId?: number;
}

/** GET /api/v1/dining-table?storeId= (pos-api DiningTableResponse) */
export interface DiningTableResponse {
  id: number;
  storeId: number;
  name: string;
  section: Section;
  seats: number;
  status: TableStatus;
  /** ISO */
  reservedFor: string | null;
  reservedCustomerId: number | null;
  reservedCustomerName: string | null;
  posX: number | null;
  posY: number | null;
  openOrder: {
    orderId: number;
    orderNo: string;
    guests: number | null;
    total: number;
    /** ISO */
    openedAt: string;
    /** every table of the order; the first holds the bill */
    tableIds: number[];
  } | null;
}

/** POST/PUT /api/v1/dining-table; storeId is added by TableService */
export interface TableRequest {
  name: string;
  section: Section;
  seats: number;
}

export const SECTIONS: { value: Section; label: string }[] = [
  { value: 'main_hall', label: 'Main Hall' },
  { value: 'terrace', label: 'Terrace' },
  { value: 'bar', label: 'Bar' },
  { value: 'private_room', label: 'Private Room' },
];

export const STATUS_STYLE: Record<
  TableStatus,
  { label: string; card: string; badge: string; dot: string; icon: string }
> = {
  available: {
    label: 'Available',
    card: 'border-green-200 bg-green-50/40',
    badge: 'bg-green-100 text-green-700',
    dot: 'bg-green-600',
    icon: 'hgi-checkmark-circle-02',
  },
  occupied: {
    label: 'Occupied',
    card: 'border-rose-200 bg-rose-50/40',
    badge: 'bg-rose-100 text-rose-700',
    dot: 'bg-rose-500',
    icon: 'hgi-user-multiple-02',
  },
  reserved: {
    label: 'Reserved',
    card: 'border-amber-200 bg-amber-50/50',
    badge: 'bg-amber-100 text-amber-700',
    dot: 'bg-amber-600',
    icon: 'hgi-calendar-03',
  },
  billing: {
    label: 'Billing',
    card: 'border-blue-200 bg-blue-50/50',
    badge: 'bg-blue-100 text-blue-700',
    dot: 'bg-blue-600',
    icon: 'hgi-invoice-03',
  },
};
