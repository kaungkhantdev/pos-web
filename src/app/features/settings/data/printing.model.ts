import { PaperSize } from '../../../core/settings/settings.model';

export type PrinterPurpose = 'receipt' | 'kitchen' | 'bar';
export type PrinterConnection = 'usb' | 'network' | 'bluetooth';
export type StationType = 'kitchen' | 'bar';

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

export interface Station {
  id: number;
  name: string;
  type: StationType;
  printerId: string | null; // null = display only (KDS)
}
