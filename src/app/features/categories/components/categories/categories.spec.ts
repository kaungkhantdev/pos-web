import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { Categories } from './categories';
import { StoreService } from '../../../../core/store/store.service';
import { Category } from '../../data/category.modal';

const API = '/api/v1';
const isList = (r: HttpRequest<unknown>) => r.method === 'GET' && r.url === `${API}/category`;
const pageOf = (items: Category[], page = 0, totalPages = 1) => ({
  data: items,
  meta: { pagination: { page, size: 20, totalElements: items.length, totalPages } },
});
const sushi: Category = {
  id: 2, name: 'Sushi', description: 'Rolls', isActive: true, itemCount: 18, sortOrder: 3, createdAt: '2026-01-08',
};
const drinks: Category = {
  id: 3, name: 'Drinks', description: null, isActive: false, itemCount: 12, sortOrder: 1, createdAt: '2026-01-05',
};

describe('Categories', () => {
  let component: Categories;
  let fixture: ComponentFixture<Categories>;
  let http: HttpTestingController;
  let router: Router;

  /** open /categories?… and answer its first list request */
  async function open(url = '/categories', items = [sushi, drinks]) {
    await router.navigateByUrl(url);
    fixture = TestBed.createComponent(Categories);
    component = fixture.componentInstance;
    TestBed.tick();
    const req = http.expectOne(isList);
    req.flush(pageOf(items));
    await fixture.whenStable();
    return req;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Categories],
      providers: [
        provideRouter([{ path: 'categories', component: Categories }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);

    // the AppShell's store resolver normally does this
    TestBed.inject(StoreService).load(1).subscribe();
    http.expectOne(`${API}/store/1`).flush({ data: { id: 1, name: 'Test Store' } });
  });

  afterEach(() => http.verify());

  it('loads the first page for the store', async () => {
    const req = await open();
    expect(req.request.params.get('storeId')).toBe('1');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.has('search')).toBe(false);
    expect(component.categories()).toEqual([sushi, drinks]);
  });

  it('reads search, status and page from the URL', async () => {
    const req = await open('/categories?q=sus&status=inactive&page=3');
    expect(req.request.params.get('search')).toBe('sus');
    expect(req.request.params.get('active')).toBe('false');
    expect(req.request.params.get('page')).toBe('2');
    expect(component.searchControl.value).toBe('sus');
  });

  it('puts the search in the URL after typing stops, back on page 1', async () => {
    await open('/categories?page=2');
    vi.useFakeTimers();
    try {
      component.searchControl.setValue(' sus');
      component.searchControl.setValue(' sushi ');
      await vi.advanceTimersByTimeAsync(299);
      expect(router.url).toBe('/categories?page=2'); // still typing
      await vi.advanceTimersByTimeAsync(1);
      await vi.runAllTimersAsync();
    } finally {
      vi.useRealTimers();
    }

    expect(router.url).toBe('/categories?q=sushi');
    TestBed.tick();
    const req = http.expectOne(isList); // one request for the whole word
    expect(req.request.params.get('search')).toBe('sushi');
    expect(req.request.params.get('page')).toBe('0');
    req.flush(pageOf([sushi]));
  });

  it('pages through the URL', async () => {
    await open();
    await component.goToPage(1);
    expect(router.url).toBe('/categories?page=2');

    TestBed.tick();
    const req = http.expectOne(isList);
    expect(req.request.params.get('page')).toBe('1');
    req.flush(pageOf([drinks], 1, 2));
    await fixture.whenStable();
    expect(component.categories()).toEqual([drinks]);

    await component.goToPage(0);
    expect(router.url).toBe('/categories'); // first page has no ?page=
    TestBed.tick();
    http.expectOne(isList).flush(pageOf([sushi, drinks]));
  });

  it('shows the saved sort order when editing', async () => {
    await open();
    component.openEdit(sushi);
    expect(component.form.getRawValue()).toEqual({
      name: 'Sushi', description: 'Rolls', sortOrder: 3, isActive: true,
    });

    component.openEdit(drinks);
    expect(component.form.controls.description.value).toBe('');
    expect(component.form.controls.sortOrder.value).toBe(1);
  });

  it('reloads the list after saving', async () => {
    await open();
    component.openEdit(sushi);
    component.form.patchValue({ sortOrder: 5 });
    component.save();

    const put = http.expectOne(`${API}/category/2`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toMatchObject({ name: 'Sushi', sortOrder: 5, storeId: 1 });
    put.flush({ data: { ...sushi, sortOrder: 5 } });

    TestBed.tick();
    http.expectOne(isList).flush(pageOf([{ ...sushi, sortOrder: 5 }, drinks]));
    await fixture.whenStable();
    expect(component.formOpen()).toBe(false);
    expect(component.saving()).toBe(false);
  });

  it('shows an error with retry when the list fails, and recovers', async () => {
    await router.navigateByUrl('/categories');
    fixture = TestBed.createComponent(Categories);
    component = fixture.componentInstance;
    TestBed.tick();
    http.expectOne(isList).flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(component.list.error()).toBeTruthy();
    expect(component.categories()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain("Couldn't load categories");

    component.list.reload();
    TestBed.tick();
    http.expectOne(isList).flush(pageOf([sushi]));
    await fixture.whenStable();
    expect(component.categories()).toEqual([sushi]);
  });
});
