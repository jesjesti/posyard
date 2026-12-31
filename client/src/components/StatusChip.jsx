import { Chip } from '@mui/material';

const STATUS_CONFIG = {
  PAID: { label: 'Paid', color: 'success' },
  PARTIAL: { label: 'Partial', color: 'warning' },
  CREDIT: { label: 'Credit', color: 'error' },
  COMPLETED: { label: 'Completed', color: 'success' },
  RECEIVED: { label: 'Received', color: 'success' },
  CANCELLED: { label: 'Cancelled', color: 'default' },
  DEBIT: { label: 'Debit (Out)', color: 'error' },
  CREDIT_ENTRY: { label: 'Credit (In)', color: 'success' },
  WALK_IN: { label: 'Walk-in', color: 'default' },
  REGISTERED: { label: 'Registered', color: 'primary' },
  DRIVER: { label: 'Driver', color: 'secondary' },
};

export default function StatusChip({ status, variant = 'filled', size = 'small' }) {
  const cfg = STATUS_CONFIG[status] || { label: status || '—', color: 'default' };
  return <Chip label={cfg.label} color={cfg.color} variant={variant} size={size} />;
}
