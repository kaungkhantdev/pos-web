import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Kitchen } from './kitchen';
import { apiErrorInterceptor } from '../../../../core/api/api-error.interceptor';
import { StoreService } from '../../../../core/store/store.service';
import { ToastService } from '../../../../core/notify/toast.service';
import { ApiTicket } from '../../data/kitchen.model';

const API = '/api/v1';
const BOARD = `${API}/kitchen-ticket?storeId=1`;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

// ---------- fixtures ----------
const ticket = (t: Partial<ApiTicket> & Pick<ApiTicket, 'id' | 'status'>): ApiTicket => ({
  ticketNo: `KOT-${t.id}`,
  orderId: 100 + t.id,
  orderNo: `ORD-${100 + t.id}`,
  orderType: 'dine_in',
  ref: 'T5',
  stationId: 1,
  stationName: 'Kitchen',
  isPriority: false,
  createdAt: ago(2),
  startedAt: null,
  readyAt: null,
  servedAt: null,
  items: [
    { orderItemId: t.id, name: 'Pad Thai', qty: 1, note: null, modifiers: [], isVoid: false },
  ],
  ...t,
});

const TICKETS: ApiTicket[] = [
  ticket({
    id: 1,
    status: 'queued',
    items: [
      {
        orderItemId: 1,
        name: 'Tom Yum Goong',
        qty: 1,
        note: 'Extra spicy',
        modifiers: ['No coriander'],
        isVoid: false,
      },
      { orderItemId: 2, name: 'Spring Rolls', qty: 2, note: null, modifiers: [], isVoid: true },
    ],
  }),
  ticket({ id: 2, status: 'preparing', startedAt: ago(10), orderType: 'takeaway', ref: 'A-231' }),
  ticket({ id: 3, status: 'served', servedAt: ago(1), readyAt: ago(3), startedAt: ago(9) }),
];

describe('Kitchen', () => {
  let component: Kitchen;
  let fixture: ComponentFixture<Kitchen>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const card = (id: number) => el().querySelector<HTMLElement>(`[data-ticket="${id}"]`)!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Kitchen],
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);

    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });

    fixture = TestBed.createComponent(Kitchen);
    component = fixture.componentInstance;
    TestBed.tick();
    http.expectOne(BOARD).flush({ data: TICKETS });
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('puts each ticket in its column; served ones under Completed', () => {
    expect(component.board().queued.map((t) => t.id)).toEqual([1]);
    expect(component.board().preparing.map((t) => t.id)).toEqual([2]);
    expect(component.board().completed.map((t) => t.id)).toEqual([3]);
  });

  it('shows modifiers as tags, the note, and void items crossed out', () => {
    const text = card(1).textContent!;
    expect(text).toContain('No coriander');
    expect(text).toContain('Extra spicy');
    expect(card(1).querySelector('[data-void]')?.textContent).toContain('Spring Rolls');
  });

  it('flags a ticket cooking too long as priority', () => {
    expect(component.isPriority(component.board().preparing[0])).toBe(true);
    expect(component.isPriority(component.board().queued[0])).toBe(false);
  });

  it('starts cooking through the API and moves the card', async () => {
    component.start(component.board().queued[0]);
    const req = http.expectOne(`${API}/kitchen-ticket/1/status`);
    expect(req.request.body).toEqual({ status: 'preparing' });
    req.flush({ data: { ...TICKETS[0], status: 'preparing', startedAt: ago(0) } });
    await fixture.whenStable();

    expect(component.board().preparing.map((t) => t.id)).toContain(1);
  });

  it('sends "served" when a ticket is bumped', () => {
    const ready = { ...component.board().preparing[0], status: 'ready' as const };
    component.bump(ready);
    const req = http.expectOne(`${API}/kitchen-ticket/2/status`);
    expect(req.request.body).toEqual({ status: 'served' });
    req.flush({ data: { ...TICKETS[1], status: 'served', servedAt: ago(0) } });
    expect(component.board().completed.map((t) => t.id)).toContain(2);
  });

  it('marks a ticket priority so it goes to the top', () => {
    component.toggleFlag(component.board().queued[0]);
    const req = http.expectOne(`${API}/kitchen-ticket/1/priority`);
    expect(req.request.body).toEqual({ isPriority: true });
    req.flush({ data: { ...TICKETS[0], isPriority: true } });
    expect(component.board().queued[0].flagged).toBe(true);
  });

  it('reloads the board and says why when a move fails', () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    component.start(component.board().queued[0]);
    http
      .expectOne(`${API}/kitchen-ticket/1/status`)
      .flush(
        { error: { code: 'X', message: 'Ticket is gone', details: [] } },
        { status: 404, statusText: 'Not Found' },
      );
    TestBed.tick();
    http.expectOne(BOARD).flush({ data: TICKETS });
    expect(error).toHaveBeenCalledWith('Ticket not updated', 'Ticket is gone');
  });
});
