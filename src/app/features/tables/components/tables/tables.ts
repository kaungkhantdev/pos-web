import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, finalize, map, Observable, of } from 'rxjs';
import { Router } from '@angular/router';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HeaderTools } from '../../../../shared/components/header-tools/header-tools';
import { Modal } from '../../../../shared/components/modal/modal';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { errorMessage } from '../../../../core/api/error-messages';
import { ApiError } from '../../../../core/api/api.types';
import { CustomerService } from '../../../customers/data/customer.service';
import { Customer } from '../../../customers/data/customer.modal';
import { TableService } from '../../data/table.service';
import { DiningTable, Section, SECTIONS, STATUS_STYLE, TableStatus } from '../../data/table.modal';

const round2 = (n: number) => Math.round(n * 100) / 100;
const baht = (n: number) => '฿' + n.toLocaleString('en-US');

@Component({
  selector: 'app-tables',
  imports: [ReactiveFormsModule, HeaderTools, Modal, BahtPipe],
  templateUrl: './tables.html',
  styleUrl: './tables.css',
  host: { class: 'block' },
})
export class Tables {
  private fb = inject(FormBuilder).nonNullable;
  private router = inject(Router);
  protected auth = inject(AuthService);
  /** seat, move, merge, reserve; the floor plan itself needs settings */
  canServe = computed(() => this.auth.can('pos'));
  canEditFloor = computed(() => this.auth.can('settings'));
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private tableService = inject(TableService);
  private customerService = inject(CustomerService);

  sections = SECTIONS;
  style = STATUS_STYLE;

