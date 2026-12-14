import { OrderType } from '../../../shared/enums/order-type';

/** GET /api/v1/customer (pos-api CustomerResponse) */
export interface Customer {
  id: number;
  storeId: number;
  storeName: string;
  fullName: string;
  phone: string;
  email: string | null;
  /** paid orders */
  orderCount: number;
  totalSpent: number;
  /** ISO; null = never paid an order */
  lastVisitAt: string | null;
}

/** POST/PUT /api/v1/customer; storeId is added by CustomerService */
export interface CustomerRequest {
  fullName: string;
  phone: string;
  email: string | null;
}

/** GET /api/v1/customer/{id}/orders: one row of Purchase History */
export interface CustomerOrder {
  id: number;
  orderNo: string;
  orderType: OrderType;
  itemCount: number;
  total: number;
  /** ISO */
  paidAt: string;
}
