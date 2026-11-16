import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { BahtPipe } from '../../../../shared/pipes/baht.pipe';
import { OrderTypeLabelPipe } from '../../../../shared/pipes/order-type-label.pipe';
import { ToastService } from '../../../../core/notify/toast.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import {
  PAY_METHODS,
  RECEIPT_PRINTER,
  REFUND_REASONS,
  STATUS_STYLE,
  TICKET_STYLE,
  TYPE_ICON,
} from '../../data/orders.mock';
import { lineTotal, orderMoney, vatIncluded } from '../../data/order-money';
import { KitchenTicket, Order, PayMethod, Payment } from '../../data/order.model';

type RefundKind = 'full' | 'partial';

// TODO: from AuthService (the signed-in manager) and a PIN check on the server
const CURRENT_STAFF = 'Somchai K.';

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const minutesBetween = (a: string, b: string) =>
  Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);

/** Order detail: right panel on desktop, full-screen sheet on phones. */
@Component({
  selector: 'app-order-detail',
  imports: [DatePipe, ReactiveFormsModule, BahtPipe, OrderTypeLabelPipe],
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.css',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class OrderDetail {
  private fb = inject(FormBuilder).nonNullable;
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  /** stays set while the panel slides out, so the content doesn't vanish */
  order = input<Order | null>(null);
  open = model(false);
  /** the order after a refund or void, for the list to save */
  changed = output<Order>();
  /** "Take payment" on an unpaid order */
  pay = output<Order>();
  closed = output<void>();

  statusStyle = STATUS_STYLE;
  ticketStyle = TICKET_STYLE;
  methods = PAY_METHODS;
  methodKeys = Object.keys(PAY_METHODS) as PayMethod[];
  typeIcon = TYPE_ICON;
  reasons = REFUND_REASONS;
  lineTotal = lineTotal;
  hhmm = hhmm;

  money = computed(() => {
    const o = this.order();
    return o ? orderMoney(o) : null;
  });
  vat = computed(() => vatIncluded(this.money()?.total ?? 0));

  private panel = viewChild<ElementRef<HTMLElement>>('panel');
  private closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');
  private refundBtn = viewChild<ElementRef<HTMLButtonElement>>('refundBtn');
  private refundFormRef = viewChild<ElementRef<HTMLFormElement>>('refundFormEl');

  constructor() {
    // Move focus into the panel when it opens
    effect(() => {
      if (this.open()) untracked(() => this.focusSoon(() => this.closeBtn()?.nativeElement));
    });
  }

  // ---------- Labels ----------
  placeLabel(o: Order) {
    if (o.type === 'dine_in') {
      const t = o.tables ?? [];
      return `${t.length > 1 ? 'Tables' : 'Table'} ${t.join(', ')}`;
    }
    return o.type === 'takeaway' ? `Queue ${o.ref}` : (o.ref ?? '');
  }

  placeField(o: Order) {
    if (o.type === 'dine_in') {
      const t = o.tables ?? [];
      return { label: t.length > 1 ? 'Tables' : 'Table', value: t.join(', ') };
    }
    return { label: o.type === 'takeaway' ? 'Queue no.' : 'Delivery no.', value: o.ref ?? '' };
  }

  ticketItems(k: KitchenTicket) {
    return k.items.map((i) => `${i.name} ×${i.qty}`).join(', ');
  }

  /** "Sent 10:04 · Served 10:21 · 17m" */
  ticketTimes(k: KitchenTicket) {
    const parts = [`${k.added ? 'Added' : 'Sent'} ${hhmm(k.sentAt)}`];
    if (k.servedAt) {
      parts.push(`Served ${hhmm(k.servedAt)}`, `${minutesBetween(k.sentAt, k.servedAt)}m`);
    } else if (k.readyAt) {
      parts.push(`Ready ${hhmm(k.readyAt)}`, `${minutesBetween(k.sentAt, k.readyAt)}m`);
    } else if (k.startedAt) {
      parts.push(`Started ${hhmm(k.startedAt)}`);
    }
    return parts.join(' · ');
  }

  paymentDetail(p: Payment) {
    if (p.amount < 0) {
      return [p.reason, p.note, p.approvedBy && `Approved by ${p.approvedBy}`]
        .filter(Boolean)
        .join(' · ');
    }
    if (p.method === 'cash' && p.cashReceived != null) {
      const change = p.cashReceived - p.amount;
      return `Received ฿${p.cashReceived.toLocaleString('en-US')} · Change ฿${change.toLocaleString('en-US')}`;
    }
    return p.ref ?? '';
  }

  abs = Math.abs;

  // ---------- Open / close ----------
  close() {
    if (!this.open()) return;
    this.refundOpen.set(false);
    this.open.set(false);
    this.closed.emit();
  }

  reprint(o: Order) {
    if (!o.receipt) return;
    // TODO: POST /api/receipts/{no}/reprint
    this.toast.success('Receipt sent to printer', `${o.receipt.no} · ${RECEIPT_PRINTER}`);
  }

  // ---------- Void ----------
  async voidOrder(o: Order) {
    const ok = await this.confirm.ask({
      tone: 'danger',
      title: `Void #${o.id}?`,
      message:
        'The order and its kitchen tickets are cancelled. This is saved to the activity log.',
      confirmText: 'Void order',
      confirmIcon: 'hgi-cancel-circle',
    });
    if (!ok) return;
    // TODO: POST /api/orders/{id}/void
    this.changed.emit({
      ...o,
      status: 'voided',
      closedAt: new Date().toISOString(),
      tickets: o.tickets.map((k) => ({ ...k, status: 'voided' })),
    });
    this.toast.success('Order voided', `#${o.id} was cancelled.`);
    this.focusSoon(() => this.closeBtn()?.nativeElement);
  }

  // ---------- Refund ----------
  refundOpen = signal(false);
  refundError = signal('');

  refundForm = this.fb.group({
    kind: 'full' as RefundKind,
    amount: this.fb.control<number | null>(null),
    method: 'cash' as PayMethod,
    reason: '',
    note: '',
    pin: '',
  });
  private refundValue = toSignal(this.refundForm.valueChanges, {
    initialValue: this.refundForm.getRawValue(),
  });

  refundAmount = computed(() => {
    const v = this.refundValue();
    const max = this.money()?.refundable ?? 0;
    return v.kind === 'full' ? max : Number(v.amount) || 0;
  });
  isPartial = computed(() => this.refundValue().kind === 'partial');

  openRefund(o: Order) {
    // default to how the customer paid
    const last = o.payments.filter((p) => p.amount > 0).pop();
    this.refundForm.reset({
      kind: 'full',
      amount: null,
      method: last?.method ?? 'cash',
      reason: '',
      note: '',
      pin: '',
    });
    this.refundError.set('');
    this.refundOpen.set(true);
    this.focusSoon(() => this.formEl()?.querySelector<HTMLElement>('input[name="kind"]:checked'));
  }

  closeRefund() {
    this.refundOpen.set(false);
    this.focusSoon(() => this.refundBtn()?.nativeElement ?? this.closeBtn()?.nativeElement);
  }

  submitRefund(o: Order) {
    const money = orderMoney(o);
    const v = this.refundForm.getRawValue();
    const amount = Math.round(this.refundAmount() * 100) / 100;

    if (!(amount > 0)) return this.fail('Enter the amount to refund.', 'amount');
    if (amount > money.refundable) {
      return this.fail(
        `You can refund up to ฿${money.refundable.toLocaleString('en-US')}.`,
        'amount',
      );
    }
    if (!v.reason) return this.fail('Choose a reason for the refund.', 'reason');
    if (!/^\d{4}$/.test(v.pin)) return this.fail('Enter the 4-digit manager PIN.', 'pin');

    // TODO: POST /api/orders/{id}/refunds { amount, method, reason, note, managerPin }
    const refund: Payment = {
      method: v.method,
      amount: -amount,
      reason: v.reason,
      note: v.note.trim() || undefined,
      approvedBy: CURRENT_STAFF,
      at: new Date().toISOString(),
      by: CURRENT_STAFF,
    };
    const next: Order = { ...o, payments: [...o.payments, refund] };
    next.status = orderMoney(next).refundable > 0 ? 'part_refunded' : 'refunded';
    this.changed.emit(next);

    this.refundOpen.set(false);
    this.toast.success(
      'Refund recorded',
      `฿${amount.toLocaleString('en-US')} refunded by ${PAY_METHODS[v.method].label.toLowerCase()} for #${o.id}.`,
    );
    this.focusSoon(() => this.refundBtn()?.nativeElement ?? this.closeBtn()?.nativeElement);
  }

  private fail(msg: string, field: 'amount' | 'reason' | 'pin') {
    this.refundError.set(msg);
    this.formEl()?.querySelector<HTMLElement>(`[formControlName="${field}"]`)?.focus();
  }

  private formEl() {
    return this.refundFormRef()?.nativeElement;
  }

  // ---------- Keyboard: Escape closes the top layer, Tab stays inside ----------
  onKey(e: KeyboardEvent) {
    if (!this.open()) return;
    const layer = this.refundOpen() ? this.formEl() : this.panel()?.nativeElement;
    if (e.key === 'Escape') {
      if (this.refundOpen()) this.closeRefund();
      else this.close();
      return;
    }
    if (e.key !== 'Tab' || !layer) return;
    const items = Array.from(
      layer.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not(.sr-only), input.sr-only:checked, select, textarea',
      ),
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const inside = layer.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
      first.focus();
      e.preventDefault();
    }
  }

  /** focus after Angular has rendered the change */
  private focusSoon(target: () => HTMLElement | null | undefined) {
    setTimeout(() => target()?.focus(), 30);
  }
}
