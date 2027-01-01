const { round2 } = require('./validators');

const WAGE_TYPES = ['DAILY', 'MONTHLY'];
const ATTENDANCE_STATUSES = ['PRESENT', 'HALF_DAY', 'ABSENT', 'PAID_LEAVE'];
const STAFF_PAYMENT_TYPES = ['SALARY', 'ADVANCE', 'EXTRA'];

const ATTENDANCE_LABELS = {
  PRESENT: 'Present',
  HALF_DAY: 'Half Day',
  ABSENT: 'Absent',
  PAID_LEAVE: 'Paid Leave',
};

const STAFF_PAYMENT_TYPE_LABELS = {
  SALARY: 'Salary / Settlement',
  ADVANCE: 'Advance',
  EXTRA: 'Extra Amount',
};

function daysInMonthFromDate(dateStr) {
  const parts = String(dateStr || '').slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1]) return 30;
  return new Date(parts[0], parts[1], 0).getDate();
}

function attendanceMultiplier(status) {
  switch (String(status || '').toUpperCase()) {
    case 'PRESENT':
    case 'PAID_LEAVE':
      return 1;
    case 'HALF_DAY':
      return 0.5;
    case 'ABSENT':
    default:
      return 0;
  }
}

function computePerDayWage(wageType, wageRate, dateStr) {
  const rate = Number(wageRate || 0);
  if (String(wageType || '').toUpperCase() === 'MONTHLY') {
    const dim = daysInMonthFromDate(dateStr);
    return dim > 0 ? rate / dim : 0;
  }
  return rate;
}

function computeEarnedAmount(wageType, wageRate, status, dateStr) {
  const perDay = computePerDayWage(wageType, wageRate, dateStr);
  return round2(perDay * attendanceMultiplier(status));
}

module.exports = {
  WAGE_TYPES,
  ATTENDANCE_STATUSES,
  STAFF_PAYMENT_TYPES,
  ATTENDANCE_LABELS,
  STAFF_PAYMENT_TYPE_LABELS,
  daysInMonthFromDate,
  attendanceMultiplier,
  computePerDayWage,
  computeEarnedAmount,
};
