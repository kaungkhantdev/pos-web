import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Dashboard } from './dashboard';
import { StoreService } from '../../../../core/store/store.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiDashboard, shortBaht, toRevenue } from '../../data/dashboard.service';

const API = '/api/v1';

const DASHBOARD: ApiDashboard = {
  todaySales: 24580,
  todayChange: 12.5,
  pendingKitchen: 8,
  monthRevenue: 612940,
  monthChange: -5.4,
  tablesOccupied: 5,
  tablesTotal: 15,
  week: {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    values: [32000, 38000, 35000, 41000, 44000, 52000, 47000],
    total: 289000,
    change: 8.2,
  },
  month: {
    labels: ['W1', 'W2', 'W3', 'W4', 'W5'],
    values: [34000, 39000, 43000, 48000, 0],
    total: 164000,
    change: null,
  },
  year: { labels: ['Jan'], values: [612940], total: 612940, change: null },
  categorySales: [
    { name: 'Main Course', orders: 563 },
    { name: 'Sushi', orders: 322 },
    { name: 'Drinks', orders: 241 },
    { name: 'Dessert', orders: 214 },
    { name: 'Salad', orders: 20 },
  ],
  lowStock: [{ kind: 'ingredient', name: 'Chicken Breast', sku: 'SKU-0119', left: 1, unit: 'g' }],
  recentOrders: [
    {
      id: 42,
      orderNo: 'ORD-0042',
      customer: 'Walk-in',
      amount: 480,
      status: 'paid',
      at: '2026-12-05T10:24:00',
    },
  ],
  popular: [{ name: 'Pad Thai', sold: 86, revenue: 9460 }],
};

describe('Dashboard', () => {
  let component: Dashboard;
  let fixture: ComponentFixture<Dashboard>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });
    TestBed.inject(AuthService).user.set({
      id: 2,
      email: 's@x.co',
      name: 'Somchai K.',
      username: 'somchai',
      status: 'active',
      storeId: 1,
    });

    fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    TestBed.tick();
    http.expectOne(`${API}/dashboard?storeId=1`).flush({ data: DASHBOARD });
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('greets the signed-in user by first name', () => {
    expect(el().querySelector('h1')?.textContent).toContain(', Somchai');
  });

  it('fills the stat cards, with a falling month in red', () => {
    const [today, kitchen, month, tables] = component.stats();
    expect(today.value).toBe('฿24,580');
    expect(today).toMatchObject({ badge: '12.5%', trendUp: true });
    expect(kitchen.value).toBe('8');
    expect(month).toMatchObject({ badge: '5.4%', trendUp: false, badgeClass: 'text-red-600' });
    expect(tables.value).toBe('5 / 15');
  });

  it('shows the top 3 categories and groups the rest', () => {
    expect(component.categorySales().map((c) => c.name)).toEqual([
      'Main Course',
      'Sushi',
      'Drinks',
      'Other',
    ]);
    expect(component.categorySales()[3].orders).toBe(234);
  });

  it('lists low stock, recent orders and popular items', () => {
    expect(el().textContent).toContain('Chicken Breast');
    expect(el().textContent).toContain('#ORD-0042');
    expect(el().textContent).toContain('Pad Thai');
  });

  it('turns revenue into ฿k with the total as the headline', () => {
    const week = toRevenue(DASHBOARD.week);
    expect(week.values[0]).toBe(32);
    expect(week.head).toBe('฿289k');
    expect(week.tip).toBe('฿52k');
    expect(shortBaht(800)).toBe('฿800');
    expect(shortBaht(8420)).toBe('฿8.42k');
  });
});
