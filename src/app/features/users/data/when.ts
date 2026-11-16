const two = (n: number) => String(n).padStart(2, '0');

export function clock(d: Date): string {
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "Today, 14:22" · "Yesterday, 22:15" · "28 Oct, 21:15" */
export function formatWhen(d: Date, now = new Date()): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return `Today, ${clock(d)}`;
  if (sameDay(d, yesterday)) return `Yesterday, ${clock(d)}`;
  return `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })}, ${clock(d)}`;
}

/** yyyy-mm-dd in local time, as used by <input type="date"> */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
