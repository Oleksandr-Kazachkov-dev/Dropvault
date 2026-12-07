import type { Purchase } from '../api.ts';

const STATUS: Record<Purchase['status'], { label: string; tone: string }> = {
  reserved: { label: 'Reserved', tone: 'is-open' },
  awaiting_payment: { label: 'Awaiting payment', tone: 'is-open' },
  payment_failed: { label: 'Payment failed', tone: 'is-bad' },
  paid: { label: 'Paid', tone: 'is-good' },
  expired: { label: 'Expired', tone: '' },
  refund_required: { label: 'Refund due', tone: 'is-bad' },
};

export function StatusBadge({ status }: { status: Purchase['status'] }) {
  const { label, tone } = STATUS[status];
  return <span className={`badge ${tone}`}>{label}</span>;
}
