import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Tables } from './tables';
import { apiErrorInterceptor } from '../../../../core/api/api-error.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { StoreService } from '../../../../core/store/store.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { ToastService } from '../../../../core/notify/toast.service';
import { DiningTableResponse } from '../../data/table.modal';
import { toDiningTable } from '../../data/table.service';

const API = '/api/v1';
const FLOOR = `${API}/dining-table?storeId=1`;

// ---------- fixtures ----------
const table = (
  t: Partial<DiningTableResponse> & Pick<DiningTableResponse, 'id' | 'name'>,
): DiningTableResponse => ({
  storeId: 1,
  section: 'main_hall',
  seats: 4,
  status: 'available',
  reservedFor: null,
  reservedCustomerId: null,
  reservedCustomerName: null,
  posX: null,
  posY: null,
  openOrder: null,
  ...t,
});
const order = (orderId: number, tableIds: number[], total: number) => ({
  orderId,
  orderNo: `ORD-${orderId}`,
  guests: 3,
  total,
  openedAt: new Date(Date.now() - 24 * 60_000).toISOString(),
  tableIds,
});

const FLOOR_PLAN: DiningTableResponse[] = [
  table({ id: 1, name: 'T1', status: 'occupied', openOrder: order(10, [1], 480) }),
  table({ id: 2, name: 'T2' }),
  table({ id: 3, name: 'T3', status: 'occupied', openOrder: order(11, [3, 4], 1250) }),
  table({ id: 4, name: 'T4', status: 'occupied', openOrder: order(11, [3, 4], 1250) }),
  table({
    id: 5,
    name: 'T5',
    status: 'reserved',
    reservedFor: '2026-12-05T18:30:00',
    reservedCustomerId: 7,
    reservedCustomerName: 'Anong P.',
  }),
  table({ id: 6, name: 'P1', section: 'terrace' }),
];

describe('toDiningTable', () => {
  it('puts a merged bill on the first table and points the others to it', () => {
    const host = toDiningTable(FLOOR_PLAN[2]);
    const merged = toDiningTable(FLOOR_PLAN[3]);
    expect(host.bill).toBe(1250);
    expect(host.mergedInto).toBeUndefined();
    expect(merged.bill).toBe(0);
    expect(merged.mergedInto).toBe(3);
  });

  it('shows a reservation as time and name', () => {
    expect(toDiningTable(FLOOR_PLAN[4]).reservation).toEqual({ time: '18:30', name: 'Anong P.' });
  });
});

describe('Tables', () => {
  let component: Tables;
  let fixture: ComponentFixture<Tables>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const reload = () => {
    TestBed.tick();
    http.expectOne(FLOOR).flush({ data: FLOOR_PLAN });
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Tables],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);

    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });

    TestBed.inject(AuthService).permissions.set(new Set(['pos', 'settings']));

    fixture = TestBed.createComponent(Tables);
    component = fixture.componentInstance;
    reload();
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('shows the floor of the chosen section with bills and merges', () => {
    const cards = [...el().querySelectorAll('[aria-label^="Table "]')].map((c) => c.textContent!);
    expect(cards.length).toBe(5); // P1 is on the terrace
    expect(cards[0]).toContain('฿480');
    expect(cards[3]).toContain('Merged with T3');
    expect(cards[4]).toContain('18:30 · Anong P.');
  });

  it('transfers the order to a free table', () => {
    component.open(toDiningTable(FLOOR_PLAN[0]));
    component.openTransfer();
    component.transferTo.set(2);
    component.transfer();

    const req = http.expectOne(`${API}/dining-table/1/transfer`);
    expect(req.request.body).toEqual({ toTableId: 2 });
    req.flush({ data: [] });
    reload();
    expect(component.transferOpen()).toBe(false);
  });

  it('merges tables, the first picked keeping the bill', () => {
    component.openMerge();
    component.toggleMerge(1);
    component.toggleMerge(3);
    component.merge();

    const req = http.expectOne(`${API}/dining-table/merge?storeId=1`);
    expect(req.request.body).toEqual({ tableIds: [1, 3] });
    req.flush({ data: [] });
    reload();
  });

  it("won't free a table with an unpaid order", async () => {
    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask');
    component.open(toDiningTable(FLOOR_PLAN[0]));
    await component.markFree();
    expect(ask).not.toHaveBeenCalled();
    http.expectNone(`${API}/dining-table/1/free`);
  });

  it('cancels a reservation with Mark Free', async () => {
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    component.open(toDiningTable(FLOOR_PLAN[4]));
    await component.markFree();

    http.expectOne(`${API}/dining-table/5/free`).flush({ data: FLOOR_PLAN[1] });
    reload();
    expect(component.actionsOpen()).toBe(false);
  });

  it('reserves a free table for a customer', () => {
    component.open(toDiningTable(FLOOR_PLAN[1]));
    component.openReserve();
    component.reserveAt.set('2099-01-01T19:00');
    component.reserveCustomer.set({
      id: 7,
      storeId: 1,
      storeName: 'Main Store',
      fullName: 'Anong P.',
      phone: '081-234-5678',
      email: null,
      orderCount: 0,
      totalSpent: 0,
      lastVisitAt: null,
    });
    component.reserve();

    const req = http.expectOne(`${API}/dining-table/2/reserve`);
    expect(req.request.body).toEqual({ reservedFor: '2099-01-01T19:00', customerId: 7 });
    req.flush({ data: FLOOR_PLAN[4] });
    reload();
    expect(component.reserveOpen()).toBe(false);
  });

  it('adds a table, and shows a taken name on the field', () => {
    component.openAdd();
    component.addForm.setValue({ name: 'T9', seats: 2, section: 'main_hall' });
    component.addTable();

    const req = http.expectOne(`${API}/dining-table`);
    expect(req.request.body).toEqual({ name: 'T9', seats: 2, section: 'main_hall', storeId: 1 });
    req.flush(
      { error: { code: 'TABLE_NAME_EXISTS', message: 'taken', details: [] } },
      { status: 409, statusText: 'Conflict' },
    );
    expect(component.addForm.controls.name.hasError('duplicate')).toBe(true);
  });

  it('reloads the floor and tells why when an action fails', () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    component.open(toDiningTable(FLOOR_PLAN[0]));
    component.openTransfer();
    component.transferTo.set(2);
    component.transfer();

    http.expectOne(`${API}/dining-table/1/transfer`).flush(
      {
        error: { code: 'TABLE_NOT_AVAILABLE', message: "Table T2 isn't available", details: [] },
      },
      { status: 409, statusText: 'Conflict' },
    );
    reload();
    expect(error).toHaveBeenCalledWith('Table not transferred', expect.stringContaining('T2'));
  });

  it('shows the floor plan button only with settings, and the table actions only with pos', () => {
    const auth = TestBed.inject(AuthService);
    const card = () => el().querySelector<HTMLButtonElement>('[aria-label^="Table "]')!;
    const head = () => el().querySelector('.page-head')!.textContent!;

    auth.permissions.set(new Set(['pos']));
    fixture.detectChanges();
    expect(head()).toContain('Merge');
    expect(head()).not.toContain('Add Table');
    expect(card().disabled).toBe(false);

    auth.permissions.set(new Set(['settings']));
    fixture.detectChanges();
    expect(head()).not.toContain('Merge');
    expect(head()).toContain('Add Table');
    expect(card().disabled).toBe(true);
  });
});
