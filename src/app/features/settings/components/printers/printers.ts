import { Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal } from '../../../../shared/components/modal/modal';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { PaperSize } from '../../../../core/settings/settings.model';
import { PAPER_SIZES } from '../../settings.options';
import { CONNECTIONS, PURPOSES } from '../../data/printing.mock';
import { Printer, PrinterConnection, PrinterPurpose } from '../../data/printing.model';
import { PrintingStore } from '../../data/printing.store';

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
  store = inject(PrintingStore);

  /** the saved receipt printer can't be deleted */
  receiptPrinterId = input('');

  purposes = PURPOSES;
  connections = CONNECTIONS;
  paperSizes = PAPER_SIZES;
  purpose = Object.fromEntries(PURPOSES.map((p) => [p.value, p]));
  connection = Object.fromEntries(CONNECTIONS.map((c) => [c.value, c]));

  formOpen = signal(false);
  editing = signal<Printer | null>(null);
  isNetwork = signal(true);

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
    const parts = [this.connection[p.connection].label];
    if (p.connection === 'network' && p.ip) parts.push(`${p.ip}:${p.port ?? 9100}`);
    parts.push(p.paperSize.replace('mm', ' mm'));
    return parts.join(' · ');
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
    this.editing.set(p);
    this.form.reset({
      name: p.name,
      purpose: p.purpose,
      paperSize: p.paperSize,
      connection: p.connection,
      ip: p.ip ?? '',
      port: p.port ?? 9100,
    });
    this.syncConnection(p.connection);
    this.formOpen.set(true);
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const net = v.connection === 'network';
    const current = this.editing();
    const printer: Printer = {
      id: current?.id ?? `printer-${Date.now()}`,
      name: v.name.trim(),
      purpose: v.purpose,
      connection: v.connection,
      paperSize: v.paperSize,
      online: current?.online ?? true,
      ...(net ? { ip: v.ip.trim(), port: v.port ?? 9100 } : {}),
    };
    this.store.savePrinter(printer);
    this.formOpen.set(false);
    this.toast.success('Printer saved', `${printer.name} is ready to use.`);
  }

  testPrint(p: Printer) {
    if (!p.online) {
      this.toast.error(
        'Printer offline',
        `${p.name} isn't responding. Check it's on and connected.`,
      );
      return;
    }
    // TODO: POST /api/printers/{id}/test
    this.toast.info('Test page sent', `Check ${p.name} for the test page.`);
  }

  async remove(p: Printer) {
    if (p.id === this.receiptPrinterId()) {
      this.toast.error(
        'Printer in use',
        `${p.name} prints your receipts. Choose another receipt printer and save first.`,
      );
      return;
    }
    const ok = await this.confirm.ask({
      title: 'Delete printer?',
      message: `Remove ${p.name}? Stations that print to it will switch to display only.`,
      confirmText: 'Delete',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    this.store.removePrinter(p.id);
    this.toast.success('Printer deleted', `${p.name} has been removed.`);
  }
}
