import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CategoryDonut } from './category-donut';

describe('CategoryDonut', () => {
  let component: CategoryDonut;
  let fixture: ComponentFixture<CategoryDonut>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoryDonut],
    }).compileComponents();

    fixture = TestBed.createComponent(CategoryDonut);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('data', []);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('splits the ring by share of orders', () => {
    fixture.componentRef.setInput('data', [
      { name: 'Main Course', orders: 300, color: '#00c066', from: '#5fe3a1', to: '#00c066' },
      { name: 'Drinks', orders: 100, color: '#a6ecc8', from: '#d9f8e8', to: '#a6ecc8' },
    ]);
    expect(component.total()).toBe(400);
    expect(component.segments().map((s) => s.percent)).toEqual([75, 25]);
  });
});
