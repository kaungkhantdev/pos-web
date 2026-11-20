import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Pos } from './pos';
import { MENU } from '../../data/pos.mock';
import { ToastService } from '../../../../core/notify/toast.service';

describe('Pos', () => {
  let component: Pos;
  let fixture: ComponentFixture<Pos>;
  let toasts: ToastService;

  const item = (name: string) => MENU.find((m) => m.name === name)!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Pos],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Pos);
    component = fixture.componentInstance;
    toasts = TestBed.inject(ToastService);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('starts with the demo order and consistent totals', () => {
    expect(component.itemCount()).toBe(5);
    expect(component.subtotal()).toBe(730);
    expect(component.discount()).toBe(85);
    expect(component.tax()).toBe(45.15);
    expect(component.total()).toBe(690.15);
  });

  it('stacks a plain item but keeps a customised line separate', () => {
    const sashimi = item('Sashimi');
    component.add(sashimi);
    expect(component.cart()[0].qty).toBe(2);

    component.openModifiers(0);
    component.toggleMod('No onions');
    component.saveModifiers();
    component.add(sashimi);
    expect(component.cart().filter((l) => l.item.id === sashimi.id).length).toBe(2);
    expect(component.inOrder().get(sashimi.id)).toBe(3);
  });

  it('does not add a sold-out item', () => {
    const before = component.itemCount();
    component.add(item('Yakitori'));
    expect(component.itemCount()).toBe(before);
  });

  it('removes a line at qty 1 and can undo it from the toast', () => {
    const lines = component.cart().length;
    component.changeQty(0, -1);
    expect(component.cart().length).toBe(lines - 1);

    const t = toasts.toasts()[0];
    expect(t.action?.label).toBe('Undo');
    toasts.act(t.id);
    expect(component.cart().length).toBe(lines);
    expect(component.cart()[0].item.name).toBe('Sashimi');
  });

  it('clears the order with undo instead of a confirm box', () => {
    component.clearOrder();
    expect(component.cart().length).toBe(0);
    toasts.act(toasts.toasts()[0].id);
    expect(component.itemCount()).toBe(5);
    expect(component.discount()).toBe(85);
  });

  it('explains what blocks sending and charging', () => {
    component.table.set('');
    component.orderType.set('dine_in');
    expect(component.blocker()?.message).toContain('table');
    expect(component.canSend()).toBe(false);
    expect(component.canCharge()).toBe(true);

    component.orderType.set('delivery');
    expect(component.blocker()?.message).toContain('address');
    expect(component.canCharge()).toBe(false);

    component.delivery.set({ phone: '', address: '12 Soi Thonglor' });
    expect(component.blocker()).toBeNull();
    expect(component.canSend()).toBe(true);
  });

  it('holds the order and resumes it, parking the one in progress', () => {
    component.table.set('T6');
    component.hold();
    expect(component.cart().length).toBe(0);
    expect(component.orderNo()).toBe(1044);
    expect(component.held().length).toBe(1);

    component.add(item('Curry Rice'));
    component.resume(component.held()[0]);
    expect(component.orderNo()).toBe(1043);
    expect(component.table()).toBe('T6');
    expect(component.held().map((h) => h.no)).toEqual([1044]);
  });

  it('offers exact and round quick-cash amounts, and treats empty cash as exact', () => {
    expect(component.quickCash().map((q) => q.value)).toEqual([690.15, 700, 1000]);
    component.cashReceived.set(null);
    expect(component.canComplete()).toBe(true);
    component.cashReceived.set(500);
    expect(component.shortBy()).toBe(190.15);
    expect(component.canComplete()).toBe(false);
    component.setCash(1000);
    expect(component.change()).toBe(309.85);
  });

  it('rounds split shares up so they cover the bill', () => {
    component.guests.set(3);
    expect(component.perGuest()).toBe(230.05);
  });

  it('a search covers the whole menu', () => {
    component.category.set('Soup');
    component.onSearch('sashimi');
    expect(component.category()).toBe('All');
    expect(component.menu().map((m) => m.name)).toEqual(['Sashimi']);
  });
});
