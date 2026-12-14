import { Currency, PaperSize, Store, StoreRequest } from '../../../core/store/store.model';
import { ApiError } from '../../../core/api/api.types';

export interface SettingsFormValue {
  shop: { name: string; address: string; phone: string; currency: Currency };
  tax: { rate: number; taxId: string; inclusive: boolean };
  receipt: { header: string; footer: string };
  payments: { cash: boolean; card: boolean; qr: boolean };
  printer: {
    receipt: string;
    kitchen: string;
    paper: PaperSize;
    copies: number;
    autoKitchen: boolean;
    autoReceipt: boolean;
    cashDrawer: boolean;
  };
}

export type LocalSettings = Pick<SettingsFormValue, 'payments'> & { receiptPrinterId: string };

export const LOCAL_DEFAULTS: LocalSettings = {
  payments: { cash: true, card: true, qr: true },
  receiptPrinterId: '',
};

export function toForm(s: Store, local: LocalSettings)
{
  return {
    shop: { name: s.name, address: s.address, phone: s.phone, currency: s.currency },
    tax: { rate: s.taxRate, taxId: s.taxId, inclusive: s.pricesIncludeTax },
    receipt: { header: s.receiptHeader ?? '', footer: s.receiptFooter ?? '' },
    payments: { ...local.payments },
    printer: {
      receipt: local.receiptPrinterId,
      kitchen: '',
      paper: s.paperSize ?? '80mm',
      copies: s.receiptCopies,
      autoKitchen: s.autoPrintTicket,
      autoReceipt: s.autoPrintReceipt,
      cashDrawer: s.openDrawerOnCash,
    },
  };
}

export function toRequest(v: SettingsFormValue): StoreRequest {
  return {
    name: v.shop.name.trim(),
    address: v.shop.address.trim(),
    phone: v.shop.phone.trim(),
    taxId: v.tax.taxId.trim(),
    currency: v.shop.currency,
    taxRate: v.tax.rate,
    pricesIncludeTax: v.tax.inclusive,
    receiptHeader: v.receipt.header.trim() || null,
    receiptFooter: v.receipt.footer.trim() || null,
    paperSize: v.printer.paper,
    receiptCopies: v.printer.copies,
    autoPrintTicket: v.printer.autoKitchen,
    autoPrintReceipt: v.printer.autoReceipt,
    openDrawerOnCash: v.printer.cashDrawer,
  };
}

export function toLocal(v: SettingsFormValue): LocalSettings {
  return { payments: { ...v.payments }, receiptPrinterId: v.printer.receipt };
}

const FIELD_PATH: Record<string, string> = {
  name: 'shop.name',
  address: 'shop.address',
  phone: 'shop.phone',
  currency: 'shop.currency',
  taxId: 'tax.taxId',
  taxRate: 'tax.rate',
  pricesIncludeTax: 'tax.inclusive',
  receiptHeader: 'receipt.header',
  receiptFooter: 'receipt.footer',
  paperSize: 'printer.paper',
  receiptCopies: 'printer.copies',
  autoPrintTicket: 'printer.autoKitchen',
  autoPrintReceipt: 'printer.autoReceipt',
  openDrawerOnCash: 'printer.cashDrawer',
};

export function toFormError(e: unknown): unknown {
  if (!(e instanceof ApiError)) return e;
  return new ApiError(
    e.status,
    e.code,
    e.message,
    e.details.map((d) => ({ ...d, field: FIELD_PATH[d.field] ?? d.field })),
  );
}
