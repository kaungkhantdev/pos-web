import { PaperSize } from '../../../core/store/store.model';

export type PrinterPurpose = 'receipt' | 'kitchen' | 'bar';
export type PrinterConnection = 'usb' | 'network' | 'bluetooth';


export interface Printer {
  // API ids are numbers; strings here so they match ShopSettings.printer.receipt
  id: string;
  name: string;
  purpose: PrinterPurpose;
  connection: PrinterConnection;
  ip?: string; // network only
  port?: number; // network only
  paperSize: PaperSize;
  online: boolean;
}
