import { Station, StationType } from './stations.model';
import { PrinterConnection, PrinterPurpose } from './printers.model';

export const STATIONS: Station[] = [
  { id: 1, name: 'Kitchen', type: 'kitchen', printerId: 2 },
  { id: 2, name: 'Bar', type: 'bar', printerId: 1 },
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
