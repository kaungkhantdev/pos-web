import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { marginTone, Reports } from './reports';

describe('Reports', () => {
  let component: Reports;
  let fixture: ComponentFixture<Reports>;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = (sel: string) => el().querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Reports],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Reports);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('works out gross profit from net sales and cost of goods', () => {
    const p = component.profit(); // month
    expect(p.gross).toBe(611040);
    expect(p.net).toBe(611040 - 18330 - 38775);
    expect(p.profit).toBe(p.net - 166180);
    expect(p.margin).toBeCloseTo(70.0, 1);
    expect(p.uncosted).toBe(12);
  });

  it('shows gross profit, not a net profit with costs the POS does not record', async () => {
    component.report.set('profit');
    await fixture.whenStable();

    expect(text('#profitTitle')).toBe('Gross profit · This Month');
    expect(text('[data-breakdown]')).toContain('Net sales฿553,935');
    expect(text('[data-breakdown]')).toContain('Gross profit63.5%฿387,755');
    expect(text('[data-breakdown]')).not.toContain('wages');
    expect(text('[data-uncosted]')).toContain('Based on 3,830 of 3,842 orders');
  });

  it('lists menu items by profit, with low margins in amber', async () => {
    component.report.set('profit');
    await fixture.whenStable();

    const items = component.profitItems();
    expect(items.map((i) => i.profit)).toEqual([...items.map((i) => i.profit)].sort((a, b) => b - a));
    const padThai = items.find((i) => i.name === 'Pad Thai')!;
    expect(padThai.margin).toBeCloseTo(57.2, 1);
    expect(el().querySelector('[data-profit-items]')!.innerHTML).toContain('bg-amber-50');
  });

  it('colours margins by the rounded number shown', () => {
    expect(marginTone(59.9)).toBe(marginTone(60.2)); // both read "60%"
    expect(marginTone(57)).toContain('amber');
    expect(marginTone(-5)).toContain('red');
  });

  it('sorts orders by lowest profit, with a comped order as a loss', async () => {
    component.report.set('profit');
    await fixture.whenStable();
    expect(component.profitOrders()[0].orderNo).toBe('ORD-1042');

    const select = el().querySelector<HTMLSelectElement>('#orderProfitSort')!;
    select.value = 'lowest';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    const first = el().querySelector('[data-profit-orders] tr')!;
    expect(first.textContent).toContain('ORD-1036');
    expect(first.textContent).toContain('−฿54.00');
    expect(first.textContent).toContain('Loss');
  });

  it('scales the profit figures with the period', () => {
    const month = component.profit().profit;
    component.period.set('today');
    expect(component.profit().profit).toBeLessThan(month);
    expect(component.summary().profit).toBe(component.profit().profit);
  });
});
