export type StationType = 'kitchen' | 'bar';

export const STATION_TYPES: { value: StationType; label: string; badge: string }[] = [
  { value: 'kitchen', label: 'Kitchen', badge: 'bg-amber-50 text-amber-700' },
  { value: 'bar', label: 'Bar', badge: 'bg-sky-50 text-sky-700' },
];

export interface Station {
  id: number;
  name: string;
  type: StationType;
  printerId: string | null; // null = display only (KDS)
}
