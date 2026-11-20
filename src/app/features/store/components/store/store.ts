import { Component, ElementRef, computed, effect, inject, signal } from '@angular/core';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import {
  CURRENCIES,
  PAPER_SIZES,
  PAYMENT_OPTIONS,
  PRINT_TOGGLES,
  SAMPLE_LINES,
} from '../../store.options';
import { Printers } from '../printers/printers';
import { Stations } from '../stations/stations';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { ToastService } from '../../../../core/notify/toast.service';
import { StoreService } from '../../../../core/store/store.service';
import { Currency, PaperSize } from '../../../../core/store/store.model';
import {
  LOCAL_DEFAULTS,
  LocalSettings,
  SettingsFormValue,
  toForm,
  toFormError,
  toLocal,
  toRequest,
} from '../../data/store.form';
import { firstValueFrom } from 'rxjs';
import { applyFieldErrors } from '../../../../core/api/form-errors';
import { PrintersService } from '../../data/printers.service';

const PHONE = /^0\d{1,2}-?\d{3}-?\d{3,4}$/;
const TAX_ID = /^\d{13}$/; // Thai tax ID
const round2 = (n: number) => Math.round(n * 100) / 100;

/** at least one payment method must stay on */
const atLeastOne = (g: AbstractControl): ValidationErrors | null =>
  Object.values((g as FormGroup).controls).some((c) => c.value) ? null : { noneSelected: true };

@Component({
  selector: 'app-store',
  imports: [ReactiveFormsModule, DecimalPipe, NgTemplateOutlet, HeaderTools, Printers, Stations],
  templateUrl: './store.html',
  host: {
    class: 'block',
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
})
export class Store implements HasUnsavedChanges {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private store = inject(StoreService);
  private printerService = inject(PrintersService);
  private host: ElementRef<HTMLElement> = inject(ElementRef);

  currencies = CURRENCIES;
  paymentOptions = PAYMENT_OPTIONS;
  printToggles = PRINT_TOGGLES;

  receiptPrinters = this.printerService.printers;

  saving = signal(false);
  private local = signal<LocalSettings>(LOCAL_DEFAULTS);

  savedReceiptId = signal('');

  form = this.fb.group({
    shop: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(60)]],
      address: ['', Validators.maxLength(160)],
      phone: ['', Validators.pattern(PHONE)],
      currency: this.fb.control<Currency>('THB'),
    }),
    tax: this.fb.group({
      rate: this.fb.control<number | null>(7, [
        Validators.required,
        Validators.min(0),
        Validators.max(30),
      ]),
      taxId: ['', Validators.pattern(TAX_ID)],
      inclusive: [false],
    }),
    receipt: this.fb.group({
      header: ['', Validators.maxLength(48)],
      footer: ['', Validators.maxLength(48)],
    }),
    payments: this.fb.group({ cash: [true], card: [true], qr: [true] }, { validators: atLeastOne }),
    printer: this.fb.group({
      receipt: [''],
      paper: this.fb.control<PaperSize>('80mm'), // follows the receipt printer's paper size
      copies: this.fb.control<number | null>(1, [
        Validators.required,
        Validators.min(1),
        Validators.max(5),
      ]),
      autoKitchen: [true],
      autoReceipt: [true],
      cashDrawer: [true],
    }),
  });

  private changes = toSignal(this.form.valueChanges, { initialValue: null });
  dirty = computed(() => (this.changes(), this.form.dirty));

  constructor() {
    // receipt paper size comes from the chosen printer
    this.form.controls.printer.controls.receipt.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.syncPaper(id));

    // no station with a printer → nothing to auto-print (changing it doesn't dirty the form)
    effect(() => {
      const c = this.form.controls.printer.controls.autoKitchen;
    });

    this.load();
  }

  private load() {
    const v = toForm(this.store.store(), this.local());
    this.form.reset(v);
    this.syncPaper(v.printer.receipt);
    this.savedReceiptId.set(v.printer.receipt);
  }

  private syncPaper(receiptId: string) {
    const paper = this.form.controls.printer.controls.paper;
  }

  invalid(c: AbstractControl) {
    return c.invalid && (c.touched || c.dirty);
  }

  /** shared input classes, red border when invalid */
  field(c: AbstractControl) {
    return (
      'w-full h-10 px-4 rounded-xl bg-white border focus:outline-none text-sm transition-colors ' +
      (this.invalid(c) ? 'border-red-500' : 'border-gray-200 focus:border-[#00c066]')
    );
  }

  preview = computed(() => {
    this.changes();
    const v = this.form.getRawValue();
    const rate = v.tax.rate ?? 0;
    const subtotal = SAMPLE_LINES.reduce((s, l) => s + l.price * l.qty, 0);
    const tax = v.tax.inclusive
      ? round2((subtotal * rate) / (100 + rate))
      : round2((subtotal * rate) / 100);
    const paper = PAPER_SIZES.find((p) => p.value === v.printer.paper)!;
    return {
      v,
      rate,
      lines: SAMPLE_LINES,
      subtotal,
      tax,
      total: v.tax.inclusive ? subtotal : round2(subtotal + tax),
      symbol: CURRENCIES.find((c) => c.value === v.shop.currency)?.symbol ?? '',
      width: paper.value === '80mm' ? 'w-[280px]' : 'w-[210px]',
      chars: paper.chars,
    };
  });

  async save() {
    if (this.form.invalid) {
      this.showInvalid();
      return;
    }
    this.saving.set(true);

    try {
      const value = this.form.getRawValue() as SettingsFormValue;
      const saved = await firstValueFrom(this.store.update(toRequest(value)));
      this.local.set(toLocal(value));

      this.form.reset(toForm(saved, this.local()));
      this.savedReceiptId.set(value.printer.receipt);
      this.toast.success('Store saved', 'Your changes have been saved.');
    } catch (e) {
      applyFieldErrors(this.form, toFormError(e));
      if (this.form.invalid) this.showInvalid();
      else this.toast.error('Not saved', 'Something went wrong. Please try again.');
    } finally {
      this.saving.set(false);
    }
  }

  revert() {
    this.load();
  }

  hasUnsavedChanges() {
    return this.form.dirty;
  }

  onBeforeUnload(e: BeforeUnloadEvent) {
    if (this.form.dirty) e.preventDefault();
  }

  protected readonly console = console;

  private showInvalid() {
    this.form.markAllAsTouched();
    this.toast.error('Check the form', 'Some store need fixing before they can be saved.');
    this.host.nativeElement
      .querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid, textarea.ng-invalid')
      ?.focus();
  }
}
