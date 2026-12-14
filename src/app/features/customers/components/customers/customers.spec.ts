import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpRequest, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Customers } from './customers';
import { apiErrorInterceptor } from '../../../../core/api/api-error.interceptor';
import { StoreService } from '../../../../core/store/store.service';
import { ConfirmService } from '../../../../core/notify/confirm.service';
import { Customer } from '../../data/customer.modal';

const API = '/api/v1';

// ---------- fixtures ----------
const customer = (
  c: Partial<Customer> & Pick<Customer, 'id' | 'fullName' | 'phone'>,
): Customer => ({
  storeId: 1,
  storeName: 'Main Store',
  email: null,
  orderCount: 0,
  totalSpent: 0,
  lastVisitAt: null,
  ...c,
});

const CUSTOMERS: Customer[] = [
  customer({
    id: 1,
    fullName: 'Anong Prasert',
    phone: '081-234-5678',
    email: 'anong@email.com',
    orderCount: 24,
    totalSpent: 18420,
    lastVisitAt: '2026-07-07T10:02:00',
  }),
  customer({
    id: 2,
    fullName: 'Somchai Kaew',
    phone: '089-876-5432',
    orderCount: 12,
    totalSpent: 7690,
  }),
];

const isList = (r: HttpRequest<unknown>) => r.method === 'GET' && r.url === `${API}/customer`;
const pageOf = (items: Customer[]) => ({
  data: items,
  meta: { pagination: { page: 0, size: 20, totalElements: items.length, totalPages: 1 } },
});

describe('Customers', () => {
  let component: Customers;
  let fixture: ComponentFixture<Customers>;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => [...el().querySelectorAll<HTMLElement>('tr[data-customer]')];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Customers],
      providers: [
        provideRouter([]),
        // turns error bodies into ApiError, as in the app
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);

    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Main Store' } });

    fixture = TestBed.createComponent(Customers);
    component = fixture.componentInstance;
    TestBed.tick();
    http.expectOne(isList).flush(pageOf(CUSTOMERS));
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('lists customers with orders and total spent, without points', () => {
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Anong Prasert');
    expect(rows()[0].textContent).toContain('24');
    expect(el().querySelector('thead')!.textContent).not.toContain('Points');
  });

  it('asks the API for a page sorted by name', () => {
    component.list.reload();
    TestBed.tick();
    const req = http.expectOne(isList);
    expect(req.request.params.get('storeId')).toBe('1');
    expect(req.request.params.get('sort')).toBe('fullName');
    expect(req.request.params.get('search')).toBeNull();
    req.flush(pageOf(CUSTOMERS));
  });

  it('adds a customer, trimming and leaving an empty email out', async () => {
    component.openCreate();
    component.form.setValue({ fullName: ' Malee Wong ', phone: '062-555-0192', email: '' });
    component.save();

    const req = http.expectOne(`${API}/customer`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      fullName: 'Malee Wong',
      phone: '062-555-0192',
      email: null,
      storeId: 1,
    });
    req.flush({ data: customer({ id: 3, fullName: 'Malee Wong', phone: '062-555-0192' }) });
    TestBed.tick();
    http.expectOne(isList).flush(pageOf(CUSTOMERS));
    expect(component.formOpen()).toBe(false);
  });

  it('needs a name and a Thai phone number', () => {
    component.openCreate();
    component.form.setValue({ fullName: '', phone: '12345', email: '' });
    component.save();
    http.expectNone(`${API}/customer`);
    expect(component.form.controls.phone.hasError('pattern')).toBe(true);
  });

  it('shows a phone the API says is taken on the phone field', () => {
    component.openEdit(CUSTOMERS[1]);
    component.form.controls.phone.setValue('081-234-5678');
    component.save();

    const req = http.expectOne(`${API}/customer/2`);
    expect(req.request.method).toBe('PUT');
    req.flush(
      { error: { code: 'CUSTOMER_PHONE_EXISTS', message: 'taken', details: [] } },
      { status: 409, statusText: 'Conflict' },
    );
    expect(component.form.controls.phone.hasError('duplicate')).toBe(true);
    expect(component.formOpen()).toBe(true);
  });

  it('loads purchase history when it is opened', async () => {
    component.openHistory(CUSTOMERS[0]);
    TestBed.tick();
    http
      .expectOne((r) => r.url === `${API}/customer/1/orders`)
      .flush({
        data: [
          {
            id: 41,
            orderNo: 'ORD-1041',
            orderType: 'dine_in',
            itemCount: 6,
            total: 1250,
            paidAt: '2026-07-07T10:51:00',
          },
        ],
        meta: { pagination: { page: 0, size: 50, totalElements: 1, totalPages: 1 } },
      });
    await fixture.whenStable();

    const row = document.body.querySelector('[data-history-row]')!;
    expect(row.textContent).toContain('#ORD-1041');
    expect(row.textContent).toContain('6 items');
  });

  it('deletes a customer after confirming', async () => {
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    await component.remove(CUSTOMERS[1]);

    const req = http.expectOne(`${API}/customer/2`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ data: null });
    TestBed.tick();
    http.expectOne(isList).flush(pageOf([CUSTOMERS[0]]));
  });
});
