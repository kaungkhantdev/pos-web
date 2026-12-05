import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Modal } from '../../../../shared/components/modal/modal';
import { AUDIT_ACTIONS, AuditAction, AuditLog } from '../../data/user.modal';
import { formatWhen, isoDay } from '../../data/when';
import { StaffService } from '../../data/staff.service';

type ResultFilter = '' | 'ok' | 'fail';

@Component({
  selector: 'app-activity-log',
  imports: [Modal],
  templateUrl: './activity-log.html',
  host: { class: 'block' },
})
export class ActivityLog implements OnInit {
  private staffService = inject(StaffService);

  /** GET /api/v1/audit-logs: the newest entries, filtered here */
  logs = signal<AuditLog[]>([]);
  loading = signal(false);
  loadFailed = signal(false);

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.staffService.auditLogs().subscribe({
      next: (logs) => {
        this.logs.set(logs);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }
  actions = AUDIT_ACTIONS;
  actionOptions = Object.entries(AUDIT_ACTIONS).map(([value, a]) => ({
    value: value as AuditAction,
    label: a.label,
  }));
  people = computed(() => [...new Set(this.logs().map((l) => l.actor))].sort());
  when = formatWhen;

  person = signal('');
  action = signal<AuditAction | ''>('');
  result = signal<ResultFilter>('');
  from = signal('');
  to = signal('');

  filtered = computed(() => {
    const [p, a, r, from, to] = [
      this.person(),
      this.action(),
      this.result(),
      this.from(),
      this.to(),
    ];
    return this.logs().filter((l) => {
      const day = isoDay(l.at);
      return (
        (!p || l.actor === p) &&
        (!a || l.action === a) &&
        (!r || (r === 'ok') === l.success) &&
        (!from || day >= from) &&
        (!to || day <= to)
      );
    });
  });

  hasFilters = computed(
    () => !!(this.person() || this.action() || this.result() || this.from() || this.to()),
  );

  clearFilters() {
    this.person.set('');
    this.action.set('');
    this.result.set('');
    this.from.set('');
    this.to.set('');
  }

  // ---------- Details ----------
  detailsOpen = signal(false);
  selected = signal<AuditLog | null>(null);

  open(l: AuditLog) {
    this.selected.set(l);
    this.detailsOpen.set(true);
  }
}
