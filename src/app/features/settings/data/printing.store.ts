import { Service, signal } from '@angular/core';
import { PRINTERS, STATIONS } from './printing.mock';
import { Printer, Station } from './printing.model';

/** printers and stations; changes save straight away, not with the settings form */
@Service()
export class PrintingStore {
  private printerList = signal<Printer[]>(structuredClone(PRINTERS));
  private stationList = signal<Station[]>(structuredClone(STATIONS));

  readonly printers = this.printerList.asReadonly();
  readonly stations = this.stationList.asReadonly();

  printer(id: string | null): Printer | undefined {
    return id ? this.printerList().find((p) => p.id === id) : undefined;
  }

  // TODO: POST /api/printers (new) or PUT /api/printers/{id}
  savePrinter(p: Printer) {
    this.printerList.update((list) =>
      list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p],
    );
  }

  // TODO: DELETE /api/printers/{id}; the API moves its stations to display only
  removePrinter(id: string) {
    this.printerList.update((list) => list.filter((p) => p.id !== id));
    this.stationList.update((list) =>
      list.map((s) => (s.printerId === id ? { ...s, printerId: null } : s)),
    );
  }

  // TODO: POST /api/stations (new) or PUT /api/stations/{id}
  saveStation(s: Station) {
    this.stationList.update((list) =>
      list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s],
    );
  }

  // TODO: DELETE /api/stations/{id} (refused by the API while menu items still use it)
  removeStation(id: number) {
    this.stationList.update((list) => list.filter((s) => s.id !== id));
  }

  nextStationId() {
    return Math.max(0, ...this.stationList().map((s) => s.id)) + 1;
  }
}
