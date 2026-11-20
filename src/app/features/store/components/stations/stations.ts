import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { Station, StationType } from '../../data/stations.model';
import { STATION_TYPES } from '../../data/data';
import { PrintersService } from '../../data/printers.service';
import { StationsService } from '../../data/stations.service';
import { finalize } from 'rxjs';
import { errorMessage } from '../../../../core/api/error-messages';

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
  private printerService = inject(PrintersService);
  private stationService = inject(StationsService);

  printers = this.printerService.printers;
  stations = this.stationService.stations;

  formOpen = signal(false);
  editing = signal<Station | null>(null);
  saving = signal(false);

  ngOnInit() {
    this.stationService.load().subscribe({
      error: (e) => this.toast.error("Couldn't load stations", errorMessage(e)),
    });
  }

  types = STATION_TYPES;

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(40)]],
    type: this.fb.control<StationType>('kitchen'),
    printerId: this.fb.control<number | null>(null),
  });

  printsTo(s: Station) {
    const p = this.printerService.printer(s.printerId);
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
    const payload = this.form.getRawValue();
    const editing = this.editing();
    const request = editing
      ? this.stationService.update(editing.id, payload)
      : this.stationService.create(payload);
    this.saving.set(true);

    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.toast.success(editing ? 'Station updated' : 'Station added');
        this.formOpen.set(false);
      },
      error: (err) => this.toast.error('Station not saved', err.message),
    });
  }

  async remove(s: Station) {
    const ok = await this.confirm.ask({
      title: 'Delete station?',
      message: `Remove the ${s.name} station? Menu items sent to it must be moved to another station first.`,
      confirmText: 'Delete',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    this.toast.success('Station deleted', `${s.name} has been removed.`);
  }
}
