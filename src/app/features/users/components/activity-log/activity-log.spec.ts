import { ComponentFixture, TestBed } from '@angular/core/testing';
import { isoDay } from '../../data/when';
import { ActivityLog } from './activity-log';

describe('ActivityLog', () => {
  let component: ActivityLog;
  let fixture: ComponentFixture<ActivityLog>;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => el().querySelectorAll<HTMLElement>('tr[data-log-row]');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ActivityLog] }).compileComponents();
    fixture = TestBed.createComponent(ActivityLog);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('shows every entry until filtered', () => {
    expect(rows().length).toBe(10);
  });

  it('filters by person, action and result', async () => {
    component.person.set('Nok Phan');
    await fixture.whenStable();
    expect(rows().length).toBe(3);

    component.result.set('fail');
    await fixture.whenStable();
    expect(rows().length).toBe(1);
    expect(rows()[0].textContent).toContain('Failed sign-in');

    component.clearFilters();
    component.action.set('price_change');
    await fixture.whenStable();
    expect(rows().length).toBe(2);
  });

  it('filters by date and shows an empty state', async () => {
    const today = isoDay(new Date());
    component.from.set(today);
    await fixture.whenStable();
    expect(rows().length).toBe(9); // one entry is from yesterday

    component.to.set('2000-01-01');
    await fixture.whenStable();
    expect(rows().length).toBe(0);
    expect(el().textContent).toContain('No activity matches');
  });

  it('opens the details for a row', async () => {
    rows()[1].click(); // refund ORD-1038
    await fixture.whenStable();
    const details = el().querySelector('[data-log-details]');
    expect(details?.textContent).toContain('฿240 refunded to card');
    expect(details?.textContent).toContain('10.0.0.12');
    expect(details?.textContent).toContain('iPad');
  });
});
