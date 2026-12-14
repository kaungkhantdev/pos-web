export type Currency = 'THB' | 'USD' | 'EUR';
export type PaperSize = '80mm' | '58mm';

export interface Store {
  id: number;
  name: string;
  address: string;
  phone: string;
  taxId: string;
  currency: Currency;
  taxRate: number; // percent: 7 = 7%
  pricesIncludeTax: boolean;
  receiptHeader: string | null;
  receiptFooter: string | null;
  paperSize: PaperSize | null;
  receiptCopies: number;
  autoPrintTicket: boolean;
  autoPrintReceipt: boolean;
  openDrawerOnCash: boolean;
}

export type StoreRequest = Omit<Store, 'id'>;
