import { Component, computed, input, signal } from '@angular/core';
import { RevenueData, RevenueRange } from '../../data/dashboard.model';

const X0 = 60,
  X1 = 709,
  Y_BASE = 220,
  Y_TOP = 20;
type Point = readonly [number, number];

/** Smooth curve through the points (same maths as the kit) */
function smooth(p: Point[]): string {
  let d = `M ${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i],
      p1 = p[i],
      p2 = p[i + 1],
      p3 = p[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6,
      c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6,
      c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

const EMPTY: RevenueData = { labels: [], values: [], head: '—', change: 0, tip: '' };

const xAt = (i: number, n: number) => X0 + ((X1 - X0) * i) / (n - 1);

@Component({
  imports: [],
  selector: 'app-revenue-chart',
  host: { class: 'block bg-white rounded-2xl p-4' },
  styleUrl: './revenue-chart.css',
  templateUrl: './revenue-chart.html',
})
export class RevenueChart {
  ranges: { key: RevenueRange; label: string }[] = [
    { key: 'week', label: 'Week' },
    { key: 'month', label: 'Month' },
    { key: 'year', label: 'Year' },
  ];
  gridY = [20, 70, 120, 170, 220];
  /** the top of the scale (฿k): a round number just above the best value, at least ฿4k */
  vMax = computed(() => {
    const max = Math.max(0, ...this.data().values) * 1.1;
    const pow = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
    const nice = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * pow >= max) ?? 10;
    return Math.max(nice * pow, 4);
  });
  yLabels = computed(() =>
    [4, 3, 2, 1, 0].map((k, i) => ({
      y: 24 + i * 50,
      text: `฿${(Math.round(((this.vMax() * k) / 4) * 10) / 10).toLocaleString('en-US')}k`,
    })),
  );

  range = signal<RevenueRange>('year');
  /** from GET /api/v1/dashboard, values in ฿k */
  revenue = input<Partial<Record<RevenueRange, RevenueData>>>({});
  data = computed(() => this.revenue()[this.range()] ?? EMPTY);

  points = computed<Point[]>(() => {
    const v = this.data().values;
    return v.map(
      (val, i) => [xAt(i, v.length), Y_BASE - (val / this.vMax()) * (Y_BASE - Y_TOP)] as const,
    );
  });
  hasData = computed(() => this.points().length > 0);
  line = computed(() => (this.hasData() ? smooth(this.points()) : ''));
  last = computed(() => this.points()[this.points().length - 1]);
  area = computed(() =>
    this.hasData()
      ? `${this.line()} L ${this.last()[0]},${Y_BASE} L ${this.points()[0][0]},${Y_BASE} Z`
      : '',
  );
  xLabels = computed(() =>
    this.data().labels.map((text, i, all) => ({ text, x: xAt(i, all.length) })),
  );
  tipX = computed(() => Math.min(this.last()[0], 702));
  tipY = computed(() => Math.max(this.last()[1] - 34, 4));
}
