import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Orders } from './orders';
import { OrderDetail } from '../order-detail/order-detail';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ToastService } from '../../../../core/notify/toast.service';

describe('Orders', () => {
  let component: Orders;
  let fixture: ComponentFixture<Orders>;
  const el = () => fixture.nativeElement as HTMLElement;
  const detail = () =>
    fixture.debugElement.query(By.directive(OrderDetail)).componentInstance as OrderDetail;
  const row = (id: string) => el().querySelector<HTMLElement>(`[data-order-row="${id}"]`)!;
  const panelOpen = () => !!el().querySelector('.od-wrap.open');
  const settle = async () => {
    await Promise.resolve(); // let awaited confirm answers run first
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Orders],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Orders);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens the detail panel from a row, with a split payment and receipt', async () => {
    row('ORD-1041').click();
    await settle();

    expect(panelOpen()).toBe(true);
    expect(el().querySelector('#odTitle')?.textContent).toContain('ORD-1041');
    expect(el().querySelector('[data-od-status]')?.textContent).toContain('Paid');
    expect(el().querySelectorAll('[data-od-payments] li').length).toBe(2);
    expect(el().querySelector('.od-panel')?.textContent).toContain('INV-1046');
    expect(el().querySelector('.od-panel')?.textContent).toContain('KOT-1038');
  });

  it('validates a refund, then adds a negative payment and updates the status', async () => {
    const toast = TestBed.inject(ToastService);
    row('ORD-1041').click();
    await settle();
    el().querySelector<HTMLButtonElement>('[data-od-refund]')!.click();
    await settle();

    const submit = () =>
      el().querySelector<HTMLButtonElement>(
        'form[aria-labelledby="rfTitle"] button[type="submit"]',
      )!;
    const error = () => el().querySelector('[data-rf-error]')?.textContent ?? '';

    // full refund, but no reason yet
    submit().click();
    await settle();
    expect(error()).toContain('Choose a reason');

    // partial over the limit
    detail().refundForm.patchValue({ kind: 'partial', amount: 2000, reason: 'Wrong item' });
    await settle();
    submit().click();
    await settle();
    expect(error()).toContain('up to ฿1,250');

    // no PIN
    detail().refundForm.patchValue({ amount: 200 });
    await settle();
    submit().click();
    await settle();
    expect(error()).toContain('manager PIN');

    detail().refundForm.patchValue({ pin: '1234' });
    await settle();
    submit().click();
    await settle();

    expect(detail().refundOpen()).toBe(false);
    const refunds = el().querySelectorAll('[data-od-payments] [data-refund]');
    expect(refunds.length).toBe(1);
    expect(refunds[0].textContent).toContain('−฿200');
    expect(el().querySelector('[data-od-status]')?.textContent).toContain('Part refunded');
    expect(row('ORD-1041').textContent).toContain('Part refunded');
    expect(toast.toasts()[0].title).toBe('Refund recorded');
  });

  it('voids an unpaid order after confirming', async () => {
    const confirm = TestBed.inject(ConfirmService);
    row('ORD-1038').click();
    await settle();

    el().querySelector<HTMLButtonElement>('[data-od-void]')!.click();
    expect(confirm.current()?.title).toBe('Void #ORD-1038?');
    confirm.done(true);
    await settle();

    expect(el().querySelector('[data-od-status]')?.textContent).toContain('Voided');
    expect(row('ORD-1038').textContent).toContain('Voided');
    expect(el().querySelector('[data-od-void]')).toBeNull();
  });

  it('keeps the order when the void is dismissed', async () => {
    const confirm = TestBed.inject(ConfirmService);
    row('ORD-1038').click();
    await settle();
    el().querySelector<HTMLButtonElement>('[data-od-void]')!.click();
    confirm.done(false);
    await settle();
    expect(row('ORD-1038').textContent).toContain('Open');
  });

  it('Escape closes the refund first, then the panel', async () => {
    row('ORD-1037').click();
    await settle();
    el().querySelector<HTMLButtonElement>('[data-od-refund]')!.click();
    await settle();
    expect(detail().refundOpen()).toBe(true);

    esc();
    await settle();
    expect(detail().refundOpen()).toBe(false);
    expect(panelOpen()).toBe(true);

    esc();
    await settle();
    expect(panelOpen()).toBe(false);
  });

  it('counts refunded and voided orders as completed', () => {
    component.setTab('completed');
    const ids = component.filtered().map((o) => o.id);
    expect(ids).toContain('ORD-1036'); // part refunded
    expect(ids).not.toContain('ORD-1042'); // still preparing
  });
});
