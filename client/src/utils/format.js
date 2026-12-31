export function formatCurrency(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatQty(value) {
  const num = Number(value || 0);
  return Number.isInteger(num) ? String(num) : num.toFixed(3).replace(/\.?0+$/, '');
}

export function formatDate(value) {
  if (!value) return '—';
  const str = String(value).slice(0, 10);
  const parts = str.split('-');
  if (parts.length !== 3) return str;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthName = months[Number(parts[1]) - 1] || parts[1];
  return `${parts[2]} ${monthName} ${parts[0]}`;
}

export function todayInput() {
  return new Date().toISOString().slice(0, 10);
}

export const PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER'];

export const PAYMENT_MODE_LABELS = {
  CASH: 'Cash',
  UPI: 'UPI / QR',
  BANK_TRANSFER: 'Bank Transfer',
  CHEQUE: 'Cheque',
  CARD: 'Card',
  OTHER: 'Other',
};

export const CUSTOMER_TYPE_LABELS = {
  WALK_IN: 'Walk-in',
  REGISTERED: 'Registered Company',
  DRIVER: 'Vehicle Driver',
};

export const PRODUCT_UNITS = ['Foot', 'Ton', 'Unit', 'Bag', 'Load', 'Piece'];

export const VEHICLE_TYPES = ['Tipper', 'Lorry', 'Pickup', 'Tractor', 'Mini Truck', 'Trailer', 'Other'];

export const ACCOUNTING_CATEGORIES = [
  'Food & Tea',
  'Donation',
  'Fuel / Diesel',
  'Staff Wages',
  'Loading / Unloading',
  'Electricity',
  'Rent',
  'Vehicle Maintenance',
  'Office Supplies',
  'Other Income',
  'Other',
];
