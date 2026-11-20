export type StationType = 'kitchen' | 'bar';

export interface Station {
  id: number;
  name: string;
  type: StationType;
  printerId: number | null;
}

export interface StationRequest {
  name: string;
  type: StationType;
  printerId: number | null;
}
