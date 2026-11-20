import { PaperSize } from '../../../core/store/store.model';

export type PrinterPurpose = 'receipt' | 'kitchen' | 'bar';
export type PrinterConnection = 'usb' | 'network' | 'bluetooth';

export interface Printer {
  id: number;
  storeId: number;
  storeName: string;
  name: string;
  connection: PrinterConnection;
  purpose: PrinterPurpose;
}

export interface PrinterRequest {
  name: string;
  connection: PrinterConnection;
  purpose: PrinterPurpose;
}
