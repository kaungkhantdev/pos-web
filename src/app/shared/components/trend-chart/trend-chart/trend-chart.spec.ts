import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TrendChart } from './trend-chart';

describe('TrendChart', () => {
  let component: TrendChart;
  let fixture: ComponentFixture<TrendChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrendChart],
    }).compileComponents();

    fixture = TestBed.createComponent(TrendChart);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('labels', ['Mon', 'Tue', 'Wed']);
    fixture.componentRef.setInput('values', [13500, 27000, 18000]);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('draws the chart and marks the peak', () => {
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg!.textContent).toContain('฿27k');
  });
});
