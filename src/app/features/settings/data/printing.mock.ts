import { Printer, PrinterConnection, PrinterPurpose, Station, StationType } from './printing.model';

// TODO: replace with data/printing.service.ts
//   GET/POST/PUT/DELETE /api/printers, POST /api/printers/{id}/test
//   GET/POST/PUT/DELETE /api/stations
export const PRINTERS: Printer[] = [
  {
    id: 'epson-t88',
    name: 'EPSON TM-T88VI (Counter)',
    purpose: 'receipt',
    connection: 'network',
    ip: '192.168.1.40',
    port: 9100,
    paperSize: '80mm',
    online: true,
  },
  {
    id: 'epson-u220',
    name: 'EPSON TM-U220 (Kitchen)',
    purpose: 'kitchen',
    connection: 'network',
    ip: '192.168.1.41',
    port: 9100,
    paperSize: '80mm',
    online: true,
  },
  {
    id: 'star-l200',
    name: 'Star SM-L200 (Bar)',
    purpose: 'bar',
    connection: 'bluetooth',
    paperSize: '58mm',
    online: false,
  },
];

export const STATIONS: Station[] = [
  { id: 1, name: 'Kitchen', type: 'kitchen', printerId: 'epson-u220' },
  { id: 2, name: 'Bar', type: 'bar', printerId: 'star-l200' },
];

export const PURPOSES: { value: PrinterPurpose; label: string; option: string; badge: string }[] = [
  {
    value: 'receipt',
    label: 'Receipt',
    option: 'Receipts',
    badge: 'bg-[#00c066]/10 text-[#00994f]',
  },
  {
    value: 'kitchen',
    label: 'Kitchen',
    option: 'Kitchen tickets',
    badge: 'bg-amber-50 text-amber-700',
  },
  { value: 'bar', label: 'Bar', option: 'Bar tickets', badge: 'bg-sky-50 text-sky-700' },
];

export const CONNECTIONS: {
  value: PrinterConnection;
  label: string;
  option: string;
  icon: string;
}[] = [
  { value: 'network', label: 'Network', option: 'Network (LAN / Wi-Fi)', icon: 'hgi-wifi-01' },
  { value: 'usb', label: 'USB', option: 'USB', icon: 'hgi-usb' },
  { value: 'bluetooth', label: 'Bluetooth', option: 'Bluetooth', icon: 'hgi-bluetooth' },
];

export const STATION_TYPES: { value: StationType; label: string; badge: string }[] = [
  { value: 'kitchen', label: 'Kitchen', badge: 'bg-amber-50 text-amber-700' },
  { value: 'bar', label: 'Bar', badge: 'bg-sky-50 text-sky-700' },
];

export const PDF_PRINTER = { id: 'pdf', label: 'Save as PDF' };
