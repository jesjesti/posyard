import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Avatar,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  formatCurrency,
  formatDate,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  todayInput,
} from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import DateRangeFields from '../components/DateRangeFields';
import ConfirmDialog from '../components/ConfirmDialog';
import PrintReportDialog from '../components/PrintReportDialog';

const ATTENDANCE_OPTIONS = [
  { value: 'PRESENT', label: 'Present', short: 'P', color: 'success' },
  { value: 'HALF_DAY', label: 'Half Day', short: 'H', color: 'warning' },
  { value: 'PAID_LEAVE', label: 'Paid Leave', short: 'L', color: 'info' },
  { value: 'ABSENT', label: 'Absent', short: 'A', color: 'error' },
];

const ATTENDANCE_LABEL_MAP = {
  PRESENT: 'Present',
  HALF_DAY: 'Half Day',
  PAID_LEAVE: 'Paid Leave',
  ABSENT: 'Absent',
};

const ATTENDANCE_COLOR_MAP = {
  PRESENT: 'success',
  HALF_DAY: 'warning',
  PAID_LEAVE: 'info',
  ABSENT: 'error',
};

const PAYMENT_TYPE_LABELS = {
  SALARY: 'Salary / Settlement',
  ADVANCE: 'Advance',
  EXTRA: 'Extra Amount',
};

const PAYMENT_TYPE_COLORS = {
  SALARY: 'success',
  ADVANCE: 'warning',
  EXTRA: 'info',
};

function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function calcPreviewEarned(item, status) {
  if (!status) return 0;
  const perDay = Number(item.per_day_rate || 0);
  if (status === 'PRESENT' || status === 'PAID_LEAVE') return perDay;
  if (status === 'HALF_DAY') return perDay * 0.5;
  return 0;
}

function BalanceChip({ balance }) {
  const val = Number(balance || 0);
  if (Math.abs(val) < 0.01) {
    return <Chip size="small" color="success" label="Settled ✓" />;
  }
  if (val > 0) {
    return <Chip size="small" color="error" variant="outlined" label={`Pending ${formatCurrency(val)}`} />;
  }
  return <Chip size="small" color="info" variant="outlined" label={`Extra / Adv ${formatCurrency(Math.abs(val))}`} />;
}

const emptyStaffForm = {
  name: '',
  phone: '',
  role_title: '',
  tenant_id: 'head_office',
  wage_type: 'DAILY',
  wage_rate: '',
  joining_date: todayInput(),
  notes: '',
};

const emptyPaymentForm = {
  staff_id: '',
  tenant_id: 'head_office',
  payment_type: 'SALARY',
  amount: '',
  payment_date: todayInput(),
  payment_mode: 'CASH',
  reference_no: '',
  notes: '',
};

