import { Order, OrderLine, TAX_PERCENT } from './order.model';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** unit price plus modifiers, times quantity */
export function lineTotal(l: OrderLine) {
  const extra = (l.modifiers ?? []).reduce((s, m) => s + m.priceDelta, 0);
  return (l.price + extra) * l.qty;
}

/** the total pos-api worked out (after discount); otherwise the sum of the lines, void ones left out */
export function orderTotal(o: Order) {
  return (
    o.total ?? o.lines.filter((l) => l.status !== 'void').reduce((s, l) => s + lineTotal(l), 0)
  );
}

export function vatIncluded(total: number) {
  return round2((total * TAX_PERCENT) / (100 + TAX_PERCENT));
}

export interface OrderMoney {
  total: number;
  paid: number;
  refunded: number;
  due: number;
  refundable: number;
}

export function orderMoney(o: Order): OrderMoney {
  const total = orderTotal(o);
  let paid = 0;
  let refunded = 0;
  for (const p of o.payments) {
    if (p.amount < 0) refunded -= p.amount;
    else paid += p.amount;
  }
  return {
    total,
    paid: round2(paid),
    refunded: round2(refunded),
    due: round2(Math.max(0, total - paid)),
    refundable: round2(paid - refunded),
  };
}
