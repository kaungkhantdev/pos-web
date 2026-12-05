import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { debounceTime, distinctUntilChanged, finalize, map, of } from 'rxjs';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ApiError } from '../../../../core/api/api.types';
import { errorMessage } from '../../../../core/api/error-messages';
import { applyFieldErrors } from '../../../../core/api/form-errors';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { OrderTypeLabelPipe } from '../../../../shared/pipes/order-type-label.pipe';
import { Customer, CustomerRequest } from '../../data/customer.modal';
import { CustomerService } from '../../data/customer.service';

const PAGE_SIZE = 20;
const HISTORY_SIZE = 50;
/** same rule as pos-api CustomerRequest */
const THAI_PHONE = /^0\d{1,2}-?\d{3}-?\d{3,4}$/;
const TONES = [
  'bg-[#00c066]/10 text-[#00994f]',
  'bg-blue-50 text-blue-500',
  'bg-amber-50 text-amber-500',
  'bg-purple-50 text-purple-500',
];

@Component({
  selector: 'app-customers',
  imports: [ReactiveFormsModule, DatePipe, HeaderTools, Modal, BahtPipe, OrderTypeLabelPipe],
  templateUrl: './customers.html',
  host: { class: 'block' },
})
export class Customers {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private customerService = inject(CustomerService);

  // ---------- URL = source of truth: /customers?q=anong&page=2 ----------
  private queryParams = toSignal(this.route.queryParamMap, { requireSync: true });

  /** page is 1-based in the URL, 0-based for the API */
  readonly query = computed(() => {
    const p = this.queryParams();
    return {
      search: p.get('q') ?? '',
      page: Math.max(0, (Number(p.get('page')) || 1) - 1),
    };
  });

  readonly list = rxResource({
    params: () => this.query(),
    stream: ({ params }) =>
      this.customerService.list({
        page: params.page,
        size: PAGE_SIZE,
        search: params.search || undefined,
      }),
  });

  readonly rows = computed(() => (this.list.hasValue() ? this.list.value().items : []));
  readonly pagination = computed(() =>
    this.list.hasValue() ? this.list.value().pagination : null,
  );
  readonly loading = this.list.isLoading;

  // ---------- Search ----------
  readonly searchControl = new FormControl(this.query().search, { nonNullable: true });

  private searchToUrl = this.searchControl.valueChanges
    .pipe(
      map((v) => v.trim()),
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(),
    )
    .subscribe((q) => this.setQuery({ q: q || null, page: null }, true));

  // ---------- Paging ----------
  goToPage(page: number) {
    return this.setQuery({ page: page > 0 ? page + 1 : null });
  }

  private setQuery(params: Params, replaceUrl = false) {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  // ---------- Avatar ----------
  initials(c: Customer) {
    const parts = c.fullName.trim().split(/\s+/);
    return (
      (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
    ).toUpperCase();
  }

  tone(c: Customer) {
    return TONES[(c.id - 1) % TONES.length];
  }

  // ---------- Create / edit ----------
  formOpen = signal(false);
  editing = signal<Customer | null>(null);
  saving = signal(false);

  form = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    phone: ['', [Validators.required, Validators.pattern(THAI_PHONE)]],
    email: ['', [Validators.email, Validators.maxLength(120)]],
  });

  invalid(c: AbstractControl) {
    return c.invalid && c.touched;
  }

  openCreate() {
    this.editing.set(null);
    this.form.reset({ fullName: '', phone: '', email: '' });
    this.formOpen.set(true);
  }

  openEdit(c: Customer) {
    this.editing.set(c);
    this.form.reset({ fullName: c.fullName, phone: c.phone, email: c.email ?? '' });
    this.formOpen.set(true);
  }

  save() {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const request: CustomerRequest = {
      fullName: raw.fullName.trim(),
      phone: raw.phone.trim(),
      email: raw.email.trim() || null,
    };
    const current = this.editing();

    this.saving.set(true);
    (current
      ? this.customerService.update(current.id, request)
      : this.customerService.create(request)
    )
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          current
            ? this.toast.success('Changes saved', 'The customer details have been updated.')
            : this.toast.success(
                'Customer added',
                `${saved.fullName} has been added to your list.`,
              );
          this.formOpen.set(false);
          this.list.reload();
        },
        error: (e) => {
          if (e instanceof ApiError && e.code === 'CUSTOMER_PHONE_EXISTS') {
            this.form.controls.phone.setErrors({ duplicate: true });
            this.form.controls.phone.markAsTouched();
            return;
          }
          applyFieldErrors(this.form, e);
          this.toast.error('Customer not saved', errorMessage(e));
        },
      });
  }

  // ---------- History ----------
  historyOpen = signal(false);
  viewing = signal<Customer | null>(null);

  /** loads when the modal opens, for the customer being viewed */
  readonly history = rxResource({
    params: () => (this.historyOpen() ? this.viewing() : null),
    stream: ({ params }) =>
      params ? this.customerService.orders(params.id, { page: 0, size: HISTORY_SIZE }) : of(null),
  });
  readonly historyRows = computed(() =>
    this.history.hasValue() ? (this.history.value()?.items ?? []) : [],
  );

  openHistory(c: Customer) {
    this.viewing.set(c);
    this.historyOpen.set(true);
  }

  // ---------- Delete ----------
  async remove(c: Customer) {
    const ok = await this.confirm.ask({
      title: 'Delete customer?',
      message: `Are you sure you want to delete ${c.fullName}? Their past orders stay in your reports as walk-ins.`,
      confirmText: 'Delete',
      cancelText: 'Dismiss',
      confirmIcon: 'hgi-delete-02',
    });
    if (!ok) return;
    this.customerService.delete(c.id).subscribe({
      next: () => {
        this.toast.success('Customer deleted', `${c.fullName} has been removed.`);
        const page = this.pagination();
        // the last row of a page: go back one page instead of showing an empty one
        if (page && page.page > 0 && this.rows().length === 1) this.goToPage(page.page - 1);
        else this.list.reload();
      },
      error: (e) => this.toast.error('Customer not deleted', errorMessage(e)),
    });
  }
}