export default function StaffPage() {
  const { isSuperAdmin, yards, selectedTenantId } = useAuth();
  const { showSuccess, showError } = useToast();

  const [tab, setTab] = useState(0); // 0: Daily Attendance, 1: Staff & Wages, 2: Payouts & Advances
  const [locations, setLocations] = useState([]);
  const [locationFilter, setLocationFilter] = useState('all');

  // Keep local location filter synced with top-bar Super Admin yard switcher
  useEffect(() => {
    if (isSuperAdmin) {
      setLocationFilter(selectedTenantId || 'all');
    }
  }, [isSuperAdmin, selectedTenantId]);

  // --- Attendance state ---
  const [attDate, setAttDate] = useState(todayInput());
  const [attItems, setAttItems] = useState([]);
  const [attDraft, setAttDraft] = useState({}); // staff_id -> { status, notes }
  const [attDirty, setAttDirty] = useState(false);
  const [attLoading, setAttLoading] = useState(false);
  const [attSaving, setAttSaving] = useState(false);

  // --- Attendance history state ---
  const [attHistRecords, setAttHistRecords] = useState([]);
  const [attHistSummary, setAttHistSummary] = useState({
    total_records: 0,
    present: 0,
    half_day: 0,
    paid_leave: 0,
    absent: 0,
    total_earned: 0,
  });
  const [attHistFrom, setAttHistFrom] = useState(`${todayInput().slice(0, 7)}-01`);
  const [attHistTo, setAttHistTo] = useState(todayInput());
  const [attHistStatus, setAttHistStatus] = useState('');
  const [attHistStaffId, setAttHistStaffId] = useState('');
  const [attHistSearch, setAttHistSearch] = useState('');
  const [attHistLoading, setAttHistLoading] = useState(false);

  // --- Staff list state ---
  const [staffList, setStaffList] = useState([]);
  const [staffSearch, setStaffSearch] = useState('');
  const [wageTypeFilter, setWageTypeFilter] = useState('');
  const [staffFrom, setStaffFrom] = useState('');
  const [staffTo, setStaffTo] = useState('');
  const [staffLoading, setStaffLoading] = useState(false);

  // --- Payouts list state ---
  const [payments, setPayments] = useState([]);
  const [paymentSummary, setPaymentSummary] = useState({
    count: 0,
    total_salary: 0,
    total_advance: 0,
    total_extra: 0,
    total_paid: 0,
    ho_paid: 0,
    yard_paid: 0,
  });
  const [paySearch, setPaySearch] = useState('');
  const [payFrom, setPayFrom] = useState(todayInput());
  const [payTo, setPayTo] = useState(todayInput());
  const [payTypeFilter, setPayTypeFilter] = useState('');
  const [payModeFilter, setPayModeFilter] = useState('');
  const [paidByFilter, setPaidByFilter] = useState('all');
  const [payLoading, setPayLoading] = useState(false);

  // --- Modals ---
  const [staffModal, setStaffModal] = useState({ open: false, editing: null });
  const [staffForm, setStaffForm] = useState(emptyStaffForm);
  const [saving, setSaving] = useState(false);

  const [wageModal, setWageModal] = useState({ open: false, staff: null });
  const [wageForm, setWageForm] = useState({ wage_type: 'DAILY', wage_rate: '', effective_from: todayInput(), notes: '' });

  const [payModal, setPayModal] = useState({ open: false, editing: null });
  const [payForm, setPayForm] = useState(emptyPaymentForm);
  const [payStaffOptions, setPayStaffOptions] = useState([]);

  const [ledgerModal, setLedgerModal] = useState({ open: false, staff: null, data: null, loading: false });
  const [ledgerTab, setLedgerTab] = useState(0);
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  const [deleteStaffConfirm, setDeleteStaffConfirm] = useState({ open: false, staff: null, loading: false });
  const [deletePayConfirm, setDeletePayConfirm] = useState({ open: false, payment: null, loading: false });

  const [printAttOpen, setPrintAttOpen] = useState(false);
  const [printAttForm, setPrintAttForm] = useState({
    mode: 'DAY',
    date: todayInput(),
    from: todayInput().slice(0, 8) + '01',
    to: todayInput(),
    tenantId: 'all',
  });
  const [printStaffOpen, setPrintStaffOpen] = useState(false);
  const [printLedgerOpen, setPrintLedgerOpen] = useState(false);
  const [bulkAttOpen, setBulkAttOpen] = useState(false);
  const [bulkAttDate, setBulkAttDate] = useState(todayInput());
  const [singleAttModal, setSingleAttModal] = useState({ open: false, item: null });
  const [singleAttForm, setSingleAttForm] = useState({ date: todayInput(), status: 'PRESENT', notes: '' });

  const locationQueryParams = useMemo(() => {
    if (!isSuperAdmin || !locationFilter || locationFilter === 'all') return {};
    return { tenantId: locationFilter };
  }, [isSuperAdmin, locationFilter]);

  const loadLocations = useCallback(async () => {
    try {
      const { data } = await api.get('/staff/locations');
      setLocations(data.locations || []);
    } catch {
      setLocations([]);
    }
  }, []);

  const loadAttendance = useCallback(async () => {
    setAttLoading(true);
    try {
      const { data } = await api.get('/staff/attendance', {
        params: { date: attDate, ...locationQueryParams },
      });
      const items = data.items || [];
      setAttItems(items);
      const draft = {};
      for (const item of items) {
        draft[item.staff_id] = { status: item.status || '', notes: item.notes || '' };
      }
      setAttDraft(draft);
      setAttDirty(false);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setAttLoading(false);
    }
  }, [attDate, locationQueryParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    try {
      const { data } = await api.get('/staff', {
        params: {
          ...locationQueryParams,
          search: staffSearch || undefined,
          wageType: wageTypeFilter || undefined,
          from: staffFrom || undefined,
          to: staffTo || undefined,
        },
      });
      setStaffList(data.staff || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setStaffLoading(false);
    }
  }, [locationQueryParams, staffSearch, wageTypeFilter, staffFrom, staffTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadPayments = useCallback(async () => {
    setPayLoading(true);
    try {
      const { data } = await api.get('/staff/payments', {
        params: {
          ...locationQueryParams,
          search: paySearch || undefined,
          from: payFrom || undefined,
          to: payTo || undefined,
          paymentType: payTypeFilter || undefined,
          paymentMode: payModeFilter || undefined,
          paidBy: paidByFilter !== 'all' ? paidByFilter : undefined,
        },
      });
      setPayments(data.payments || []);
      setPaymentSummary(
        data.summary || {
          count: 0,
          total_salary: 0,
          total_advance: 0,
          total_extra: 0,
          total_paid: 0,
          ho_paid: 0,
          yard_paid: 0,
        }
      );
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setPayLoading(false);
    }
  }, [locationQueryParams, paySearch, payFrom, payTo, payTypeFilter, payModeFilter, paidByFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadAttendanceHistory = useCallback(async () => {
    setAttHistLoading(true);
    try {
      const { data } = await api.get('/staff/attendance/history', {
        params: {
          ...locationQueryParams,
          from: attHistFrom || undefined,
          to: attHistTo || undefined,
          status: attHistStatus || undefined,
          staffId: attHistStaffId || undefined,
          search: attHistSearch || undefined,
        },
      });
      setAttHistRecords(data.records || []);
      setAttHistSummary(
        data.summary || {
          total_records: 0,
          present: 0,
          half_day: 0,
          paid_leave: 0,
          absent: 0,
          total_earned: 0,
        }
      );
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setAttHistLoading(false);
    }
  }, [locationQueryParams, attHistFrom, attHistTo, attHistStatus, attHistStaffId, attHistSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  useEffect(() => {
    const t = setTimeout(loadAttendanceHistory, 180);
    return () => clearTimeout(t);
  }, [loadAttendanceHistory]);

  useEffect(() => {
    const t = setTimeout(loadStaff, 180);
    return () => clearTimeout(t);
  }, [loadStaff]);

  useEffect(() => {
    const t = setTimeout(loadPayments, 180);
    return () => clearTimeout(t);
  }, [loadPayments]);

  const refreshAll = () => {
    loadAttendance();
    loadAttendanceHistory();
    loadStaff();
    loadPayments();
  };

  // --- Attendance handlers ---
  const setStaffAttStatus = (staffId, status) => {
    setAttDraft((prev) => ({
      ...prev,
      [staffId]: { ...(prev[staffId] || { notes: '' }), status },
    }));
    setAttDirty(true);
  };

  const setStaffAttNotes = (staffId, notes) => {
    setAttDraft((prev) => ({
      ...prev,
      [staffId]: { ...(prev[staffId] || { status: '' }), notes },
    }));
    setAttDirty(true);
  };

  const markAllPresent = () => {
    const next = {};
    for (const item of attItems) {
      next[item.staff_id] = {
        status: 'PRESENT',
        notes: attDraft[item.staff_id]?.notes || '',
      };
    }
    setAttDraft(next);
    setAttDirty(true);
  };

  const loadBulkDraftForDate = async (dateVal) => {
    setBulkAttDate(dateVal);
    try {
      const { data } = await api.get('/staff/attendance', {
        params: { date: dateVal, ...locationQueryParams },
      });
      const draft = {};
      for (const item of data.items || []) {
        draft[item.staff_id] = { status: item.status || '', notes: item.notes || '' };
      }
      setAttDraft(draft);
      setAttDirty(false);
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  const openBulkAttendance = () => {
    const today = todayInput();
    const draft = {};
    for (const item of attItems) {
      draft[item.staff_id] = { status: item.status || '', notes: item.notes || '' };
    }
    setBulkAttDate(today);
    setAttDraft(draft);
    setAttDirty(false);
    setBulkAttOpen(true);
  };

  const openSingleAttendance = (item, dateOverride = null) => {
    setSingleAttForm({
      date: dateOverride ? String(dateOverride).slice(0, 10) : todayInput(),
      status: item.status || 'PRESENT',
      notes: item.notes || '',
    });
    setSingleAttModal({ open: true, item });
  };

  const handleSingleDateChange = async (nextDate) => {
    setSingleAttForm((prev) => ({ ...prev, date: nextDate }));
    if (!singleAttModal.item || !nextDate) return;
    try {
      const { data } = await api.get('/staff/attendance', {
        params: { date: nextDate, ...locationQueryParams },
      });
      const match = (data.items || []).find((i) => i.staff_id === singleAttModal.item.staff_id);
      setSingleAttForm({
        date: nextDate,
        status: match?.status || 'PRESENT',
        notes: match?.notes || '',
      });
    } catch {
      // keep user's current draft if lookup fails
    }
  };

  const saveSingleAttendance = async (e) => {
    e.preventDefault();
    if (!singleAttModal.item || !singleAttForm.status) return;
    setAttSaving(true);
    try {
      await api.post('/staff/attendance/bulk', {
        date: singleAttForm.date,
        entries: [
          {
            staff_id: singleAttModal.item.staff_id,
            status: singleAttForm.status,
            notes: singleAttForm.notes || '',
          },
        ],
      });
      showSuccess(`Attendance saved for ${singleAttModal.item.name} (${formatDate(singleAttForm.date)}).`);
      setSingleAttModal({ open: false, item: null });
      refreshAll();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setAttSaving(false);
    }
  };

  const saveAttendance = async () => {
    const entries = attItems
      .filter((item) => attDraft[item.staff_id]?.status)
      .map((item) => ({
        staff_id: item.staff_id,
        status: attDraft[item.staff_id].status,
        notes: attDraft[item.staff_id].notes || '',
      }));

    if (!entries.length) {
      showError('Please select Present / Half Day / Paid Leave / Absent for at least one staff member.');
      return;
    }

    setAttSaving(true);
    try {
      await api.post('/staff/attendance/bulk', { date: bulkAttDate, entries });
      showSuccess(`Attendance saved for ${entries.length} staff member(s) on ${formatDate(bulkAttDate)}.`);
      setBulkAttOpen(false);
      refreshAll();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setAttSaving(false);
    }
  };

  const attSavedStats = useMemo(() => {
    let present = 0;
    let half = 0;
    let paidLeave = 0;
    let absent = 0;
    let unmarked = 0;
    let totalWages = 0;
    for (const item of attItems) {
      const st = item.status || '';
      if (st === 'PRESENT') present++;
      else if (st === 'HALF_DAY') half++;
      else if (st === 'PAID_LEAVE') paidLeave++;
      else if (st === 'ABSENT') absent++;
      else unmarked++;
      totalWages += Number(item.earned_amount || 0);
    }
    return { total: attItems.length, present, half, paidLeave, absent, unmarked, totalWages };
  }, [attItems]);

  const attDraftStats = useMemo(() => {
    let present = 0;
    let half = 0;
    let paidLeave = 0;
    let absent = 0;
    let unmarked = 0;
    let totalWages = 0;
    for (const item of attItems) {
      const st = attDraft[item.staff_id]?.status || '';
      if (st === 'PRESENT') present++;
      else if (st === 'HALF_DAY') half++;
      else if (st === 'PAID_LEAVE') paidLeave++;
      else if (st === 'ABSENT') absent++;
      else unmarked++;
      totalWages += calcPreviewEarned(item, st);
    }
    return { total: attItems.length, present, half, paidLeave, absent, unmarked, totalWages };
  }, [attItems, attDraft]);

  // --- Staff CRUD (Super Admin only) ---
  const openAddStaff = () => {
    setStaffForm({
      ...emptyStaffForm,
      tenant_id: locationFilter && locationFilter !== 'all' ? locationFilter : 'head_office',
    });
    setStaffModal({ open: true, editing: null });
  };

  const openEditStaff = (s) => {
    setStaffForm({
      name: s.name || '',
      phone: s.phone || '',
      role_title: s.role_title || '',
      tenant_id: s.is_head_office ? 'head_office' : String(s.tenant_id),
      wage_type: s.wage_type || 'DAILY',
      wage_rate: String(s.wage_rate ?? 0),
      joining_date: s.joining_date ? String(s.joining_date).slice(0, 10) : todayInput(),
      notes: s.notes || '',
    });
    setStaffModal({ open: true, editing: s });
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (staffModal.editing) {
        await api.put(`/staff/${staffModal.editing.id}`, staffForm);
        showSuccess('Staff details updated.');
      } else {
        await api.post('/staff', staffForm);
        showSuccess('Staff member added.');
      }
      setStaffModal({ open: false, editing: null });
      refreshAll();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openWagePopup = (s) => {
    setWageForm({
      wage_type: s.wage_type || 'DAILY',
      wage_rate: String(s.wage_rate ?? 0),
      effective_from: todayInput(),
      notes: '',
    });
    setWageModal({ open: true, staff: s });
  };

  const handleSaveWage = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch(`/staff/${wageModal.staff.id}/wage`, wageForm);
      showSuccess(`Wage updated for ${wageModal.staff.name}.`);
      setWageModal({ open: false, staff: null });
      refreshAll();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStaff = async () => {
    setDeleteStaffConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/staff/${deleteStaffConfirm.staff.id}`);
      showSuccess('Staff member removed.');
      setDeleteStaffConfirm({ open: false, staff: null, loading: false });
      refreshAll();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteStaffConfirm((p) => ({ ...p, loading: false }));
    }
  };

  // --- Payouts ---
  const loadPayStaffOptions = async () => {
    try {
      const { data } = await api.get('/staff', { params: isSuperAdmin ? {} : locationQueryParams });
      setPayStaffOptions(data.staff || []);
    } catch {
      setPayStaffOptions(staffList);
    }
  };

  const openPayModal = (staff = null, editingPayment = null) => {
    loadPayStaffOptions();
    if (editingPayment) {
      setPayForm({
        staff_id: String(editingPayment.staff_id),
        tenant_id: editingPayment.tenant_id ? String(editingPayment.tenant_id) : 'head_office',
        payment_type: editingPayment.payment_type || 'SALARY',
        amount: String(editingPayment.amount ?? ''),
        payment_date: editingPayment.payment_date ? String(editingPayment.payment_date).slice(0, 10) : todayInput(),
        payment_mode: editingPayment.payment_mode || 'CASH',
        reference_no: editingPayment.reference_no || '',
        notes: editingPayment.notes || '',
      });
      setPayModal({ open: true, editing: editingPayment });
      return;
    }

    const pending = staff ? Math.max(0, Number(staff.balance_due || 0)) : 0;
    setPayForm({
      ...emptyPaymentForm,
      staff_id: staff ? String(staff.id) : '',
      tenant_id: isSuperAdmin ? 'head_office' : '',
      payment_type: staff && pending <= 0 ? 'ADVANCE' : 'SALARY',
      amount: pending > 0 ? pending.toFixed(2) : '',
      payment_date: todayInput(),
    });
    setPayModal({ open: true, editing: null });
  };

  const selectedPayStaff =
    payStaffOptions.find((s) => String(s.id) === String(payForm.staff_id)) ||
    staffList.find((s) => String(s.id) === String(payForm.staff_id)) ||
    null;
  const currentPayBalance = selectedPayStaff ? Number(selectedPayStaff.balance_due || 0) : 0;
  const enteredPayAmt = Number(payForm.amount || 0);
  const projectedBalance =
    payModal.editing
      ? currentPayBalance + Number(payModal.editing.amount || 0) - enteredPayAmt
      : currentPayBalance - enteredPayAmt;

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!payForm.staff_id) {
      showError('Please select a staff member.');
      return;
    }
    setSaving(true);
    try {
      if (payModal.editing) {
        await api.put(`/staff/payments/${payModal.editing.id}`, payForm);
        showSuccess('Staff payout updated.');
      } else {
        await api.post(`/staff/${payForm.staff_id}/payments`, payForm);
        showSuccess('Staff payout recorded and synced to Accounting.');
      }
      setPayModal({ open: false, editing: null });
      refreshAll();
      if (ledgerModal.open && ledgerModal.staff) {
        loadLedger(ledgerModal.staff, ledgerFrom, ledgerTo);
      }
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = async () => {
    setDeletePayConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/staff/payments/${deletePayConfirm.payment.id}`);
      showSuccess('Staff payout deleted.');
      setDeletePayConfirm({ open: false, payment: null, loading: false });
      refreshAll();
      if (ledgerModal.open && ledgerModal.staff) {
        loadLedger(ledgerModal.staff, ledgerFrom, ledgerTo);
      }
    } catch (err) {
      showError(getErrorMessage(err));
      setDeletePayConfirm((p) => ({ ...p, loading: false }));
    }
  };

  // --- Ledger popup ---
  const loadLedger = async (staff, fromVal = '', toVal = '') => {
    setLedgerModal((prev) => ({ ...prev, open: true, staff, loading: true }));
    try {
      const { data } = await api.get(`/staff/${staff.id}/ledger`, {
        params: { from: fromVal || undefined, to: toVal || undefined },
      });
      setLedgerModal({ open: true, staff, data, loading: false });
    } catch (err) {
      showError(getErrorMessage(err));
      setLedgerModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const openLedger = (staff) => {
    setLedgerTab(0);
    setLedgerFrom('');
    setLedgerTo('');
    loadLedger(staff, '', '');
  };

  const openPrintAttendance = () => {
    const firstOfMonth = `${attDate.slice(0, 7)}-01`;
    setPrintAttForm({
      mode: 'DAY',
      date: attDate,
      from: firstOfMonth,
      to: attDate,
      tenantId: locationFilter || 'all',
    });
    setPrintAttOpen(true);
  };

  const handleDownloadAttendancePdf = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (isSuperAdmin && printAttForm.tenantId && printAttForm.tenantId !== 'all') {
      params.set('tenantId', printAttForm.tenantId);
    }
    if (printAttForm.mode === 'DAY') {
      params.set('date', printAttForm.date);
    } else {
      if (printAttForm.from) params.set('from', printAttForm.from);
      if (printAttForm.to) params.set('to', printAttForm.to);
    }
    window.open(`/api/reports/staff/attendance/pdf?${params.toString()}`, '_blank', 'noopener,noreferrer');
    setPrintAttOpen(false);
  };

  // Staff list KPIs
  const staffTotals = useMemo(() => {
    const dailyCount = staffList.filter((s) => s.wage_type === 'DAILY').length;
    const monthlyCount = staffList.filter((s) => s.wage_type === 'MONTHLY').length;
    const earned = staffList.reduce((sum, s) => sum + Number(s.total_earned || 0), 0);
    const paid = staffList.reduce((sum, s) => sum + Number(s.total_paid || 0), 0);
    const hoPaid = staffList.reduce((sum, s) => sum + Number(s.ho_paid || 0), 0);
    const netBalance = earned - paid;
    return { total: staffList.length, dailyCount, monthlyCount, earned, paid, hoPaid, netBalance };
  }, [staffList]);

  return (
    <Box>
      <Paper
        variant="outlined"
        sx={{
          mb: 2,
          px: 1.25,
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'stretch', md: 'center' },
          justifyContent: 'space-between',
          gap: 1,
          bgcolor: 'background.paper',
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ minHeight: 48 }}
        >
          <Tab icon={<CheckCircleRoundedIcon fontSize="small" />} iconPosition="start" label="Daily Attendance" sx={{ fontWeight: 700, minHeight: 48 }} />
          <Tab icon={<HistoryRoundedIcon fontSize="small" />} iconPosition="start" label="Attendance History" sx={{ fontWeight: 700, minHeight: 48 }} />
          <Tab icon={<BadgeRoundedIcon fontSize="small" />} iconPosition="start" label={`Staff & Wages (${staffList.length})`} sx={{ fontWeight: 700, minHeight: 48 }} />
          <Tab icon={<PaymentsRoundedIcon fontSize="small" />} iconPosition="start" label="Payouts & Advances" sx={{ fontWeight: 700, minHeight: 48 }} />
        </Tabs>

        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ py: { xs: 1, md: 0 }, pr: { md: 0.5 }, flexShrink: 0 }}
        >
          <Button
            size="small"
            variant="outlined"
            startIcon={<PaymentsRoundedIcon fontSize="small" />}
            onClick={() => openPayModal()}
            sx={{ height: 36, whiteSpace: 'nowrap', borderRadius: '10px', flex: { xs: 1, md: '0 0 auto' } }}
          >
            Record Payout
          </Button>
          {isSuperAdmin && (
            <Button
              size="small"
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={openAddStaff}
              sx={{ height: 36, whiteSpace: 'nowrap', borderRadius: '10px', flex: { xs: 1, md: '0 0 auto' } }}
            >
              Add Staff
            </Button>
          )}
        </Stack>
      </Paper>

      {/* ==================== TAB 0: DAILY ATTENDANCE ==================== */}
      {tab === 0 && (
        <Box>
          <Card sx={{ px: 2, py: 1.5, mb: 2 }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.25}
              alignItems={{ xs: 'stretch', sm: 'center' }}
              justifyContent="space-between"
            >
              <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="subtitle2" fontWeight={700} color="text.secondary">
                  Today: {formatDate(attDate)}
                </Typography>

                {isSuperAdmin && (
                  <TextField
                    select
                    label="Location"
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                    fullWidth={false}
                    sx={{ minWidth: 200 }}
                  >
                    <MenuItem value="all">All (Head Office + Yards)</MenuItem>
                    {locations.map((loc) => (
                      <MenuItem key={loc.value} value={loc.value}>
                        {loc.label}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              </Stack>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PrintRoundedIcon fontSize="small" />}
                  onClick={openPrintAttendance}
                  sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
                >
                  Print PDF
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<DoneAllRoundedIcon fontSize="small" />}
                  onClick={openBulkAttendance}
                  disabled={attItems.length === 0}
                  sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
                >
                  Mark Bulk Attendance
                </Button>
              </Stack>
            </Stack>
          </Card>

          {/* Day summary pills (saved values) */}
          <Grid container spacing={1.5} sx={{ mb: 2 }}>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>TOTAL STAFF</Typography>
                <Typography variant="h6">{attSavedStats.total}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="success.main" fontWeight={700}>PRESENT</Typography>
                <Typography variant="h6" color="success.main">{attSavedStats.present}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="warning.main" fontWeight={700}>HALF DAY</Typography>
                <Typography variant="h6" color="warning.main">{attSavedStats.half}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="info.main" fontWeight={700}>PAID LEAVE</Typography>
                <Typography variant="h6" color="info.main">{attSavedStats.paidLeave}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={12} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="error.main" fontWeight={700}>ABSENT</Typography>
                <Typography variant="h6" color="error.main">{attSavedStats.absent}</Typography>
              </Paper>
            </Grid>
          </Grid>

          <Card>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Staff Name</TableCell>
                    <TableCell>Location</TableCell>
                    <TableCell align="center">Status ({formatDate(attDate)})</TableCell>
                    <TableCell>Notes</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!attLoading && attItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 5 }}>
                        <BadgeRoundedIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 0.75 }} />
                        <Typography variant="subtitle2" fontWeight={700}>
                          No active staff found for this location.
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                          {isSuperAdmin
                            ? 'Click "Add Staff" to add staff members for Head Office or any yard.'
                            : 'Ask Head Office (Super Admin) to add staff members to your yard.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    attItems.map((item) => (
                      <TableRow key={item.staff_id} hover>
                        <TableCell>
                          <Stack direction="row" spacing={1.25} alignItems="center">
                            <Avatar
                              sx={{
                                width: 34,
                                height: 34,
                                fontSize: '0.85rem',
                                fontWeight: 700,
                                bgcolor: item.is_head_office ? 'secondary.main' : 'primary.main',
                              }}
                            >
                              {(item.name || 'S')[0].toUpperCase()}
                            </Avatar>
                            <Box>
                              <Typography variant="body2" fontWeight={700}>
                                {item.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {item.role_title || 'Staff'}
                              </Typography>
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            variant={item.is_head_office ? 'filled' : 'outlined'}
                            color={item.is_head_office ? 'secondary' : 'default'}
                            label={item.is_head_office ? 'Head Office' : item.location_name}
                          />
                        </TableCell>
                        <TableCell align="center">
                          {item.status ? (
                            <Chip
                              size="small"
                              color={ATTENDANCE_COLOR_MAP[item.status] || 'default'}
                              label={ATTENDANCE_LABEL_MAP[item.status] || item.status}
                            />
                          ) : (
                            <Chip size="small" variant="outlined" label="Not Marked" />
                          )}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 180 }}>
                            {item.notes || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Button
                            size="small"
                            variant={item.status ? 'outlined' : 'contained'}
                            color={item.status ? 'primary' : 'primary'}
                            startIcon={item.status ? <EditRoundedIcon fontSize="small" /> : <CheckCircleRoundedIcon fontSize="small" />}
                            onClick={() => openSingleAttendance(item)}
                            sx={{ borderRadius: '10px' }}
                          >
                            {item.status ? 'Edit' : 'Mark'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* ==================== TAB 1: ATTENDANCE HISTORY ==================== */}
      {tab === 1 && (
        <Box>
          <Grid container spacing={1.5} sx={{ mb: 2 }}>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>RECORDS</Typography>
                <Typography variant="h6">{attHistSummary.total_records}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="success.main" fontWeight={700}>PRESENT</Typography>
                <Typography variant="h6" color="success.main">{attHistSummary.present}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="warning.main" fontWeight={700}>HALF DAY</Typography>
                <Typography variant="h6" color="warning.main">{attHistSummary.half_day}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="info.main" fontWeight={700}>PAID LEAVE</Typography>
                <Typography variant="h6" color="info.main">{attHistSummary.paid_leave}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={12} sm={4} md={2.4}>
              <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                <Typography variant="caption" color="error.main" fontWeight={700}>ABSENT</Typography>
                <Typography variant="h6" color="error.main">{attHistSummary.absent}</Typography>
              </Paper>
            </Grid>
          </Grid>

          <Card>
            <TableToolbar
              search={attHistSearch}
              onSearchChange={setAttHistSearch}
              searchPlaceholder="Search staff name, role, notes..."
              hasActiveFilters={Boolean(
                attHistStatus || attHistStaffId || attHistFrom || attHistTo || (isSuperAdmin && locationFilter !== 'all')
              )}
              onClearFilters={() => {
                setAttHistSearch('');
                setAttHistStatus('');
                setAttHistStaffId('');
                setAttHistFrom('');
                setAttHistTo('');
                if (isSuperAdmin) setLocationFilter('all');
              }}
              onPrint={openPrintAttendance}
              countLabel={`${attHistRecords.length} record(s)`}
              actions={
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<DoneAllRoundedIcon fontSize="small" />}
                  onClick={openBulkAttendance}
                  disabled={attItems.length === 0}
                  sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
                >
                  Mark Bulk Attendance
                </Button>
              }
              filters={
                <>
                  <DateRangeFields
                    from={attHistFrom}
                    to={attHistTo}
                    onChange={(f, t) => {
                      setAttHistFrom(f);
                      setAttHistTo(t);
                    }}
                  />
                  {isSuperAdmin && (
                    <TextField
                      select
                      label="Location"
                      value={locationFilter}
                      onChange={(e) => setLocationFilter(e.target.value)}
                    >
                      <MenuItem value="all">All Locations</MenuItem>
                      {locations.map((loc) => (
                        <MenuItem key={loc.value} value={loc.value}>
                          {loc.label}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                  <TextField
                    select
                    label="Staff Member"
                    value={attHistStaffId}
                    onChange={(e) => setAttHistStaffId(e.target.value)}
                  >
                    <MenuItem value="">All Staff</MenuItem>
                    {staffList.map((s) => (
                      <MenuItem key={s.id} value={String(s.id)}>
                        {s.name} ({s.is_head_office ? 'Head Office' : s.location_name})
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    label="Status"
                    value={attHistStatus}
                    onChange={(e) => setAttHistStatus(e.target.value)}
                  >
                    <MenuItem value="">All Statuses</MenuItem>
                    {ATTENDANCE_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </>
              }
            />
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Staff Name</TableCell>
                    <TableCell>Location</TableCell>
                    <TableCell align="center">Status</TableCell>
                    <TableCell>Notes</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!attHistLoading && attHistRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 5 }}>
                        <Typography color="text.secondary">
                          No marked attendance found for the selected filter. Try changing the date range or click &quot;All Dates&quot;.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    attHistRecords.map((r) => (
                      <TableRow key={r.id} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                          {formatDate(r.attendance_date)}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={700}>
                            {r.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {r.role_title || 'Staff'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            variant={r.is_head_office ? 'filled' : 'outlined'}
                            color={r.is_head_office ? 'secondary' : 'default'}
                            label={r.is_head_office ? 'Head Office' : r.location_name}
                          />
                        </TableCell>
                        <TableCell align="center">
                          <Chip
                            size="small"
                            color={ATTENDANCE_COLOR_MAP[r.status] || 'default'}
                            label={ATTENDANCE_LABEL_MAP[r.status] || r.status}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 200 }}>
                            {r.notes || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Edit Attendance">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => openSingleAttendance(r, r.attendance_date)}
                            >
                              <EditRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* ==================== TAB 2: STAFF & WAGES ==================== */}
      {tab === 2 && (
        <Box>
          {!isSuperAdmin && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Staff addition, wage changes, and removal are managed by <strong>Head Office (Super Admin)</strong>. You can view your yard staff, mark daily attendance, record payouts, and see Head Office payouts here.
            </Alert>
          )}

          <Grid container spacing={2} sx={{ mb: 2.5 }}>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>TOTAL STAFF</Typography>
                <Typography variant="h6">{staffTotals.total}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {staffTotals.dailyCount} Daily • {staffTotals.monthlyCount} Monthly
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>TOTAL EARNED</Typography>
                <Typography variant="h6">{formatCurrency(staffTotals.earned)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>TOTAL PAID (ALL)</Typography>
                <Typography variant="h6" color="success.main">{formatCurrency(staffTotals.paid)}</Typography>
                {staffTotals.hoPaid > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    Incl. {formatCurrency(staffTotals.hoPaid)} from Head Office
                  </Typography>
                )}
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  {staffTotals.netBalance >= 0 ? 'NET PENDING TO PAY' : 'NET EXTRA / ADVANCE'}
                </Typography>
                <Typography variant="h6" color={staffTotals.netBalance >= 0 ? 'error.main' : 'info.main'}>
                  {formatCurrency(Math.abs(staffTotals.netBalance))}
                </Typography>
              </Paper>
            </Grid>
          </Grid>

          <Card>
            <TableToolbar
              search={staffSearch}
              onSearchChange={setStaffSearch}
              searchPlaceholder="Search staff name, phone, role..."
              hasActiveFilters={Boolean(wageTypeFilter || staffFrom || staffTo || (isSuperAdmin && locationFilter !== 'all'))}
              onClearFilters={() => {
                setStaffSearch('');
                setWageTypeFilter('');
                setStaffFrom('');
                setStaffTo('');
                if (isSuperAdmin) setLocationFilter('all');
              }}
              onPrint={() => setPrintStaffOpen(true)}
              countLabel={`${staffList.length} staff`}
              filters={
                <>
                  {isSuperAdmin && (
                    <TextField
                      select
                      label="Location"
                      value={locationFilter}
                      onChange={(e) => setLocationFilter(e.target.value)}
                      fullWidth={false}
                      sx={{ width: 195 }}
                    >
                      <MenuItem value="all">All Locations</MenuItem>
                      {locations.map((loc) => (
                        <MenuItem key={loc.value} value={loc.value}>
                          {loc.label}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                  <TextField
                    select
                    label="Wage Scheme"
                    value={wageTypeFilter}
                    onChange={(e) => setWageTypeFilter(e.target.value)}
                    fullWidth={false}
                    sx={{ width: 145 }}
                  >
                    <MenuItem value="">All</MenuItem>
                    <MenuItem value="DAILY">Daily Wage</MenuItem>
                    <MenuItem value="MONTHLY">Monthly Salary</MenuItem>
                  </TextField>
                  <DateRangeFields
                    from={staffFrom}
                    to={staffTo}
                    onChange={(f, t) => {
                      setStaffFrom(f);
                      setStaffTo(t);
                    }}
                  />
                </>
              }
            />
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Staff Name</TableCell>
                    <TableCell>Location</TableCell>
                    <TableCell>Wage Scheme</TableCell>
                    <TableCell align="center">Attendance</TableCell>
                    <TableCell align="right">Earned</TableCell>
                    <TableCell align="right">Paid (HO + Yard)</TableCell>
                    <TableCell align="right">Balance</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!staffLoading && staffList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 5 }}>
                        <Typography color="text.secondary">
                          No staff found. {isSuperAdmin ? 'Click "Add Staff" to register staff.' : 'Contact Head Office to add staff.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    staffList.map((s) => (
                      <TableRow key={s.id} hover>
                        <TableCell>
                          <Typography variant="body2" fontWeight={700}>
                            {s.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {s.role_title || 'Staff'}
                            {s.phone ? ` • ${s.phone}` : ''}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            color={s.is_head_office ? 'secondary' : 'default'}
                            variant={s.is_head_office ? 'filled' : 'outlined'}
                            label={s.is_head_office ? 'Head Office' : s.location_name}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>
                            {formatCurrency(s.wage_rate)}
                          </Typography>
                          <Chip
                            size="small"
                            variant="outlined"
                            color={s.wage_type === 'MONTHLY' ? 'primary' : 'default'}
                            label={s.wage_type === 'MONTHLY' ? 'Monthly' : 'Daily'}
                            sx={{ height: 20, fontSize: '0.68rem', mt: 0.25 }}
                          />
                        </TableCell>
                        <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography variant="caption" fontWeight={600}>
                            {Number(s.days_present)}P • {Number(s.days_half)}H • {Number(s.days_paid_leave)}L • {Number(s.days_absent)}A
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          {formatCurrency(s.total_earned)}
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight={600} color="success.main">
                            {formatCurrency(s.total_paid)}
                          </Typography>
                          {(Number(s.ho_paid) > 0 || Number(s.yard_paid) > 0) && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              HO: {formatCurrency(s.ho_paid)} • Y: {formatCurrency(s.yard_paid)}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <BalanceChip balance={s.balance_due} />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Button size="small" variant="contained" onClick={() => openPayModal(s)} sx={{ mr: 0.5 }}>
                            Pay
                          </Button>
                          <Tooltip title="Attendance & Payout History">
                            <IconButton size="small" color="primary" onClick={() => openLedger(s)}>
                              <HistoryRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {isSuperAdmin && (
                            <>
                              <Tooltip title="Update Wage">
                                <IconButton size="small" color="secondary" onClick={() => openWagePopup(s)}>
                                  <TuneRoundedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Edit Staff">
                                <IconButton size="small" onClick={() => openEditStaff(s)}>
                                  <EditRoundedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Remove Staff">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => setDeleteStaffConfirm({ open: true, staff: s, loading: false })}
                                >
                                  <DeleteRoundedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* ==================== TAB 3: PAYOUTS & ADVANCES ==================== */}
      {tab === 3 && (
        <Box>
          <Grid container spacing={2} sx={{ mb: 2.5 }}>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>SALARY / SETTLEMENTS</Typography>
                <Typography variant="h6" color="success.main">{formatCurrency(paymentSummary.total_salary)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>ADVANCES GIVEN</Typography>
                <Typography variant="h6" color="warning.main">{formatCurrency(paymentSummary.total_advance)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>EXTRA AMOUNTS</Typography>
                <Typography variant="h6" color="info.main">{formatCurrency(paymentSummary.total_extra)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>TOTAL OUTFLOW</Typography>
                <Typography variant="h6" color="primary.main">{formatCurrency(paymentSummary.total_paid)}</Typography>
                <Typography variant="caption" color="text.secondary">
                  HO: {formatCurrency(paymentSummary.ho_paid)} • Yard: {formatCurrency(paymentSummary.yard_paid)}
                </Typography>
              </Paper>
            </Grid>
          </Grid>

          <Card>
            <TableToolbar
              search={paySearch}
              onSearchChange={setPaySearch}
              searchPlaceholder="Search staff name, ref, notes..."
              hasActiveFilters={Boolean(payTypeFilter || payModeFilter || paidByFilter !== 'all' || payFrom || payTo)}
              onClearFilters={() => {
                setPaySearch('');
                setPayTypeFilter('');
                setPayModeFilter('');
                setPaidByFilter('all');
                setPayFrom('');
                setPayTo('');
              }}
              countLabel={`${payments.length} payout(s)`}
              filters={
                <>
                  <DateRangeFields
                    from={payFrom}
                    to={payTo}
                    onChange={(f, t) => {
                      setPayFrom(f);
                      setPayTo(t);
                    }}
                  />
                  <TextField
                    select
                    label="Type"
                    value={payTypeFilter}
                    onChange={(e) => setPayTypeFilter(e.target.value)}
                    fullWidth={false}
                    sx={{ width: 145 }}
                  >
                    <MenuItem value="">All Types</MenuItem>
                    <MenuItem value="SALARY">Salary / Settlement</MenuItem>
                    <MenuItem value="ADVANCE">Advance</MenuItem>
                    <MenuItem value="EXTRA">Extra Amount</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="Mode"
                    value={payModeFilter}
                    onChange={(e) => setPayModeFilter(e.target.value)}
                    fullWidth={false}
                    sx={{ width: 135 }}
                  >
                    <MenuItem value="">All Modes</MenuItem>
                    {PAYMENT_MODES.map((m) => (
                      <MenuItem key={m} value={m}>
                        {PAYMENT_MODE_LABELS[m]}
                      </MenuItem>
                    ))}
                  </TextField>
                  {isSuperAdmin && (
                    <TextField
                      select
                      label="Paid By"
                      value={paidByFilter}
                      onChange={(e) => setPaidByFilter(e.target.value)}
                      fullWidth={false}
                      sx={{ width: 175 }}
                    >
                      <MenuItem value="all">All Payers</MenuItem>
                      <MenuItem value="head_office">Head Office</MenuItem>
                      {yards.map((y) => (
                        <MenuItem key={y.id} value={String(y.id)}>
                          {y.business_name}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                </>
              }
            />
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Staff</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Paid By</TableCell>
                    <TableCell>Mode</TableCell>
                    <TableCell>Reference / Notes</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!payLoading && payments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 5 }}>
                        <Typography color="text.secondary">
                          No staff payouts found for the selected filter. Click "Record Payout" or "All" to view history.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    payments.map((p) => {
                      const canEdit = isSuperAdmin || p.tenant_id !== null;
                      return (
                        <TableRow key={p.id} hover>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(p.payment_date)}</TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={700}>
                              {p.staff_name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {p.staff_is_head_office ? 'Head Office Staff' : p.staff_location_name}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              color={PAYMENT_TYPE_COLORS[p.payment_type] || 'default'}
                              label={PAYMENT_TYPE_LABELS[p.payment_type] || p.payment_type}
                            />
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              variant="outlined"
                              color={p.tenant_id === null ? 'secondary' : 'primary'}
                              label={p.paid_by_label}
                            />
                          </TableCell>
                          <TableCell>{PAYMENT_MODE_LABELS[p.payment_mode] || p.payment_mode}</TableCell>
                          <TableCell>
                            <Typography variant="body2">{p.reference_no || '—'}</Typography>
                            {p.notes && (
                              <Typography variant="caption" color="text.secondary">
                                {p.notes}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>
                            {formatCurrency(p.amount)}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {canEdit ? (
                              <>
                                <Tooltip title="Edit Payout">
                                  <IconButton size="small" onClick={() => openPayModal(null, p)}>
                                    <EditRoundedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Delete Payout">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => setDeletePayConfirm({ open: true, payment: p, loading: false })}
                                  >
                                    <DeleteRoundedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </>
                            ) : (
                              <Typography variant="caption" color="text.disabled">
                                HO entry
                              </Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* ==================== ADD / EDIT STAFF DIALOG (SUPER ADMIN) ==================== */}
      <Dialog open={staffModal.open} onClose={() => setStaffModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSaveStaff}>
          <DialogTitle sx={{ fontWeight: 700 }}>{staffModal.editing ? 'Edit Staff Member' : 'Add New Staff Member'}</DialogTitle>
          <DialogContent dividers>
            <Grid container spacing={2} sx={{ pt: 0.5 }}>
              <Grid item xs={12} sm={7}>
                <TextField
                  label="Staff Full Name *"
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={5}>
                <TextField
                  label="Phone Number"
                  value={staffForm.phone}
                  onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Assigned Location *"
                  value={staffForm.tenant_id}
                  onChange={(e) => setStaffForm({ ...staffForm, tenant_id: e.target.value })}
                  required
                >
                  {locations.map((loc) => (
                    <MenuItem key={loc.value} value={loc.value}>
                      {loc.label}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Role / Work Type"
                  placeholder="e.g., Loader, Operator, Accountant"
                  value={staffForm.role_title}
                  onChange={(e) => setStaffForm({ ...staffForm, role_title: e.target.value })}
                />
              </Grid>

              <Grid item xs={12}>
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
                  <Typography variant="body2" fontWeight={600} color="text.secondary">
                    Wage Scheme:
                  </Typography>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={staffForm.wage_type}
                    onChange={(_, val) => val && setStaffForm({ ...staffForm, wage_type: val })}
                  >
                    <ToggleButton value="DAILY">Daily Wage (₹ / day)</ToggleButton>
                    <ToggleButton value="MONTHLY">Monthly Salary (₹ / month)</ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
              </Grid>

              <Grid item xs={12} sm={6}>
                <TextField
                  label={staffForm.wage_type === 'MONTHLY' ? 'Monthly Salary (₹) *' : 'Daily Wage (₹) *'}
                  type="number"
                  inputProps={{ step: '0.01', min: '0' }}
                  value={staffForm.wage_rate}
                  onChange={(e) => setStaffForm({ ...staffForm, wage_rate: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Joining Date"
                  type="date"
                  InputLabelProps={{ shrink: true }}
                  value={staffForm.joining_date}
                  onChange={(e) => setStaffForm({ ...staffForm, joining_date: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Notes"
                  multiline
                  rows={2}
                  value={staffForm.notes}
                  onChange={(e) => setStaffForm({ ...staffForm, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setStaffModal({ open: false, editing: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : staffModal.editing ? 'Update Staff' : 'Add Staff'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* ==================== QUICK UPDATE WAGE DIALOG (SUPER ADMIN) ==================== */}
      <Dialog open={wageModal.open} onClose={() => setWageModal({ open: false, staff: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveWage}>
          <DialogTitle sx={{ fontWeight: 700 }}>Update Staff Wage</DialogTitle>
          <DialogContent dividers>
            <Alert severity="info" sx={{ mb: 2 }}>
              <strong>{wageModal.staff?.name}</strong> — Current:{' '}
              {formatCurrency(wageModal.staff?.wage_rate)} / {wageModal.staff?.wage_type === 'MONTHLY' ? 'Month' : 'Day'}
              <Typography variant="caption" sx={{ display: 'block', mt: 0.25 }}>
                Past marked attendance stays protected with its original rate.
              </Typography>
            </Alert>
            <Stack spacing={2}>
              <ToggleButtonGroup
                fullWidth
                exclusive
                size="small"
                value={wageForm.wage_type}
                onChange={(_, val) => val && setWageForm({ ...wageForm, wage_type: val })}
              >
                <ToggleButton value="DAILY">Daily Wage</ToggleButton>
                <ToggleButton value="MONTHLY">Monthly Salary</ToggleButton>
              </ToggleButtonGroup>
              <TextField
                label={wageForm.wage_type === 'MONTHLY' ? 'New Monthly Salary (₹) *' : 'New Daily Wage (₹) *'}
                type="number"
                inputProps={{ step: '0.01', min: '0' }}
                value={wageForm.wage_rate}
                onChange={(e) => setWageForm({ ...wageForm, wage_rate: e.target.value })}
                required
              />
              <TextField
                label="Effective From"
                type="date"
                InputLabelProps={{ shrink: true }}
                value={wageForm.effective_from}
                onChange={(e) => setWageForm({ ...wageForm, effective_from: e.target.value })}
                required
              />
              <TextField
                label="Reason / Notes"
                placeholder="e.g., Annual hike, role change"
                value={wageForm.notes}
                onChange={(e) => setWageForm({ ...wageForm, notes: e.target.value })}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setWageModal({ open: false, staff: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Updating...' : 'Update Wage'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* ==================== RECORD / EDIT PAYOUT DIALOG ==================== */}
      <Dialog open={payModal.open} onClose={() => setPayModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSavePayment}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {payModal.editing ? 'Edit Staff Payout' : 'Record Staff Payout'}
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Autocomplete
                options={payStaffOptions.length ? payStaffOptions : staffList}
                disabled={Boolean(payModal.editing)}
                value={selectedPayStaff}
                onChange={(_, val) => {
                  const bal = val ? Number(val.balance_due || 0) : 0;
                  setPayForm((prev) => ({
                    ...prev,
                    staff_id: val ? String(val.id) : '',
                    payment_type: val && bal <= 0 ? 'ADVANCE' : 'SALARY',
                    amount: !prev.amount && bal > 0 ? bal.toFixed(2) : prev.amount,
                  }));
                }}
                getOptionLabel={(opt) => `${opt.name} (${opt.is_head_office ? 'Head Office' : opt.location_name})`}
                isOptionEqualToValue={(opt, val) => String(opt.id) === String(val.id)}
                renderOption={(props, opt) => {
                  const { key, ...optionProps } = props;
                  return (
                    <Box
                      component="li"
                      key={opt.id}
                      {...optionProps}
                      sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between !important', gap: 1 }}
                    >
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {opt.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {opt.is_head_office ? 'Head Office' : opt.location_name} • {opt.role_title || 'Staff'}
                        </Typography>
                      </Box>
                      <BalanceChip balance={opt.balance_due} />
                    </Box>
                  );
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Select Staff *" placeholder="Choose staff member..." required={!payForm.staff_id} />
                )}
              />

              {selectedPayStaff && (
                <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.subtle' }}>
                  <Grid container spacing={1}>
                    <Grid item xs={4}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>EARNED</Typography>
                      <Typography variant="subtitle2" fontWeight={700}>{formatCurrency(selectedPayStaff.total_earned)}</Typography>
                    </Grid>
                    <Grid item xs={4}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>PAID (HO+YARD)</Typography>
                      <Typography variant="subtitle2" fontWeight={700} color="success.main">{formatCurrency(selectedPayStaff.total_paid)}</Typography>
                    </Grid>
                    <Grid item xs={4} sx={{ textAlign: 'right' }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>CURRENT</Typography>
                      <Box sx={{ mt: 0.25 }}>
                        <BalanceChip balance={selectedPayStaff.balance_due} />
                      </Box>
                    </Grid>
                  </Grid>
                </Paper>
              )}

              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.75 }}>
                  PAYMENT TYPE
                </Typography>
                <ToggleButtonGroup
                  fullWidth
                  exclusive
                  size="small"
                  value={payForm.payment_type}
                  onChange={(_, val) => val && setPayForm({ ...payForm, payment_type: val })}
                >
                  <ToggleButton value="SALARY">Salary / Pending</ToggleButton>
                  <ToggleButton value="ADVANCE">Advance</ToggleButton>
                  <ToggleButton value="EXTRA">Extra Amount</ToggleButton>
                </ToggleButtonGroup>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Amount (₹) *"
                    type="number"
                    inputProps={{ step: '0.01', min: '0.01' }}
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    required
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Payment Date *"
                    type="date"
                    InputLabelProps={{ shrink: true }}
                    value={payForm.payment_date}
                    onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
                    required
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Payment Mode"
                    value={payForm.payment_mode}
                    onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}
                  >
                    {PAYMENT_MODES.map((m) => (
                      <MenuItem key={m} value={m}>
                        {PAYMENT_MODE_LABELS[m]}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                {isSuperAdmin && (
                  <Grid item xs={12} sm={6}>
                    <TextField
                      select
                      label="Paid From (HO / Yard)"
                      value={payForm.tenant_id}
                      onChange={(e) => setPayForm({ ...payForm, tenant_id: e.target.value })}
                      helperText="Any yard staff can collect directly from Head Office."
                    >
                      <MenuItem value="head_office">Head Office</MenuItem>
                      {yards.map((y) => (
                        <MenuItem key={y.id} value={String(y.id)}>
                          {y.business_name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}
                <Grid item xs={12} sm={isSuperAdmin ? 12 : 6}>
                  <TextField
                    label="Reference / Voucher No."
                    value={payForm.reference_no}
                    onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    label="Notes / Reason"
                    multiline
                    rows={2}
                    placeholder="e.g., Weekly advance, festival extra, full month settlement"
                    value={payForm.notes}
                    onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                  />
                </Grid>
              </Grid>

              {selectedPayStaff && enteredPayAmt > 0 && (
                <Alert severity={projectedBalance < 0 ? 'info' : 'success'}>
                  After this payout:{' '}
                  <strong>
                    {Math.abs(projectedBalance) < 0.01
                      ? 'Account Settled (₹0.00)'
                      : projectedBalance > 0
                      ? `Pending ${formatCurrency(projectedBalance)}`
                      : `Extra / Advance Taken ${formatCurrency(Math.abs(projectedBalance))}`}
                  </strong>
                  . Automatically recorded in Accounting Day Book.
                </Alert>
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setPayModal({ open: false, editing: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving || !payForm.staff_id}>
              {saving ? 'Saving...' : payModal.editing ? 'Update Payout' : 'Save Payout'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* ==================== STAFF LEDGER / HISTORY DIALOG ==================== */}
      <Dialog
        open={ledgerModal.open}
        onClose={() => setLedgerModal({ open: false, staff: null, data: null, loading: false })}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              {ledgerModal.staff?.name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {ledgerModal.staff?.is_head_office ? 'Head Office' : ledgerModal.staff?.location_name} •{' '}
              {formatCurrency(ledgerModal.staff?.wage_rate)} / {ledgerModal.staff?.wage_type === 'MONTHLY' ? 'Month' : 'Day'}
            </Typography>
          </Box>
          <Button
            size="small"
            variant="outlined"
            startIcon={<PrintRoundedIcon />}
            onClick={() => setPrintLedgerOpen(true)}
          >
            Print Ledger PDF
          </Button>
        </DialogTitle>
        <DialogContent dividers>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 2 }}>
            <DateRangeFields
              from={ledgerFrom}
              to={ledgerTo}
              onChange={(f, t) => {
                setLedgerFrom(f);
                setLedgerTo(t);
                if (ledgerModal.staff) loadLedger(ledgerModal.staff, f, t);
              }}
            />
          </Stack>

          {ledgerModal.data?.summary && (
            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>EARNED</Typography>
                  <Typography variant="subtitle1" fontWeight={700}>{formatCurrency(ledgerModal.data.summary.total_earned)}</Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>PAID BY HO</Typography>
                  <Typography variant="subtitle1" fontWeight={700} color="secondary.main">{formatCurrency(ledgerModal.data.summary.ho_paid)}</Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>PAID BY YARD</Typography>
                  <Typography variant="subtitle1" fontWeight={700} color="success.main">{formatCurrency(ledgerModal.data.summary.yard_paid)}</Typography>
                </Paper>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>NET BALANCE</Typography>
                  <Box sx={{ mt: 0.25 }}>
                    <BalanceChip balance={ledgerModal.data.summary.balance_due} />
                  </Box>
                </Paper>
              </Grid>
            </Grid>
          )}

          <Tabs value={ledgerTab} onChange={(_, v) => setLedgerTab(v)} sx={{ mb: 1.5 }}>
            <Tab label={`Payouts (${ledgerModal.data?.payments?.length || 0})`} sx={{ fontWeight: 600 }} />
            <Tab label={`Attendance (${ledgerModal.data?.attendance?.length || 0})`} sx={{ fontWeight: 600 }} />
            <Tab label={`Wage History (${ledgerModal.data?.wage_history?.length || 0})`} sx={{ fontWeight: 600 }} />
          </Tabs>
          <Divider sx={{ mb: 1.5 }} />

          {ledgerTab === 0 && (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Paid By</TableCell>
                    <TableCell>Mode</TableCell>
                    <TableCell>Notes</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(ledgerModal.data?.payments || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                        <Typography color="text.secondary">No payouts recorded.</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    (ledgerModal.data?.payments || []).map((p) => {
                      const canEdit = isSuperAdmin || p.tenant_id !== null;
                      return (
                        <TableRow key={p.id}>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(p.payment_date)}</TableCell>
                          <TableCell>
                            <Chip size="small" color={PAYMENT_TYPE_COLORS[p.payment_type]} label={PAYMENT_TYPE_LABELS[p.payment_type]} />
                          </TableCell>
                          <TableCell>
                            <Chip size="small" variant="outlined" color={p.tenant_id === null ? 'secondary' : 'primary'} label={p.paid_by_label} />
                          </TableCell>
                          <TableCell>{PAYMENT_MODE_LABELS[p.payment_mode] || p.payment_mode}</TableCell>
                          <TableCell>{p.notes || p.reference_no || '—'}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(p.amount)}</TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {canEdit && (
                              <>
                                <IconButton size="small" onClick={() => openPayModal(null, { ...p, staff_id: ledgerModal.staff.id })}>
                                  <EditRoundedIcon fontSize="small" />
                                </IconButton>
                                <IconButton size="small" color="error" onClick={() => setDeletePayConfirm({ open: true, payment: p, loading: false })}>
                                  <DeleteRoundedIcon fontSize="small" />
                                </IconButton>
                              </>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {ledgerTab === 1 && (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Rate Snapshot</TableCell>
                    <TableCell>Notes</TableCell>
                    <TableCell align="right">Earned</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(ledgerModal.data?.attendance || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 3 }}>
                        <Typography color="text.secondary">No attendance records found.</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    (ledgerModal.data?.attendance || []).map((a) => (
                      <TableRow key={a.id}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(a.attendance_date)}</TableCell>
                        <TableCell>
                          <Chip size="small" color={ATTENDANCE_COLOR_MAP[a.status]} label={ATTENDANCE_LABEL_MAP[a.status] || a.status} />
                        </TableCell>
                        <TableCell>
                          {formatCurrency(a.wage_rate)} / {a.wage_type === 'MONTHLY' ? 'mo' : 'day'}
                        </TableCell>
                        <TableCell>{a.notes || '—'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(a.earned_amount)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {ledgerTab === 2 && (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Effective From</TableCell>
                    <TableCell>Previous</TableCell>
                    <TableCell>Updated To</TableCell>
                    <TableCell>Reason / Notes</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(ledgerModal.data?.wage_history || []).map((w) => (
                    <TableRow key={w.id}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(w.effective_from)}</TableCell>
                      <TableCell>
                        {w.previous_wage_rate !== null
                          ? `${formatCurrency(w.previous_wage_rate)} / ${w.previous_wage_type === 'MONTHLY' ? 'mo' : 'day'}`
                          : 'Initial'}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>
                        {formatCurrency(w.wage_rate)} / {w.wage_type === 'MONTHLY' ? 'mo' : 'day'}
                      </TableCell>
                      <TableCell>{w.notes || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setLedgerModal({ open: false, staff: null, data: null, loading: false })} variant="outlined" color="inherit">
            Close
          </Button>
          {ledgerModal.staff && (
            <Button variant="contained" startIcon={<PaymentsRoundedIcon />} onClick={() => openPayModal(ledgerModal.staff)}>
              Record Payout
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* ==================== PRINT ATTENDANCE DIALOG ==================== */}
      <Dialog open={printAttOpen} onClose={() => setPrintAttOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleDownloadAttendancePdf}>
          <DialogTitle sx={{ fontWeight: 700 }}>Print Attendance PDF</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <ToggleButtonGroup
                fullWidth
                exclusive
                size="small"
                value={printAttForm.mode}
                onChange={(_, val) => val && setPrintAttForm({ ...printAttForm, mode: val })}
              >
                <ToggleButton value="DAY">Single Day Sheet</ToggleButton>
                <ToggleButton value="RANGE">Date Range Summary</ToggleButton>
              </ToggleButtonGroup>

              {isSuperAdmin && (
                <TextField
                  select
                  label="Location"
                  value={printAttForm.tenantId}
                  onChange={(e) => setPrintAttForm({ ...printAttForm, tenantId: e.target.value })}
                >
                  <MenuItem value="all">All (Head Office + Yards)</MenuItem>
                  {locations.map((loc) => (
                    <MenuItem key={loc.value} value={loc.value}>
                      {loc.label}
                    </MenuItem>
                  ))}
                </TextField>
              )}

              {printAttForm.mode === 'DAY' ? (
                <TextField
                  label="Attendance Date"
                  type="date"
                  InputLabelProps={{ shrink: true }}
                  value={printAttForm.date}
                  onChange={(e) => setPrintAttForm({ ...printAttForm, date: e.target.value })}
                  required
                />
              ) : (
                <>
                  <TextField
                    label="From Date"
                    type="date"
                    InputLabelProps={{ shrink: true }}
                    value={printAttForm.from}
                    onChange={(e) => setPrintAttForm({ ...printAttForm, from: e.target.value })}
                    required
                  />
                  <TextField
                    label="To Date"
                    type="date"
                    InputLabelProps={{ shrink: true }}
                    value={printAttForm.to}
                    onChange={(e) => setPrintAttForm({ ...printAttForm, to: e.target.value })}
                    required
                  />
                </>
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setPrintAttOpen(false)} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" startIcon={<PrintRoundedIcon />}>
              Generate PDF
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <PrintReportDialog
        open={printStaffOpen}
        onClose={() => setPrintStaffOpen(false)}
        title="Print Staff Wages & Balances PDF"
        endpoint="/api/reports/staff/pdf"
        showDateRange={true}
        initialFilters={{ search: staffSearch, wageType: wageTypeFilter, balance: '', from: staffFrom, to: staffTo }}
        fields={[
          {
            name: 'wageType',
            label: 'Wage Scheme',
            type: 'select',
            options: [
              { value: '', label: 'All Schemes' },
              { value: 'DAILY', label: 'Daily Wage' },
              { value: 'MONTHLY', label: 'Monthly Salary' },
            ],
          },
          {
            name: 'balance',
            label: 'Balance Filter',
            type: 'select',
            options: [
              { value: '', label: 'All Staff' },
              { value: 'DUE', label: 'Pending Due Only' },
              { value: 'EXTRA', label: 'Extra / Advance Taken Only' },
              { value: 'SETTLED', label: 'Settled Only' },
            ],
          },
        ]}
      />

      {ledgerModal.staff && (
        <PrintReportDialog
          open={printLedgerOpen}
          onClose={() => setPrintLedgerOpen(false)}
          title={`Print Ledger — ${ledgerModal.staff.name}`}
          endpoint={`/api/reports/staff/${ledgerModal.staff.id}/ledger/pdf`}
          showDateRange={true}
          initialFilters={{ from: ledgerFrom, to: ledgerTo }}
          fields={[]}
        />
      )}

      {/* ==================== SINGLE STAFF ATTENDANCE POPUP ==================== */}
      <Dialog
        open={singleAttModal.open}
        onClose={() => setSingleAttModal({ open: false, item: null })}
        maxWidth="xs"
        fullWidth
      >
        <Box component="form" onSubmit={saveSingleAttendance}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            Mark Attendance
          </DialogTitle>
          <DialogContent dividers>
            {singleAttModal.item && (
              <Stack spacing={2} sx={{ pt: 0.5 }}>
                <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.subtle' }}>
                  <Stack direction="row" spacing={1.25} alignItems="center">
                    <Avatar
                      sx={{
                        width: 38,
                        height: 38,
                        fontWeight: 700,
                        bgcolor: singleAttModal.item.is_head_office ? 'secondary.main' : 'primary.main',
                      }}
                    >
                      {(singleAttModal.item.name || 'S')[0].toUpperCase()}
                    </Avatar>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="subtitle2" fontWeight={700} noWrap>
                        {singleAttModal.item.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {singleAttModal.item.is_head_office ? 'Head Office' : singleAttModal.item.location_name}
                        {singleAttModal.item.role_title ? ` • ${singleAttModal.item.role_title}` : ''}
                      </Typography>
                    </Box>
                  </Stack>
                </Paper>

                <Stack direction="row" spacing={1} alignItems="center">
                  <TextField
                    label="Attendance Date *"
                    type="date"
                    value={singleAttForm.date}
                    onChange={(e) => handleSingleDateChange(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    required
                    sx={{ flex: 1 }}
                  />
                  <Button
                    size="small"
                    variant={singleAttForm.date === todayInput() ? 'contained' : 'outlined'}
                    onClick={() => handleSingleDateChange(todayInput())}
                    sx={{ height: 40, borderRadius: '10px', whiteSpace: 'nowrap' }}
                  >
                    Today
                  </Button>
                </Stack>

                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>
                    SELECT STATUS
                  </Typography>
                  <Grid container spacing={1}>
                    {ATTENDANCE_OPTIONS.map((opt) => {
                      const selected = singleAttForm.status === opt.value;
                      return (
                        <Grid item xs={6} key={opt.value}>
                          <Button
                            fullWidth
                            variant={selected ? 'contained' : 'outlined'}
                            color={opt.color}
                            onClick={() => setSingleAttForm((prev) => ({ ...prev, status: opt.value }))}
                            sx={{ py: 1.2, fontWeight: 700, borderRadius: '10px' }}
                          >
                            {opt.label}
                          </Button>
                        </Grid>
                      );
                    })}
                  </Grid>
                </Box>

                <TextField
                  label="Notes (optional)"
                  placeholder="e.g., Came late, left early, approved leave"
                  multiline
                  rows={2}
                  value={singleAttForm.notes}
                  onChange={(e) => setSingleAttForm((prev) => ({ ...prev, notes: e.target.value }))}
                />
              </Stack>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setSingleAttModal({ open: false, item: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" startIcon={<SaveRoundedIcon />} disabled={attSaving || !singleAttForm.status}>
              {attSaving ? 'Saving...' : 'Save'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* ==================== BULK ATTENDANCE POPUP ==================== */}
      <Dialog open={bulkAttOpen} onClose={() => setBulkAttOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              Bulk Attendance
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Choose the date, mark staff status, and save.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <TextField
              label="Attendance Date"
              type="date"
              size="small"
              value={bulkAttDate}
              onChange={(e) => loadBulkDraftForDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth={false}
              sx={{ width: 162 }}
            />
            <Button
              size="small"
              variant={bulkAttDate === todayInput() ? 'contained' : 'outlined'}
              onClick={() => loadBulkDraftForDate(todayInput())}
              sx={{ height: 38, borderRadius: '10px' }}
            >
              Today
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="success"
              startIcon={<DoneAllRoundedIcon fontSize="small" />}
              onClick={markAllPresent}
              sx={{ height: 38, borderRadius: '10px', whiteSpace: 'nowrap' }}
            >
              Mark All Present
            </Button>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            <Chip size="small" label={`Total: ${attDraftStats.total}`} />
            <Chip size="small" color="success" label={`Present: ${attDraftStats.present}`} />
            <Chip size="small" color="warning" label={`Half Day: ${attDraftStats.half}`} />
            <Chip size="small" color="info" label={`Paid Leave: ${attDraftStats.paidLeave}`} />
            <Chip size="small" color="error" label={`Absent: ${attDraftStats.absent}`} />
          </Stack>

          <Stack spacing={1.25}>
            {attItems.map((item) => {
              const draft = attDraft[item.staff_id] || { status: '', notes: '' };
              const statusColor = ATTENDANCE_COLOR_MAP[draft.status] || null;
              return (
                <Paper
                  key={item.staff_id}
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    borderLeft: statusColor ? 4 : 1,
                    borderLeftColor: statusColor ? `${statusColor}.main` : 'divider',
                  }}
                >
                  <Stack
                    direction={{ xs: 'column', lg: 'row' }}
                    spacing={1.5}
                    alignItems={{ xs: 'stretch', lg: 'center' }}
                    justifyContent="space-between"
                  >
                    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: { lg: 230 } }}>
                      <Avatar
                        sx={{
                          bgcolor: item.is_head_office ? 'secondary.main' : 'primary.main',
                          width: 36,
                          height: 36,
                          fontSize: '0.85rem',
                          fontWeight: 700,
                        }}
                      >
                        {(item.name || 'S')[0].toUpperCase()}
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                          <Typography variant="body2" fontWeight={700} noWrap>
                            {item.name}
                          </Typography>
                          <Chip
                            size="small"
                            variant="outlined"
                            color={item.is_head_office ? 'secondary' : 'default'}
                            label={item.is_head_office ? 'Head Office' : item.location_name}
                            sx={{ height: 18, fontSize: '0.66rem' }}
                          />
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                          {item.role_title || 'Staff'}
                        </Typography>
                      </Box>
                    </Stack>

                    <ToggleButtonGroup
                      exclusive
                      value={draft.status || null}
                      onChange={(_, val) => {
                        if (val) setStaffAttStatus(item.staff_id, val);
                      }}
                      size="small"
                      sx={{ flexWrap: 'wrap' }}
                    >
                      {ATTENDANCE_OPTIONS.map((opt) => (
                        <ToggleButton
                          key={opt.value}
                          value={opt.value}
                          sx={{
                            px: { xs: 1.25, sm: 1.75 },
                            py: 0.75,
                            fontWeight: 700,
                            '&.Mui-selected': {
                              bgcolor: `${opt.color}.main`,
                              color: '#FFFFFF',
                              '&:hover': { bgcolor: `${opt.color}.dark` },
                            },
                          }}
                        >
                          {opt.label}
                        </ToggleButton>
                      ))}
                    </ToggleButtonGroup>

                    <TextField
                      size="small"
                      placeholder="Note (optional)"
                      value={draft.notes}
                      onChange={(e) => setStaffAttNotes(item.staff_id, e.target.value)}
                      sx={{ flex: { lg: '0 0 220px' } }}
                    />
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setBulkAttOpen(false)} color="inherit" variant="outlined" disabled={attSaving}>
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<SaveRoundedIcon />}
            onClick={saveAttendance}
            disabled={attSaving || !attDirty}
          >
            {attSaving ? 'Saving...' : 'Save All Attendance'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteStaffConfirm.open}
        title="Remove Staff Member"
        message={`Remove "${deleteStaffConfirm.staff?.name}"? Attendance and payout history will remain safely archived for accounting.`}
        confirmLabel="Remove"
        loading={deleteStaffConfirm.loading}
        onClose={() => setDeleteStaffConfirm({ open: false, staff: null, loading: false })}
        onConfirm={handleDeleteStaff}
      />

      <ConfirmDialog
        open={deletePayConfirm.open}
        title="Delete Staff Payout"
        message={`Delete payout of ${formatCurrency(deletePayConfirm.payment?.amount)}? Accounting Day Book will update automatically.`}
        confirmLabel="Delete"
        loading={deletePayConfirm.loading}
        onClose={() => setDeletePayConfirm({ open: false, payment: null, loading: false })}
        onConfirm={handleDeletePayment}
      />
    </Box>
  );
}