  now = signal(Date.now());
  /** GET /api/v1/dining-table: the whole floor, reloaded after every action */
  readonly floorPlan = rxResource({ stream: () => this.tableService.floor() });
  tables = computed(() => (this.floorPlan.hasValue() ? this.floorPlan.value() : []));
  loading = this.floorPlan.isLoading;
  section = signal<Section>('main_hall');
  /** a table action is waiting for the API */
  busy = signal(false);

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  /** runs a table action, then reloads the floor; errors become a toast */
  private act<T>(call: Observable<T>, done: (result: T) => void, failTitle: string) {
    if (this.busy()) return;
    this.busy.set(true);
    call.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (result) => {
        done(result);
        this.floorPlan.reload();
      },
      error: (e) => {
        this.toast.error(failTitle, errorMessage(e));
        this.floorPlan.reload();
      },
    });
  }

  // ---------- Derived ----------
  byId = computed(() => new Map(this.tables().map((t) => [t.id, t])));
  floor = computed(() => this.tables().filter((t) => t.section === this.section()));
  free = computed(() => this.tables().filter((t) => t.status === 'available'));
  /** tables with an open bill that are not already merged into another */
  billable = computed(() =>
    this.tables().filter(
      (t) => (t.status === 'occupied' || t.status === 'billing') && !t.mergedInto,
    ),
  );

  stats = computed(() => {
    const count = (s: TableStatus) => this.tables().filter((t) => t.status === s).length;
    return (['available', 'occupied', 'reserved', 'billing'] as TableStatus[]).map((s) => ({
      label: this.style[s].label,
      icon: this.style[s].icon,
      value: count(s),
    }));
  });

  sectionCount(s: Section) {
    return this.tables().filter((t) => t.section === s).length;
  }

  minutes(t: DiningTable) {
    return t.seatedAt ? Math.max(Math.floor((this.now() - t.seatedAt) / 60_000), 0) : 0;
  }

  /** small line under the seats, same wording as the kit */
  detail(t: DiningTable): string {
    if (t.mergedInto) return `Merged with ${this.byId().get(t.mergedInto)?.name ?? '—'}`;
    switch (t.status) {
      case 'occupied':
        return `${baht(t.bill ?? 0)} · ${this.minutes(t)}m · ${t.guests ?? 0} guests`;
      case 'billing':
        return `${baht(t.bill ?? 0)} · bill requested`;
      case 'reserved':
        return t.reservation ? `${t.reservation.time} · ${t.reservation.name}` : '';
      default:
        return '';
    }
  }

  // ---------- Table actions ----------
  actionsOpen = signal(false);
  selectedId = signal<number | null>(null);
  selected = computed(() => this.byId().get(this.selectedId() ?? -1) ?? null);
  /** where the shared bill lives (itself, or the table it was merged into) */
  billHolder = computed(() => {
    const t = this.selected();
    return t?.mergedInto ? (this.byId().get(t.mergedInto) ?? t) : t;
  });
  hasBill = computed(() => {
    const s = this.billHolder()?.status;
    return s === 'occupied' || s === 'billing';
  });

  open(t: DiningTable) {
    this.selectedId.set(t.id);
    this.actionsOpen.set(true);
  }

  openOrder() {
    const t = this.billHolder();
    if (!t) return;
    this.actionsOpen.set(false);
    this.router.navigate(['/pos'], { queryParams: { table: t.name } });
  }

  /** a table with an unpaid order can't be freed: take payment or move the order first */
  async markFree() {
    const t = this.billHolder();
    if (!t || this.hasBill()) return;
    const message =
      t.status === 'reserved'
        ? `The reservation for ${t.reservation?.name} at ${t.reservation?.time} will be cancelled.`
        : `${t.name} will be marked as available.`;
    const ok = await this.confirm.ask({
      title: `Free table ${t.name}?`,
      message,
      confirmText: 'Mark free',
      confirmIcon: 'hgi-checkmark-circle-02',
      tone: 'warning',
    });
    if (!ok) return;
    this.act(
      this.tableService.free(t.id),
      () => {
        this.actionsOpen.set(false);
        this.toast.success('Table freed', `${t.name} is now available.`);
      },
      'Table not freed',
    );
  }

  // ---------- Transfer ----------
  transferOpen = signal(false);
  transferTo = signal<number | null>(null);

  openTransfer() {
    this.transferTo.set(null);
    this.actionsOpen.set(false);
    this.transferOpen.set(true);
  }

  transfer() {
    const from = this.billHolder();
    const toId = this.transferTo();
    if (!from || toId === null) return;
    const to = this.byId().get(toId)!;
    this.act(
      this.tableService.transfer(from.id, toId),
      () => {
        this.transferOpen.set(false);
        this.toast.success(
          'Table transferred',
          `The order has moved from ${from.name} to ${to.name}.`,
        );
      },
      'Table not transferred',
    );
  }

  // ---------- Merge ----------
  mergeOpen = signal(false);
  mergeIds = signal<number[]>([]);
  mergeTotal = computed(() =>
    this.mergeIds().reduce((s, id) => s + (this.byId().get(id)?.bill ?? 0), 0),
  );

  openMerge(from?: DiningTable | null) {
    this.mergeIds.set(from && !from.mergedInto && this.hasBill() ? [from.id] : []);
    this.actionsOpen.set(false);
    this.mergeOpen.set(true);
  }

  toggleMerge(id: number) {
    this.mergeIds.update((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  merge() {
    const ids = this.mergeIds();
    if (ids.length < 2) return;
    const host = this.byId().get(ids[0])!; // first picked holds the shared bill
    this.act(
      this.tableService.merge(ids),
      () => {
        this.mergeOpen.set(false);
        this.toast.success(
          'Tables merged',
          `The selected tables now share one bill on ${host.name}.`,
        );
      },
      'Tables not merged',
    );
  }

  // ---------- Split ----------
  splitOpen = signal(false);
  splitMode = signal<'even' | 'item'>('even'); // TODO: "by item" screen
  guests = signal<number | null>(2);
  perGuest = computed(() =>
    round2((this.billHolder()?.bill ?? 0) / Math.max(this.guests() ?? 1, 1)),
  );

  openSplit() {
    this.splitMode.set('even');
    this.guests.set(this.billHolder()?.guests || 2);
    this.actionsOpen.set(false);
    this.splitOpen.set(true);
  }

  /** split bills are worked out here; each guest then pays through Split payment (flowchart 05) */
  printSplit() {
    this.splitOpen.set(false);
    this.toast.info('Printing bills', 'Split bills have been sent to the printer.');
  }

  // ---------- Add table ----------
  addOpen = signal(false);
  addForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(12)]],
    seats: this.fb.control<number | null>(4, [
      Validators.required,
      Validators.min(1),
      Validators.max(30),
    ]),
    section: this.fb.control<Section>('main_hall'),
  });

  invalid(c: AbstractControl) {
    return c.invalid && c.touched;
  }

  openAdd() {
    this.addForm.reset({ name: '', seats: 4, section: this.section() });
    this.addOpen.set(true);
  }

  addTable() {
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return;
    }
    const { name, seats, section } = this.addForm.getRawValue();
    const clean = name.trim();
    if (this.tables().some((t) => t.name.toLowerCase() === clean.toLowerCase())) {
      this.addForm.controls.name.setErrors({ duplicate: true });
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    this.tableService
      .create({ name: clean, seats: seats!, section })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.section.set(section);
          this.addOpen.set(false);
          this.toast.success('Table added', 'The new table is now on the floor plan.');
          this.floorPlan.reload();
        },
        error: (e) => {
          if (e instanceof ApiError && e.code === 'TABLE_NAME_EXISTS') {
            this.addForm.controls.name.setErrors({ duplicate: true });
            return;
          }
          this.toast.error('Table not added', errorMessage(e));
        },
      });
  }

  // ---------- Reserve ----------
  reserveOpen = signal(false);
  /** local date-time, e.g. 2026-12-05T18:30 */
  reserveAt = signal('');
  reserveCustomer = signal<Customer | null>(null);
  readonly customerSearch = signal('');
  private customerQuery = toSignal(
    toObservable(this.customerSearch).pipe(
      map((v) => v.trim()),
      debounceTime(250),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );
  /** search by name or phone once something is typed */
  readonly customerMatches = rxResource({
    params: () => (this.reserveOpen() ? this.customerQuery() : undefined),
    stream: ({ params }) =>
      params
        ? this.customerService.list({ page: 0, size: 8, search: params }).pipe(map((p) => p.items))
        : of([] as Customer[]),
  });

  openReserve() {
    const t = this.selected();
    if (!t || t.status !== 'available') return;
    // default: the next half hour, today
    const d = new Date(Date.now() + 30 * 60_000);
    d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    this.reserveAt.set(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
    );
    this.reserveCustomer.set(null);
    this.customerSearch.set('');
    this.actionsOpen.set(false);
    this.reserveOpen.set(true);
  }

  canReserve = computed(
    () =>
      !!this.reserveCustomer() &&
      !!this.reserveAt() &&
      new Date(this.reserveAt()).getTime() > this.now(),
  );

  reserve() {
    const t = this.selected();
    const customer = this.reserveCustomer();
    if (!t || !customer || !this.canReserve()) return;
    this.act(
      this.tableService.reserve(t.id, this.reserveAt(), customer.id),
      () => {
        this.reserveOpen.set(false);
        this.toast.success('Table reserved', `${t.name} is held for ${customer.fullName}.`);
      },
      'Table not reserved',
    );
  }
}
