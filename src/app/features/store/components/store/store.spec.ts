import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Store } from './store';
import { ToastService } from '../../../../core/notify/toast.service';
import { StoreService } from '../../../../core/store/store.service';
import { Store as StoreModel } from '../../../../core/store/store.model';
import { Printer } from '../../data/printers.model';
import { Station } from '../../data/stations.model';

const API = '/api/v1';

// ---------- fixtures ----------
const STORE: StoreModel = {
  id: 1,
  name: 'Main Store',
  address: '88 Sukhumvit Rd, Bangkok',
  phone: '02-123-4567',
  taxId: '0105551234567',
  currency: 'THB',
  taxRate: 7,
  pricesIncludeTax: true,
  receiptHeader: 'Thank you',
  receiptFooter: null,
  paperSize: '80mm',
  receiptCopies: 1,
  autoPrintTicket: true,
  autoPrintReceipt: true,
  openDrawerOnCash: true,
};

const PRINTERS: Printer[] = [
  {
    id: 1,
    storeId: 1,
    storeName: 'Main Store',
    name: 'EPSON TM-T88VI (Counter)',
    connection: 'network',
    purpose: 'receipt',
  },
  {
    id: 2,
    storeId: 1,
    storeName: 'Main Store',
    name: 'EPSON TM-U220 (Kitchen)',
    connection: 'network',
    purpose: 'kitchen',
  },
];

const STATIONS: Station[] = [
  { id: 1, name: 'Kitchen', type: 'kitchen', printerId: 2 },
  { id: 2, name: 'Bar', type: 'bar', printerId: null },
];

describe('Store', () => {
  let component: Store;
  let fixture: ComponentFixture<Store>;
  let http: HttpTestingController;
  let toast: ToastService;
  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends Element = HTMLElement>(s: string) => el().querySelector<T>(s);
  const qa = <T extends Element = HTMLElement>(s: string) => [...el().querySelectorAll<T>(s)];
  const type = (sel: string, value: string) => {
    const i = q<HTMLInputElement>(sel)!;
    i.value = value;
    i.dispatchEvent(new Event('input'));
  };
  const stable = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Store],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);

    // the AppShell's storeResolver normally does this
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: STORE });

    fixture = TestBed.createComponent(Store);
    component = fixture.componentInstance;
    TestBed.tick(); // runs ngOnInit of the printer and station lists, which load from the API
    http.expectOne(`${API}/printer?storeId=1`).flush({ data: PRINTERS });
    http.expectOne(`${API}/station?storeId=1`).flush({ data: STATIONS });
    await stable();
  });

  afterEach(() => http.verify());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('fills the form from the store', () => {
    expect(q<HTMLInputElement>('#sName')!.value).toBe('Main Store');
    expect(component.form.controls.tax.controls.inclusive.value).toBe(true);
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('lists printers and stations, and offers the printers as receipt printers', () => {
    expect(qa('[data-printer]').length).toBe(2);
    expect(qa('[data-station]').length).toBe(2);
    const options = qa<HTMLOptionElement>('#pReceipt option').map((o) => o.textContent?.trim());
    expect(options).toEqual([
      'Select a printer',
      'EPSON TM-T88VI (Counter)',
      'EPSON TM-U220 (Kitchen)',
    ]);
  });

  it('tracks unsaved changes and resets them', async () => {
    type('#sName', 'Main Store Sukhumvit');
    await stable();
    expect(component.hasUnsavedChanges()).toBe(true);
    expect(el().textContent).toContain('Unsaved changes');

    component.revert();
    await stable();
    expect(component.hasUnsavedChanges()).toBe(false);
    expect(q<HTMLInputElement>('#sName')!.value).toBe('Main Store');
  });

  it('saves the store and clears the unsaved state', async () => {
    type('#sName', '  Main Store Sukhumvit  ');
    await stable();
    const done = component.save();

    const req = http.expectOne(`${API}/store/1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toMatchObject({ name: 'Main Store Sukhumvit', taxRate: 7 });
    req.flush({ data: { ...STORE, name: 'Main Store Sukhumvit' } });
    await done;
    await stable();

    expect(component.hasUnsavedChanges()).toBe(false);
    expect(q<HTMLInputElement>('#sName')!.value).toBe('Main Store Sukhumvit');
  });

  it('does not send an invalid store', async () => {
    const error = vi.spyOn(toast, 'error');
    type('#sName', '');
    await stable();
    await component.save();

    http.expectNone(`${API}/store/1`);
    expect(error).toHaveBeenCalledWith('Check the form', expect.any(String));
  });
});
