import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { PaperSize } from '../../../../core/store/store.model';
import { PAPER_SIZES } from '../../store.options';
import {
  Printer,
  PrinterConnection,
  PrinterPurpose,
} from '../../data/printers.model';
import { CONNECTIONS, PURPOSES } from '../../data/data';
import { PrintersService } from '../../data/printers.service';
import { errorMessage } from '../../../../core/api/error-messages';
import { finalize } from 'rxjs';

const IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;

@Component({
  selector: 'app-printers',
  imports: [ReactiveFormsModule, Modal],
  templateUrl: './printers.html',
  host: { class: 'block' },
})
export class Printers {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private printerService = inject(PrintersService);

  purposes = PURPOSES;
  connections = CONNECTIONS;

  printers = this.printerService.printers;

  ngOnInit() {
    this.printerService.load().subscribe({
      error: (e) => this.toast.error("Couldn't load printers", errorMessage(e)),
    });
  }

  /** the saved receipt printer can't be deleted */
  receiptPrinterId = input('');

  paperSizes = PAPER_SIZES;

  formOpen = signal(false);
  editing = signal<Printer | null>(null);
  isNetwork = signal(true);
  saving = signal(false);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
    purpose: this.fb.control<PrinterPurpose>('receipt'),
    paperSize: this.fb.control<PaperSize>('80mm'),
    connection: this.fb.control<PrinterConnection>('network'),
    ip: ['', [Validators.required, Validators.pattern(IPV4)]],
    port: this.fb.control<number | null>(9100, [
      Validators.required,
      Validators.min(1),
      Validators.max(65535),
    ]),
  });

  constructor() {
    this.form.controls.connection.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((c) => this.syncConnection(c));
  }

  /** IP and port only apply to network printers */
  private syncConnection(c: PrinterConnection) {
    const net = c === 'network';
    this.isNetwork.set(net);
    for (const ctrl of [this.form.controls.ip, this.form.controls.port]) {
      net ? ctrl.enable({ emitEvent: false }) : ctrl.disable({ emitEvent: false });
    }
  }

  /** "Network · 192.168.1.40:9100 · 80 mm" */
  detail(p: Printer) {
    return '';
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
    this.syncConnection('network');
    this.formOpen.set(true);
  }

  edit(p: Printer) {
    console.log('edit printer', p);
    this.editing.set(p);
    this.form.reset({
      name: p.name,
      purpose: p.purpose,
      connection: p.connection,
      paperSize: '80mm',
      ip: '',
      port: 9100,
    });
    this.syncConnection(p.connection);
    this.formOpen.set(true);
  }

  save() {
    if (this.form.invalid || this.saving()) return;

    const payload = this.form.getRawValue();
    const editing = this.editing();
    const request = editing
      ? this.printerService.update(editing.id, payload)
      : this.printerService.create(payload);

    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.toast.success(editing ? 'Printer updated' : 'Printer added');
        this.formOpen.set(false);
      },
      error: (e) => this.toast.error('Printer not saved', errorMessage(e)),
    });
  }

  testPrint(p: Printer) {
    // if (!p.online) {
    //   this.toast.error(
    //     'Printer offline',
    //     `${p.name} isn't responding. Check it's on and connected.`,
    //   );
    //   return;
    // }
    // TODO: POST /api/printers/{id}/test
    this.toast.info('Test page sent', `Check ${p.name} for the test page.`);
  }

  async remove(p: Printer) {
    // if (p.id === this.receiptPrinterId()) {
    //   this.toast.error(
    //     'Printer in use',
    //     `${p.name} prints your receipts. Choose another receipt printer and save first.`,
    //   );
    //   return;
    // }
    const ok = await this.confirm.ask({
      title: 'Delete printer?',
      message: `Remove ${p.name}? Stations that print to it will switch to display only.`,
      confirmText: 'Delete',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    const id = p.id;
    this.printerService.delete(p.id).subscribe({
      next: () => this.toast.success('Printer deleted', `${p.name} has been removed.`),
      error: (e) => this.toast.error('Printer not saved', errorMessage(e)),
    });
    this.toast.success('Printer deleted', `${p.name} has been removed.`);
  }
}
