import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { marginTone, Reports } from './reports';
import { EMPTY_REPORT, ReportData } from '../../data/reports.model';
import { toReport } from '../../data/reports.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StoreService } from '../../../../core/store/store.service';

// ---------- fixtures: one month of figures ----------
const MONTH: ReportData = {
  summary: {
    gross: 612940,
    grossChange: 5.4,
    profitChange: 3.1,
    orders: 3842,
    ordersChange: 8.1,
    avgChange: -1.2,
  },
  dailyTrend: {
    badge: 'Daily sales · Last 7 days',
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    values: [13500, 19500, 16500, 27000, 21000, 24000, 18000],
  },
  monthlyTrend: {
    badge: 'Monthly sales · This year',
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    values: [
      480200, 512400, 498100, 530600, 601300, 575800, 612940, 588000, 556400, 571900, 598300,
      614300,
    ],
  },
  products: [
    { name: 'Chicken Rice Set', units: 412, revenue: 49440 },
    { name: 'Salmon Nigiri', units: 388, revenue: 31040 },
    { name: 'Iced Coffee', units: 356, revenue: 19580 },
    { name: 'Pad Thai', units: 301, revenue: 33110 },
    { name: 'Green Curry', units: 264, revenue: 31680 },
    { name: 'Spring Rolls', units: 240, revenue: 21600 },
    { name: 'Tom Yum Goong', units: 198, revenue: 27720 },
    { name: 'Mango Sticky Rice', units: 152, revenue: 18240 },
  ],
  staff: [
    { name: 'Nok Phan', role: 'Cashier', orders: 642, sales: 98240 },
    { name: 'Aran Kit', role: 'Waiter', orders: 518, sales: 82910 },
    { name: 'Mali Thong', role: 'Cashier', orders: 476, sales: 71330 },
    { name: 'Ploy Suk', role: 'Waiter', orders: 402, sales: 64150 },
    { name: 'Dao Rung', role: 'Cashier', orders: 288, sales: 45870 },
  ],
  ingredientUsage: [
    { name: 'Chicken Breast', used: 128, unit: 'kg', cost: 12800 },
    { name: 'Salmon Fillet', used: 76, unit: 'kg', cost: 22800 },
    { name: 'Coffee Beans', used: 54, unit: 'kg', cost: 9720 },
    { name: 'Jasmine Rice', used: 210, unit: 'kg', cost: 8400 },
  ],
  profit: {
    grossSales: 611040,
    discounts: 18330,
    taxIncluded: 38775,
    cost: 166180,
    orders: 3830,
    uncostedOrders: 12,
  },
  profitItems: [
    { name: 'Chicken Rice Set', sold: 412, netSales: 46206, cost: 12195 },
    { name: 'Salmon Nigiri', sold: 388, netSales: 29009, cost: 11019 },
    { name: 'Iced Coffee', sold: 356, netSales: 18299, cost: 7796 },
    { name: 'Pad Thai', sold: 301, netSales: 30944, cost: 13244 },
    { name: 'Green Curry', sold: 264, netSales: 29607, cost: 6310 },
    { name: 'Mango Sticky Rice', sold: 152, netSales: 17047, cost: 6840 },
  ],
  profitOrders: [
    {
      orderNo: 'ORD-1042',
      at: '2026-07-07T12:31:00',
      type: 'Dine-in · T6',
      items: 4,
      netSales: 645,
      cost: 172.4,
    },
    {
      orderNo: 'ORD-1041',
      at: '2026-07-07T12:18:00',
      type: 'Takeaway',
      items: 2,
      netSales: 205.61,
      cost: 49.6,
    },
    {
      orderNo: 'ORD-1040',
      at: '2026-07-07T12:05:00',
      type: 'Dine-in · T2',
      items: 3,
      netSales: 280.37,
      cost: 116.2,
    },
    {
      orderNo: 'ORD-1039',
      at: '2026-07-07T11:52:00',
      type: 'Delivery',
      items: 5,
      netSales: 514.02,
      cost: 139.8,
    },
    {
      orderNo: 'ORD-1038',
      at: '2026-07-07T11:40:00',
      type: 'Dine-in · T4',
      items: 6,
      netSales: 280.37,
      cost: 168.9,
      tag: { label: '50% off', tone: 'bg-amber-50 text-amber-700' },
    },
    {
      orderNo: 'ORD-1037',
      at: '2026-07-07T11:26:00',
      type: 'Takeaway',
      items: 1,
      netSales: 112.15,
      cost: 29.6,
    },
    {
      orderNo: 'ORD-1036',
      at: '2026-07-07T11:10:00',
      type: 'Dine-in · T9',
      items: 2,
      netSales: 0,
      cost: 54,
      tag: { label: 'Comped', tone: 'bg-red-50 text-red-600' },
    },
  ],
};

const API = '/api/v1';
/** MONTH as pos-api sends it */
const apiReport = (r: ReportData) => ({
  ...r,
  period: 'month',
  from: '2026-12-01',
  to: '2026-12-31',
  profitOrders: r.profitOrders.map((o) => ({ ...o, tag: o.tag?.label ?? null })),
});

describe('Reports', () => {
  let component: Reports;
  let fixture: ComponentFixture<Reports>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = (sel: string) =>
    el().querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  afterEach(() => http.verify());

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Reports],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });

    fixture = TestBed.createComponent(Reports);
    component = fixture.componentInstance;
    TestBed.tick();
    http.expectOne(`${API}/reports?storeId=1&period=month`).flush({ data: apiReport(MONTH) });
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
    expect(items.map((i) => i.profit)).toEqual(
      [...items.map((i) => i.profit)].sort((a, b) => b - a),
    );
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

  it('asks pos-api again when the period changes', async () => {
    component.period.set('today');
    TestBed.tick();
    http
      .expectOne(`${API}/reports?storeId=1&period=today`)
      .flush({ data: apiReport(EMPTY_REPORT) });
    await fixture.whenStable();
    expect(component.profit().profit).toBe(0);
    expect(component.summary().avg).toBe(0);
    expect(component.products()).toEqual([]);
  });

  it('shows no change when there is nothing to compare with', () => {
    const r = toReport({
      ...apiReport(EMPTY_REPORT),
      summary: {
        gross: 0,
        grossChange: null,
        profitChange: null,
        orders: 0,
        ordersChange: null,
        avgChange: null,
      },
    } as never);
    expect(r.summary.grossChange).toBe(0);
  });
});
