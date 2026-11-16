import { Component, computed, signal } from '@angular/core';
import { Modal } from '../../../../shared/components/modal/modal';
import { AUDIT_ACTIONS, AUDIT_LOGS } from '../../data/users.mock';
import { AuditAction, AuditLog } from '../../data/user.modal';
import { formatWhen, isoDay } from '../../data/when';

type ResultFilter = '' | 'ok' | 'fail';

@Component({
  selector: 'app-activity-log',
  imports: [Modal],
  templateUrl: './activity-log.html',
  host: { class: 'block' },
})
export class ActivityLog {
  // TODO: GET /api/v1/audit-logs with these filters as query params (server-side paging)
  logs = signal<AuditLog[]>(AUDIT_LOGS);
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
