import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { STATION_TYPES } from '../../data/printing.mock';
import { Station, StationType } from '../../data/printing.model';
import { PrintingStore } from '../../data/printing.store';

@Component({
  selector: 'app-stations',
  imports: [ReactiveFormsModule, Modal],
  templateUrl: './stations.html',
  host: { class: 'block' },
})
export class Stations {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  store = inject(PrintingStore);

  types = STATION_TYPES;
  type = Object.fromEntries(STATION_TYPES.map((t) => [t.value, t]));

  formOpen = signal(false);
  editing = signal<Station | null>(null);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(40)]],
    type: this.fb.control<StationType>('kitchen'),
    printerId: this.fb.control<string | null>(null), // null = display only
  });

  /** "Prints to …", or display only when it has no printer */
  printsTo(s: Station) {
    const p = this.store.printer(s.printerId);
    return p ? `Prints to ${p.name}` : 'Display only (no printer)';
  }

  invalid(c: AbstractControl) {
    return c.invalid && (c.touched || c.dirty);
  }

  field(c: AbstractControl) {
    return (
      'w-full h-10 px-4 rounded-xl bg-white border focus:outline-none text-sm transition-colors ' +
      (this.invalid(c) ? 'border-red-500' : 'border-gray-200 focus:border-[#00c066]')
    );
  }

  // ---------- Actions ----------
  add() {
    this.editing.set(null);
    this.form.reset();
    this.formOpen.set(true);
  }

  edit(s: Station) {
    this.editing.set(s);
    this.form.reset({ name: s.name, type: s.type, printerId: s.printerId });
    this.formOpen.set(true);
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const station: Station = {
      id: this.editing()?.id ?? this.store.nextStationId(),
      name: v.name.trim(),
      type: v.type,
      printerId: v.printerId,
    };
    this.store.saveStation(station);
    this.formOpen.set(false);
    this.toast.success('Station saved', `${station.name} station has been saved.`);
  }

  async remove(s: Station) {
    const ok = await this.confirm.ask({
      title: 'Delete station?',
      message: `Remove the ${s.name} station? Menu items sent to it must be moved to another station first.`,
      confirmText: 'Delete',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    this.store.removeStation(s.id);
    this.toast.success('Station deleted', `${s.name} has been removed.`);
  }
}
