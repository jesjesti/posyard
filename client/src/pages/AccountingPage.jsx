import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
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
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import AccountBalanceRoundedIcon from '@mui/icons-material/AccountBalanceRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ACCOUNTING_CATEGORIES,
  formatCurrency,
  formatDate,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  todayInput,
} from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import ConfirmDialog from '../components/ConfirmDialog';

function iso(d) {
  return d.toISOString().slice(0, 10);
}

function preset(name) {
  const now = new Date();
  if (name === 'today') {
    const t = iso(now);
    return { from: t, to: t };
  }
  if (name === 'week') {
    const s = new Date(now);
    s.setDate(now.getDate() - 6);
    return { from: iso(s), to: iso(now) };
  }
  if (name === 'month') {
    return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
  }
  return { from: '', to: '' };
}

const VOUCHER_COLORS = {
  RECEIPT: 'success',
  PAYMENT: 'error',
  SALES: 'primary',
  PURCHASE: 'warning',
  CONTRA: 'info',
  JOURNAL: 'secondary',
};

const SOURCE_LABELS = {
  SALE: 'Sales',
  FREIGHT: 'Vehicle Transport',
  PURCHASE: 'Purchase PO',
  CUSTOMER_PAYMENT: 'Customer Settlement',
  VENDOR_PAYMENT: 'Vendor Payout',
  VEHICLE_PAYMENT: 'Vehicle Payout',
  STAFF_PAYMENT: 'Staff Payout',
  MANUAL: 'Manual Entry',
};

const PIE_COLORS = ['#1E3A5F', '#D97706', '#15803D', '#0284C7', '#DC2626', '#7C3AED', '#0D9488'];

const emptyEntry = {
  entry_date: todayInput(),
  voucher_type: 'PAYMENT',
  category: 'Food & Tea',
  other_category_details: '',
  title: '',
  amount: '',
  payment_mode: 'CASH',
  to_payment_mode: 'BANK_TRANSFER',
  party_name: '',
  reference_no: '',
  notes: '',
};

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <Paper elevation={3} sx={{ p: 1.5, border: 1, borderColor: 'divider' }}>
      {label && (
        <Typography variant="caption" fontWeight={700} sx={{ display: 'block', mb: 0.5 }}>
          {label}
        </Typography>
      )}
      {payload.map((entry) => (
        <Stack key={entry.name} direction="row" justifyContent="space-between" spacing={2}>
          <Typography variant="caption" color="text.secondary">{entry.name}</Typography>
          <Typography variant="caption" fontWeight={700}>{formatCurrency(entry.value)}</Typography>
        </Stack>
      ))}
    </Paper>
  );
}

export default function AccountingPage() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { tenantParams, selectedTenantId, showTenantColumn, isSuperAdmin, yards } = useAuth();
  const { showSuccess, showError } = useToast();

  const [tab, setTab] = useState(0); // 0=Overview, 1=DayBook, 2=Journal, 3=PettyCash, 4=Manual
  const [fromDate, setFromDate] = useState(preset('month').from);
  const [toDate, setToDate] = useState(preset('month').to);
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState(null);
  const [daybook, setDaybook] = useState({ summary: {}, entries: [] });
  const [journal, setJournal] = useState({ trialBalance: {}, entries: [] });
  const [pettyCash, setPettyCash] = useState({ summary: {}, entries: [] });
  const [cashChecks, setCashChecks] = useState([]);
  const [manual, setManual] = useState({ summary: {}, entries: [] });

  // Filters
  const [dbSearch, setDbSearch] = useState('');
  const [dbVoucher, setDbVoucher] = useState('');
  const [dbMode, setDbMode] = useState('');
  const [dbSource, setDbSource] = useState('');

  const [jvSearch, setJvSearch] = useState('');
  const [jvVoucher, setJvVoucher] = useState('');

  const [manSearch, setManSearch] = useState('');
  const [manType, setManType] = useState('');

  // Dialogs
  const [voucherModal, setVoucherModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState(emptyEntry);
  const [saving, setSaving] = useState(false);

  const [openingModal, setOpeningModal] = useState(false);
  const [openingForm, setOpeningForm] = useState({ opening_cash_balance: '0', opening_bank_balance: '0', tenant_id: '' });

  const [journalView, setJournalView] = useState({ open: false, voucher: null });
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, entry: null, loading: false });

  const baseParams = {
    ...tenantParams,
    from: fromDate || undefined,
    to: toDate || undefined,
  };

  const loadCurrentTab = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 0) {
        const { data } = await api.get('/accounting/overview', { params: baseParams });
        setOverview(data);
      } else if (tab === 1) {
        const { data } = await api.get('/accounting/daybook', {
          params: {
            ...baseParams,
            search: dbSearch || undefined,
            voucherType: dbVoucher || undefined,
            paymentMode: dbMode || undefined,
            source: dbSource || undefined,
          },
        });
        setDaybook(data);
      } else if (tab === 2) {
        const [{ data }, checksRes] = await Promise.all([
          api.get('/accounting/petty-cash', { params: baseParams }),
          api.get('/accounting/daily-cash-check/history', { params: tenantParams }),
        ]);
        setPettyCash(data);
        setCashChecks(checksRes.data.checks || []);
      } else if (tab === 3) {
        const { data } = await api.get('/accounting', {
          params: {
            ...baseParams,
            search: manSearch || undefined,
            voucherType: manType || undefined,
          },
        });
        setManual(data);
      } else {
        const { data } = await api.get('/accounting/journal', {
          params: {
            ...baseParams,
            search: jvSearch || undefined,
            voucherType: jvVoucher || undefined,
          },
        });
        setJournal(data);
      }
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab, selectedTenantId, fromDate, toDate, dbSearch, dbVoucher, dbMode, dbSource, jvSearch, jvVoucher, manSearch, manType]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadCurrentTab, 180);
    return () => clearTimeout(timer);
  }, [loadCurrentTab]);

  const openPdf = (path, extra = {}) => {
    const params = new URLSearchParams();
    if (isSuperAdmin && selectedTenantId !== 'all') params.set('tenantId', selectedTenantId);
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    Object.entries(extra).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    window.open(`${path}?${params.toString()}`, '_blank', 'noopener,noreferrer');
  };

  const openNewVoucher = (defaults = {}) => {
    setForm({
      ...emptyEntry,
      tenant_id: isSuperAdmin && selectedTenantId !== 'all' ? selectedTenantId : '',
      ...defaults,
    });
    setVoucherModal({ open: true, editing: null });
  };

  const openEditVoucher = (entry) => {
    setForm({
      entry_date: String(entry.entry_date).slice(0, 10),
      voucher_type: entry.voucher_type || (entry.entry_type === 'CREDIT' ? 'RECEIPT' : 'PAYMENT'),
      category: entry.category,
      other_category_details: entry.other_category_details || '',
      title: entry.title,
      amount: String(entry.amount),
      payment_mode: entry.payment_mode,
      to_payment_mode: entry.to_payment_mode || (entry.payment_mode === 'CASH' ? 'BANK_TRANSFER' : 'CASH'),
      party_name: entry.party_name || '',
      reference_no: entry.reference_no || '',
      notes: entry.notes || '',
    });
    setVoucherModal({ open: true, editing: entry });
  };

  const handleSaveVoucher = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (voucherModal.editing) {
        await api.put(`/accounting/${voucherModal.editing.id}`, form);
        showSuccess('Voucher updated.');
      } else {
        await api.post('/accounting', form);
        showSuccess('Voucher recorded in accounting books.');
      }
      setVoucherModal({ open: false, editing: null });
      loadCurrentTab();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openOpeningBalance = async () => {
    try {
      const { data } = await api.get('/accounting/opening-balance', { params: tenantParams });
      setOpeningForm({
        opening_cash_balance: String(data.cash ?? 0),
        opening_bank_balance: String(data.bank ?? 0),
        tenant_id: isSuperAdmin && selectedTenantId !== 'all' ? selectedTenantId : '',
      });
      setOpeningModal(true);
    } catch (err) {
      showError(getErrorMessage(err));
    }
  };

  const handleSaveOpening = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/accounting/opening-balance', openingForm);
      showSuccess('Opening balances updated.');
      setOpeningModal(false);
      loadCurrentTab();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/accounting/${deleteConfirm.entry.id}`);
      showSuccess('Voucher deleted.');
      setDeleteConfirm({ open: false, entry: null, loading: false });
      loadCurrentTab();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const colors = {
    in: isDark ? '#4ADE80' : '#15803D',
    out: isDark ? '#F87171' : '#DC2626',
    grid: isDark ? '#24324A' : '#E2E8F0',
    axis: isDark ? '#94A3B8' : '#64748B',
  };

  const today = todayInput();
  const activePreset =
    fromDate === today && toDate === today
      ? 'today'
      : fromDate === preset('month').from && toDate === preset('month').to
      ? 'month'
      : fromDate === preset('week').from && toDate === preset('week').to
      ? 'week'
      : !fromDate && !toDate
      ? 'all'
      : '';

  return (
    <Box>
      {/* Main Navigation Tabs + Primary Actions on one sleek row */}
      <Card
        sx={{
          mb: 2,
          px: 1.25,
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          alignItems: { xs: 'stretch', lg: 'center' },
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ minHeight: 48 }}
        >
          <Tab label="Summary" sx={{ fontWeight: 700, minHeight: 48 }} />
          <Tab label="All Money In / Out" sx={{ fontWeight: 700, minHeight: 48 }} />
          <Tab label="Cash Drawer" sx={{ fontWeight: 700, minHeight: 48 }} />
          <Tab label="Expenses & Income" sx={{ fontWeight: 700, minHeight: 48 }} />
          <Tab label="Audit Journal (Dr / Cr)" sx={{ fontWeight: 700, minHeight: 48 }} />
        </Tabs>

        <Stack direction="row" spacing={1} alignItems="center" sx={{ py: { xs: 1, lg: 0 }, pr: { lg: 0.5 }, flexShrink: 0 }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AccountBalanceRoundedIcon fontSize="small" />}
            onClick={openOpeningBalance}
            sx={{ height: 36, whiteSpace: 'nowrap', borderRadius: '10px', flex: { xs: 1, lg: '0 0 auto' } }}
          >
            Starting Cash
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<AddRoundedIcon />}
            onClick={() => openNewVoucher()}
            sx={{ height: 36, whiteSpace: 'nowrap', borderRadius: '10px', flex: { xs: 1, lg: '0 0 auto' } }}
          >
            Add Entry
          </Button>
        </Stack>
      </Card>

      {/* Shared Period Selector */}
      <Paper variant="outlined" sx={{ px: 1.5, py: 1, mb: 2, bgcolor: 'background.paper' }}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 0.5 }}>
            PERIOD:
          </Typography>
          {[
            { id: 'today', label: 'Today' },
            { id: 'week', label: '7 Days' },
            { id: 'month', label: 'This Month' },
            { id: 'all', label: 'All Time' },
          ].map((p) => (
            <Chip
              key={p.id}
              label={p.label}
              size="small"
              clickable
              color={activePreset === p.id ? 'primary' : 'default'}
              variant={activePreset === p.id ? 'filled' : 'outlined'}
              onClick={() => {
                const r = preset(p.id);
                setFromDate(r.from);
                setToDate(r.to);
              }}
            />
          ))}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: { sm: 'auto' }, width: { xs: '100%', sm: 'auto' } }}>
            <TextField
              fullWidth={false}
              label="From"
              type="date"
              size="small"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ width: { xs: '50%', sm: 145 } }}
            />
            <TextField
              fullWidth={false}
              label="To"
              type="date"
              size="small"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ width: { xs: '50%', sm: 145 } }}
            />
          </Box>
        </Stack>
      </Paper>

      {/* TAB 0: ACCOUNTING OVERVIEW DASHBOARD */}
      {tab === 0 && (
        loading || !overview ? (
          <Grid container spacing={2.5}>
            {[1, 2, 3, 4].map((i) => (
              <Grid item xs={12} sm={6} lg={3} key={i}><Skeleton variant="rounded" height={116} /></Grid>
            ))}
          </Grid>
        ) : (
          <Stack spacing={2.5}>
            {/* Hero KPIs */}
            <Grid container spacing={2.5}>
              <Grid item xs={12} sm={6} lg={3}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.25 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Box>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>CASH IN HAND (DRAWER)</Typography>
                        <Typography variant="h5" sx={{ mt: 0.5 }}>{formatCurrency(overview.cashAndBank.closing_cash)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Opening: {formatCurrency(overview.cashAndBank.opening_cash)}
                        </Typography>
                      </Box>
                      <Box sx={{ width: 44, height: 44, borderRadius: 2.5, bgcolor: 'background.badge', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <AccountBalanceWalletRoundedIcon color="primary" />
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} sm={6} lg={3}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.25 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Box>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>MONEY RECEIVED (IN)</Typography>
                        <Typography variant="h5" color="success.main" sx={{ mt: 0.5 }}>{formatCurrency(overview.cashAndBank.total_pay_in)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Cash: {formatCurrency(overview.cashAndBank.cash_pay_in)} • Bank: {formatCurrency(overview.cashAndBank.bank_pay_in)}
                        </Typography>
                      </Box>
                      <Box sx={{ width: 44, height: 44, borderRadius: 2.5, bgcolor: 'success.light', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <ArrowDownwardRoundedIcon color="success" />
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} sm={6} lg={3}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.25 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Box>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>MONEY PAID OUT</Typography>
                        <Typography variant="h5" color="error.main" sx={{ mt: 0.5 }}>{formatCurrency(overview.cashAndBank.total_pay_out)}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Cash: {formatCurrency(overview.cashAndBank.cash_pay_out)} • Bank: {formatCurrency(overview.cashAndBank.bank_pay_out)}
                        </Typography>
                      </Box>
                      <Box sx={{ width: 44, height: 44, borderRadius: 2.5, bgcolor: 'error.light', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <ArrowUpwardRoundedIcon color="error" />
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} sm={6} lg={3}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.25 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Box>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          {overview.pnl.net_profit >= 0 ? 'NET PROFIT' : 'NET LOSS'}
                        </Typography>
                        <Typography variant="h5" color={overview.pnl.net_profit >= 0 ? 'success.main' : 'error.main'} sx={{ mt: 0.5 }}>
                          {formatCurrency(overview.pnl.net_profit)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Gross Profit: {formatCurrency(overview.pnl.gross_profit)}
                        </Typography>
                      </Box>
                      <Box sx={{ width: 44, height: 44, borderRadius: 2.5, bgcolor: 'warning.light', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <TrendingUpRoundedIcon color="warning" />
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Balance Sheet Snapshot Strip */}
            <Grid container spacing={2}>
              {[
                { label: 'Bank / UPI Balance', value: overview.balanceSheet.bank_balance, color: 'primary.main' },
                { label: 'Customer Dues', value: overview.balanceSheet.receivables, color: 'warning.main' },
                { label: 'Stock Value (at Cost)', value: overview.balanceSheet.inventory_value, color: 'info.main' },
                { label: 'Pending to Pay (Vendors + Vehicles)', value: overview.balanceSheet.total_payables, color: 'error.main' },
              ].map((b) => (
                <Grid item xs={6} lg={3} key={b.label}>
                  <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>{b.label.toUpperCase()}</Typography>
                    <Typography variant="h6" color={b.color} sx={{ mt: 0.5 }}>{formatCurrency(b.value)}</Typography>
                  </Paper>
                </Grid>
              ))}
            </Grid>

            {/* Charts + Profit & Loss Statement */}
            <Grid container spacing={2.5}>
              <Grid item xs={12} lg={7}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                      <Box>
                        <Typography variant="h6">Daily Cash Flow (Pay In vs Pay Out)</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Actual money collected and paid out across all modules
                        </Typography>
                      </Box>
                      <Button size="small" startIcon={<PrintRoundedIcon />} onClick={() => openPdf('/api/reports/daybook/pdf')}>
                        Day Book PDF
                      </Button>
                    </Stack>
                    {overview.dailyCashFlow.length === 0 ? (
                      <Alert severity="info">No cash flow transactions in this period.</Alert>
                    ) : (
                      <Box sx={{ width: '100%', height: 270 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={overview.dailyCashFlow.map((d) => ({ ...d, label: formatDate(d.date).slice(0, 6) }))}>
                            <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                            <XAxis dataKey="label" tick={{ fill: colors.axis, fontSize: 11 }} axisLine={{ stroke: colors.grid }} />
                            <YAxis tick={{ fill: colors.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                            <RechartsTooltip content={<ChartTooltip />} />
                            <Legend wrapperStyle={{ fontSize: 12 }} />
                            <Bar dataKey="pay_in" name="Pay In" fill={colors.in} radius={[5, 5, 0, 0]} />
                            <Bar dataKey="pay_out" name="Pay Out" fill={colors.out} radius={[5, 5, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </Box>
                    )}
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} lg={5}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                      <Typography variant="h6">Profit & Loss Statement</Typography>
                      <Button size="small" startIcon={<PrintRoundedIcon />} onClick={() => openPdf('/api/reports/pnl/pdf')}>
                        P&L PDF
                      </Button>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                      Credit sales count as Revenue (Asset: Sundry Debtors), not a loss.
                    </Typography>
                    <Stack spacing={1}>
                      {[
                        { label: 'Sales Total (Cash + Credit)', val: overview.pnl.sales_revenue, bold: true },
                        { label: '  └ Unpaid Credit Sales', val: overview.pnl.credit_sales, muted: true },
                        { label: 'Less: Material Cost', val: -overview.pnl.cogs },
                        { label: 'Gross Profit', val: overview.pnl.gross_profit, bold: true, divider: true, color: 'primary.main' },
                        { label: 'Less: Transport / Delivery Expense', val: -overview.pnl.freight_expenses },
                        { label: 'Less: Daily Yard Expenses', val: -overview.pnl.operating_expenses },
                        { label: 'Add: Vendor Discounts / Write-offs', val: overview.pnl.vendor_discounts, color: 'info.main' },
                        { label: 'Add: Other Income', val: overview.pnl.other_income, color: 'success.main' },
                      ].map((row) => (
                        <Box key={row.label}>
                          {row.divider && <Divider sx={{ my: 0.75 }} />}
                          <Stack direction="row" justifyContent="space-between">
                            <Typography variant="body2" fontWeight={row.bold ? 700 : 400} color={row.muted ? 'text.secondary' : 'text.primary'}>
                              {row.label}
                            </Typography>
                            <Typography variant="body2" fontWeight={row.bold ? 700 : 500} color={row.color || (row.muted ? 'text.secondary' : 'text.primary')}>
                              {formatCurrency(row.val)}
                            </Typography>
                          </Stack>
                        </Box>
                      ))}
                      <Divider sx={{ my: 1 }} />
                      <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.highlightPanel', color: '#FFFFFF' }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="body2" fontWeight={700} sx={{ color: '#CBD5E1' }}>
                            {overview.pnl.net_profit >= 0 ? 'NET PROFIT' : 'NET LOSS'}
                          </Typography>
                          <Typography variant="h6" sx={{ color: overview.pnl.net_profit >= 0 ? '#86EFAC' : '#FCA5A5' }}>
                            {formatCurrency(overview.pnl.net_profit)}
                          </Typography>
                        </Stack>
                      </Paper>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} md={6}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="h6" sx={{ mb: 1.5 }}>Expenses by Category</Typography>
                    {overview.expenseBreakdown.length === 0 ? (
                      <Alert severity="info">No expenses recorded in this period.</Alert>
                    ) : (
                      <Box sx={{ width: '100%', height: 240 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={overview.expenseBreakdown} dataKey="value" nameKey="name" cx="50%" cy="46%" innerRadius={50} outerRadius={80} paddingAngle={2}>
                              {overview.expenseBreakdown.map((e, i) => (
                                <Cell key={e.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <RechartsTooltip content={<ChartTooltip />} />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </Box>
                    )}
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} md={6}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="h6" sx={{ mb: 1.5 }}>Vouchers Posted ({overview.totalVouchers})</Typography>
                    <Grid container spacing={1.5}>
                      {overview.voucherCounts.map((vc) => (
                        <Grid item xs={6} sm={4} key={vc.type}>
                          <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center', bgcolor: 'background.subtle' }}>
                            <Chip size="small" color={VOUCHER_COLORS[vc.type] || 'default'} label={vc.type} sx={{ mb: 0.75 }} />
                            <Typography variant="h6">{vc.count}</Typography>
                          </Paper>
                        </Grid>
                      ))}
                    </Grid>
                    <Divider sx={{ my: 2 }} />
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button size="small" variant="outlined" startIcon={<MenuBookRoundedIcon />} onClick={() => setTab(1)}>
                        All Money In / Out
                      </Button>
                      <Button size="small" variant="outlined" onClick={() => setTab(2)}>
                        Cash Drawer
                      </Button>
                      <Button size="small" variant="outlined" onClick={() => setTab(4)}>
                        Audit Journal (Dr/Cr)
                      </Button>
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          </Stack>
        )
      )}

      {/* TAB 1: INTEGRATED DAY BOOK (ALL PAY-IN / PAY-OUT) */}
      {tab === 1 && (
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>OPENING CASH</Typography>
                <Typography variant="h6">{formatCurrency(daybook.summary.opening_cash)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>TOTAL PAY IN</Typography>
                <Typography variant="h6" color="success.main">{formatCurrency(daybook.summary.total_pay_in)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>TOTAL PAY OUT</Typography>
                <Typography variant="h6" color="error.main">{formatCurrency(daybook.summary.total_pay_out)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>CLOSING CASH</Typography>
                <Typography variant="h6" color="primary.main">{formatCurrency(daybook.summary.closing_cash)}</Typography>
              </Paper>
            </Grid>
          </Grid>

          <Card>
            <TableToolbar
              search={dbSearch}
              onSearchChange={setDbSearch}
              searchPlaceholder="Search voucher #, party, narration..."
              hasActiveFilters={Boolean(dbVoucher || dbMode || dbSource)}
              onClearFilters={() => { setDbSearch(''); setDbVoucher(''); setDbMode(''); setDbSource(''); }}
              onPrint={() => openPdf('/api/reports/daybook/pdf', { voucherType: dbVoucher, paymentMode: dbMode, source: dbSource, search: dbSearch })}
              printLabel="Download Day Book"
              countLabel={`${daybook.entries.length} voucher(s)`}
              filters={
                <>
                  <TextField select fullWidth={false} size="small" label="Voucher" value={dbVoucher} onChange={(e) => setDbVoucher(e.target.value)} sx={{ width: { xs: '100% !important', sm: '135px !important' } }}>
                    <MenuItem value="">All</MenuItem>
                    {['RECEIPT', 'PAYMENT', 'SALES', 'PURCHASE', 'CONTRA', 'JOURNAL'].map((t) => (
                      <MenuItem key={t} value={t}>{t}</MenuItem>
                    ))}
                  </TextField>
                  <TextField select fullWidth={false} size="small" label="Source" value={dbSource} onChange={(e) => setDbSource(e.target.value)} sx={{ width: { xs: '100% !important', sm: '160px !important' } }}>
                    <MenuItem value="">All Sources</MenuItem>
                    {Object.entries(SOURCE_LABELS).map(([k, v]) => (
                      <MenuItem key={k} value={k}>{v}</MenuItem>
                    ))}
                  </TextField>
                  <TextField select fullWidth={false} size="small" label="Mode" value={dbMode} onChange={(e) => setDbMode(e.target.value)} sx={{ width: { xs: '100% !important', sm: '135px !important' } }}>
                    <MenuItem value="">All Modes</MenuItem>
                    {PAYMENT_MODES.map((m) => (
                      <MenuItem key={m} value={m}>{PAYMENT_MODE_LABELS[m]}</MenuItem>
                    ))}
                    <MenuItem value="CREDIT">Credit</MenuItem>
                  </TextField>
                </>
              }
            />
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Voucher #</TableCell>
                    <TableCell align="center">Type</TableCell>
                    <TableCell>Particulars / Party</TableCell>
                    <TableCell>Source</TableCell>
                    <TableCell>Mode</TableCell>
                    <TableCell align="right">Pay In (₹)</TableCell>
                    <TableCell align="right">Pay Out (₹)</TableCell>
                    <TableCell align="right">Cash Bal (₹)</TableCell>
                    <TableCell align="right">Dr/Cr</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!loading && daybook.entries.length === 0 ? (
                    <TableRow><TableCell colSpan={10} align="center" sx={{ py: 5 }}><Typography color="text.secondary">No daybook vouchers in this period.</Typography></TableCell></TableRow>
                  ) : (
                    daybook.entries.map((v) => (
                      <TableRow key={v.uid} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(v.date)}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{v.voucher_no}</TableCell>
                        <TableCell align="center"><Chip size="small" color={VOUCHER_COLORS[v.voucher_type] || 'default'} label={v.voucher_type} /></TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{v.party_name}</Typography>
                          <Typography variant="caption" color="text.secondary">{v.category} • {v.narration}</Typography>
                        </TableCell>
                        <TableCell><Chip size="small" variant="outlined" label={SOURCE_LABELS[v.source_type] || v.source_type} /></TableCell>
                        <TableCell>{PAYMENT_MODE_LABELS[v.payment_mode] || v.payment_mode}</TableCell>
                        <TableCell align="right" sx={{ color: 'success.main', fontWeight: 700 }}>{v.pay_in > 0 ? formatCurrency(v.pay_in) : '—'}</TableCell>
                        <TableCell align="right" sx={{ color: 'error.main', fontWeight: 700 }}>{v.pay_out > 0 ? formatCurrency(v.pay_out) : '—'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatCurrency(v.running_cash)}</TableCell>
                        <TableCell align="right">
                          <Tooltip title="View Double-Entry Journal (Dr/Cr)">
                            <IconButton size="small" color="primary" onClick={() => setJournalView({ open: true, voucher: v })}>
                              <VisibilityRoundedIcon fontSize="small" />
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
        </Stack>
      )}

      {/* TAB 4: DOUBLE-ENTRY AUDIT JOURNAL REGISTER */}
      {tab === 4 && (
        <Card>
          <TableToolbar
            search={jvSearch}
            onSearchChange={setJvSearch}
            searchPlaceholder="Search ledger account, voucher #, party..."
            hasActiveFilters={Boolean(jvVoucher)}
            onClearFilters={() => { setJvSearch(''); setJvVoucher(''); }}
            onPrint={() => openPdf('/api/reports/journal/pdf', { voucherType: jvVoucher })}
            printLabel="Download Journal"
            countLabel={
              <Stack direction="row" spacing={0.5} alignItems="center" component="span">
                <CheckCircleRoundedIcon sx={{ fontSize: 15, color: journal.trialBalance.is_balanced ? 'success.main' : 'error.main' }} />
                <span>{journal.trialBalance.is_balanced ? 'Balanced' : 'Unbalanced'}</span>
              </Stack>
            }
            filters={
              <TextField select fullWidth={false} size="small" label="Voucher" value={jvVoucher} onChange={(e) => setJvVoucher(e.target.value)} sx={{ width: { xs: '100% !important', sm: '145px !important' } }}>
                <MenuItem value="">All</MenuItem>
                {['RECEIPT', 'PAYMENT', 'SALES', 'PURCHASE', 'CONTRA', 'JOURNAL'].map((t) => (
                  <MenuItem key={t} value={t}>{t}</MenuItem>
                ))}
              </TextField>
            }
          />
          <Box sx={{ px: 2.5, py: 1.5, bgcolor: 'background.subtle', borderBottom: 1, borderColor: 'divider' }}>
            <Stack direction="row" spacing={3} flexWrap="wrap">
              <Typography variant="body2"><strong>Total Debit (Dr):</strong> {formatCurrency(journal.trialBalance.total_debit)}</Typography>
              <Typography variant="body2"><strong>Total Credit (Cr):</strong> {formatCurrency(journal.trialBalance.total_credit)}</Typography>
            </Stack>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Voucher #</TableCell>
                  <TableCell align="center">Type</TableCell>
                  <TableCell>Ledger Account (Dr / Cr)</TableCell>
                  <TableCell>Group</TableCell>
                  <TableCell align="right">Debit (Dr)</TableCell>
                  <TableCell align="right">Credit (Cr)</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {!loading && journal.entries.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5 }}><Typography color="text.secondary">No journal entries found.</Typography></TableCell></TableRow>
                ) : (
                  journal.entries.flatMap((v) =>
                    v.journal_lines.map((line, i) => (
                      <TableRow key={`${v.uid}-${i}`} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{i === 0 ? formatDate(v.date) : ''}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{i === 0 ? v.voucher_no : ''}</TableCell>
                        <TableCell align="center">{i === 0 ? <Chip size="small" color={VOUCHER_COLORS[v.voucher_type] || 'default'} label={v.voucher_type} /> : null}</TableCell>
                        <TableCell sx={{ pl: line.side === 'Cr' ? 4 : 2 }}>
                          <Typography variant="body2" fontWeight={line.side === 'Dr' ? 600 : 500}>
                            <Chip size="small" label={line.side} variant="outlined" color={line.side === 'Dr' ? 'primary' : 'success'} sx={{ mr: 1, height: 20, fontSize: '0.7rem' }} />
                            {line.account}
                          </Typography>
                        </TableCell>
                        <TableCell><Typography variant="caption" color="text.secondary">{line.group}</Typography></TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>{line.side === 'Dr' ? formatCurrency(line.amount) : '—'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>{line.side === 'Cr' ? formatCurrency(line.amount) : '—'}</TableCell>
                      </TableRow>
                    ))
                  )
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* TAB 2: CASH DRAWER (PETTY CASH BOOK + MORNING CHECKS) */}
      {tab === 2 && (
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>OPENING CASH</Typography>
                <Typography variant="h6">{formatCurrency(pettyCash.summary.opening_cash)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>CASH IN</Typography>
                <Typography variant="h6" color="success.main">{formatCurrency(pettyCash.summary.cash_in)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>CASH OUT</Typography>
                <Typography variant="h6" color="error.main">{formatCurrency(pettyCash.summary.cash_out)}</Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper variant="outlined" sx={{ p: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>CLOSING DRAWER CASH</Typography>
                <Typography variant="h6" color="primary.main">{formatCurrency(pettyCash.summary.closing_cash)}</Typography>
              </Paper>
            </Grid>
          </Grid>

          <Card>
            <Box sx={{ px: 2.5, py: 2, borderBottom: 1, borderColor: 'divider', display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="subtitle1" fontWeight={700}>Cash-in-Hand Drawer Movements</Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button size="small" variant="outlined" color="error" startIcon={<AddRoundedIcon />} onClick={() => openNewVoucher({ voucher_type: 'PAYMENT', payment_mode: 'CASH' })}>
                  Cash Expense
                </Button>
                <Button size="small" variant="outlined" color="success" startIcon={<AddRoundedIcon />} onClick={() => openNewVoucher({ voucher_type: 'RECEIPT', payment_mode: 'CASH', category: 'Other Income' })}>
                  Cash In
                </Button>
                <Button size="small" variant="outlined" color="info" startIcon={<SwapHorizRoundedIcon />} onClick={() => openNewVoucher({ voucher_type: 'CONTRA', payment_mode: 'CASH', to_payment_mode: 'BANK_TRANSFER' })}>
                  Cash ↔ Bank
                </Button>
                <Button size="small" variant="outlined" startIcon={<PrintRoundedIcon />} onClick={() => openPdf('/api/reports/daybook/pdf', { paymentMode: 'CASH' })}>
                  Print PDF
                </Button>
              </Stack>
            </Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Voucher #</TableCell>
                    <TableCell>Particulars</TableCell>
                    <TableCell>Source</TableCell>
                    <TableCell align="right">Cash In</TableCell>
                    <TableCell align="right">Cash Out</TableCell>
                    <TableCell align="right">Drawer Balance</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!loading && pettyCash.entries.length === 0 ? (
                    <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5 }}><Typography color="text.secondary">No cash movements in this period.</Typography></TableCell></TableRow>
                  ) : (
                    pettyCash.entries.map((v) => (
                      <TableRow key={v.uid} hover>
                        <TableCell>{formatDate(v.date)}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{v.voucher_no}</TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{v.party_name}</Typography>
                          <Typography variant="caption" color="text.secondary">{v.narration}</Typography>
                        </TableCell>
                        <TableCell>{SOURCE_LABELS[v.source_type] || v.source_type}</TableCell>
                        <TableCell align="right" sx={{ color: 'success.main', fontWeight: 700 }}>{v.cash_delta > 0 ? formatCurrency(v.cash_delta) : '—'}</TableCell>
                        <TableCell align="right" sx={{ color: 'error.main', fontWeight: 700 }}>{v.cash_delta < 0 ? formatCurrency(Math.abs(v.cash_delta)) : '—'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(v.running_cash)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>

          {/* Daily Cash Drawer Audit History (Opening & Closing) */}
          <Card>
            <Box sx={{ px: 2.5, py: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Typography variant="subtitle1" fontWeight={700}>Daily Cash Drawer Log (Opening & Closing)</Typography>
              <Typography variant="caption" color="text.secondary">
                Morning opening counts and end-of-day closing counts recorded by each yard
              </Typography>
            </Box>
            {cashChecks.length === 0 ? (
              <Box sx={{ p: 2.5 }}>
                <Alert severity="info">No cash drawer checks recorded yet.</Alert>
              </Box>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      {showTenantColumn && <TableCell>Yard</TableCell>}
                      <TableCell align="right">Opening Count</TableCell>
                      <TableCell align="right">Open Diff</TableCell>
                      <TableCell align="right">Closing Expected</TableCell>
                      <TableCell align="right">Closing Count</TableCell>
                      <TableCell align="right">Close Diff</TableCell>
                      <TableCell align="center">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {cashChecks.map((ck) => {
                      const oDiff = Number(ck.difference || 0);
                      const cDiff = Number(ck.closing_difference || 0);
                      return (
                        <TableRow key={ck.id} hover>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(ck.check_date)}</TableCell>
                          {showTenantColumn && <TableCell>{ck.yard_name}</TableCell>}
                          <TableCell align="right" sx={{ fontWeight: 600 }}>{formatCurrency(ck.counted_cash)}</TableCell>
                          <TableCell align="right">
                            <Chip
                              size="small"
                              color={Math.abs(oDiff) < 0.01 ? 'success' : oDiff < 0 ? 'error' : 'info'}
                              label={Math.abs(oDiff) < 0.01 ? 'Matched' : `${oDiff > 0 ? '+' : ''}${formatCurrency(oDiff)}`}
                            />
                          </TableCell>
                          <TableCell align="right">{ck.is_closed ? formatCurrency(ck.closing_expected_cash) : '—'}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>{ck.is_closed ? formatCurrency(ck.closing_counted_cash) : '—'}</TableCell>
                          <TableCell align="right">
                            {ck.is_closed ? (
                              <Chip
                                size="small"
                                color={Math.abs(cDiff) < 0.01 ? 'success' : cDiff < 0 ? 'error' : 'info'}
                                label={Math.abs(cDiff) < 0.01 ? 'Matched' : `${cDiff > 0 ? '+' : ''}${formatCurrency(cDiff)}`}
                              />
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell align="center">
                            <Chip size="small" label={ck.is_closed ? 'Closed' : 'Open'} color={ck.is_closed ? 'success' : 'warning'} variant="outlined" />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </Stack>
      )}

      {/* TAB 3: DAILY EXPENSES & INCOME (CRUD) */}
      {tab === 3 && (
        <Card>
          <TableToolbar
            search={manSearch}
            onSearchChange={setManSearch}
            searchPlaceholder="Search description, category, or person..."
            hasActiveFilters={Boolean(manType)}
            onClearFilters={() => { setManSearch(''); setManType(''); }}
            onPrint={() => openPdf('/api/reports/accounting/pdf', { search: manSearch })}
            countLabel={`${manual.entries.length} voucher(s)`}
            filters={
              <TextField select fullWidth={false} size="small" label="Voucher" value={manType} onChange={(e) => setManType(e.target.value)} sx={{ width: { xs: '100% !important', sm: '145px !important' } }}>
                <MenuItem value="">All</MenuItem>
                {['PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL'].map((t) => (
                  <MenuItem key={t} value={t}>{t}</MenuItem>
                ))}
              </TextField>
            }
          />
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  {showTenantColumn && <TableCell>Yard / Office</TableCell>}
                  <TableCell align="center">Voucher</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell>Mode</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {!loading && manual.entries.length === 0 ? (
                  <TableRow><TableCell colSpan={showTenantColumn ? 8 : 7} align="center" sx={{ py: 5 }}><Typography color="text.secondary">No manual vouchers recorded.</Typography></TableCell></TableRow>
                ) : (
                  manual.entries.map((entry) => (
                    <TableRow key={entry.id} hover>
                      <TableCell>{formatDate(entry.entry_date)}</TableCell>
                      {showTenantColumn && <TableCell>{entry.tenant_name}</TableCell>}
                      <TableCell align="center"><Chip size="small" color={VOUCHER_COLORS[entry.voucher_type] || 'default'} label={entry.voucher_type || (entry.entry_type === 'CREDIT' ? 'RECEIPT' : 'PAYMENT')} /></TableCell>
                      <TableCell>
                        <Typography variant="body2">{entry.category}</Typography>
                        {entry.category === 'Other' && entry.other_category_details && (
                          <Typography variant="caption" color="text.secondary">{entry.other_category_details}</Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>{entry.title}</Typography>
                        {entry.party_name && <Typography variant="caption" color="text.secondary">{entry.party_name}</Typography>}
                      </TableCell>
                      <TableCell>
                        {entry.voucher_type === 'CONTRA'
                          ? `${PAYMENT_MODE_LABELS[entry.payment_mode]} → ${PAYMENT_MODE_LABELS[entry.to_payment_mode]}`
                          : PAYMENT_MODE_LABELS[entry.payment_mode]}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, color: entry.voucher_type === 'RECEIPT' ? 'success.main' : entry.voucher_type === 'PAYMENT' ? 'error.main' : 'text.primary' }}>
                        {formatCurrency(entry.amount)}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Edit"><IconButton size="small" onClick={() => openEditVoucher(entry)}><EditRoundedIcon fontSize="small" /></IconButton></Tooltip>
                        <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, entry, loading: false })}><DeleteRoundedIcon fontSize="small" /></IconButton></Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* New / Edit Voucher Popup */}
      <Dialog open={voucherModal.open} onClose={() => setVoucherModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSaveVoucher}>
          <DialogTitle sx={{ fontWeight: 700 }}>{voucherModal.editing ? 'Edit Voucher' : 'New Accounting Voucher'}</DialogTitle>
          <DialogContent dividers>
            <Grid container spacing={2} sx={{ pt: 0.5 }}>
              {isSuperAdmin && !voucherModal.editing && (
                <Grid item xs={12}>
                  <TextField select label="Recorded For" value={form.tenant_id || ''} onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}>
                    <MenuItem value="">Head Office</MenuItem>
                    {yards.map((y) => (<MenuItem key={y.id} value={String(y.id)}>{y.business_name}</MenuItem>))}
                  </TextField>
                </Grid>
              )}
              <Grid item xs={12} sm={6}>
                <TextField select label="Voucher Type *" value={form.voucher_type} onChange={(e) => setForm({ ...form, voucher_type: e.target.value })}>
                  <MenuItem value="PAYMENT">Payment (Pay Out / Expense)</MenuItem>
                  <MenuItem value="RECEIPT">Receipt (Pay In / Income)</MenuItem>
                  <MenuItem value="CONTRA">Contra (Cash ↔ Bank Transfer)</MenuItem>
                  <MenuItem value="JOURNAL">Journal (Adjustment Entry)</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Date *" type="date" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} InputLabelProps={{ shrink: true }} required />
              </Grid>

              {form.voucher_type !== 'CONTRA' && (
                <Grid item xs={12} sm={6}>
                  <TextField select label="Category / Account *" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, other_category_details: e.target.value === 'Other' ? form.other_category_details : '' })}>
                    {ACCOUNTING_CATEGORIES.map((c) => (<MenuItem key={c} value={c}>{c}</MenuItem>))}
                  </TextField>
                </Grid>
              )}
              <Grid item xs={12} sm={form.voucher_type === 'CONTRA' ? 12 : 6}>
                <TextField label="Amount (₹) *" type="number" inputProps={{ step: '0.01', min: '0.01' }} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
              </Grid>
              {form.voucher_type !== 'CONTRA' && form.category === 'Other' && (
                <Grid item xs={12}>
                  <TextField label="Specify Other Category Details *" value={form.other_category_details} onChange={(e) => setForm({ ...form, other_category_details: e.target.value })} required />
                </Grid>
              )}
              <Grid item xs={12} sm={form.voucher_type === 'CONTRA' ? 6 : 6}>
                <TextField select label={form.voucher_type === 'CONTRA' ? 'From Account (Cr)' : 'Payment Mode'} value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}>
                  {PAYMENT_MODES.map((m) => (<MenuItem key={m} value={m}>{PAYMENT_MODE_LABELS[m]}</MenuItem>))}
                </TextField>
              </Grid>
              {form.voucher_type === 'CONTRA' && (
                <Grid item xs={12} sm={6}>
                  <TextField select label="To Account (Dr)" value={form.to_payment_mode} onChange={(e) => setForm({ ...form, to_payment_mode: e.target.value })}>
                    {PAYMENT_MODES.map((m) => (<MenuItem key={m} value={m}>{PAYMENT_MODE_LABELS[m]}</MenuItem>))}
                  </TextField>
                </Grid>
              )}
              <Grid item xs={12} sm={form.voucher_type === 'CONTRA' ? 12 : 6}>
                <TextField label={form.voucher_type === 'JOURNAL' ? 'Credit Account / Party' : 'Party / Paid To'} value={form.party_name} onChange={(e) => setForm({ ...form, party_name: e.target.value })} />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Narration / Description *" placeholder="e.g., Cash deposit to bank, Staff lunch, Diesel..." value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Bill / Voucher Ref #" value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setVoucherModal({ open: false, editing: null })} color="inherit" variant="outlined">Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving...' : 'Save Voucher'}</Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Opening Balances Popup */}
      <Dialog open={openingModal} onClose={() => setOpeningModal(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveOpening}>
          <DialogTitle sx={{ fontWeight: 700 }}>Set Opening Balances</DialogTitle>
          <DialogContent dividers>
            <Alert severity="info" sx={{ mb: 2 }}>
              Starting Cash-in-Hand and Bank balance used to calculate your running Closing Cash & Petty Cash Book.
            </Alert>
            <Stack spacing={2}>
              {isSuperAdmin && (
                <TextField select label="Account Scope" value={openingForm.tenant_id} onChange={(e) => setOpeningForm({ ...openingForm, tenant_id: e.target.value })}>
                  <MenuItem value="">Head Office</MenuItem>
                  {yards.map((y) => (<MenuItem key={y.id} value={String(y.id)}>{y.business_name}</MenuItem>))}
                </TextField>
              )}
              <TextField label="Opening Cash in Hand (₹)" type="number" inputProps={{ step: '0.01' }} value={openingForm.opening_cash_balance} onChange={(e) => setOpeningForm({ ...openingForm, opening_cash_balance: e.target.value })} />
              <TextField label="Opening Bank / UPI Balance (₹)" type="number" inputProps={{ step: '0.01' }} value={openingForm.opening_bank_balance} onChange={(e) => setOpeningForm({ ...openingForm, opening_bank_balance: e.target.value })} />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setOpeningModal(false)} color="inherit" variant="outlined">Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving...' : 'Save Balances'}</Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Double-Entry Journal Detail Popup */}
      <Dialog open={journalView.open} onClose={() => setJournalView({ open: false, voucher: null })} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          Journal Posting — {journalView.voucher?.voucher_no}
        </DialogTitle>
        <DialogContent dividers>
          {journalView.voucher && (
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                {formatDate(journalView.voucher.date)} • {journalView.voucher.narration}
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Side</TableCell>
                    <TableCell>Ledger Account</TableCell>
                    <TableCell align="right">Amount</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {journalView.voucher.journal_lines.map((l, i) => (
                    <TableRow key={i}>
                      <TableCell><Chip size="small" label={l.side} color={l.side === 'Dr' ? 'primary' : 'success'} /></TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>{l.account}</Typography>
                        <Typography variant="caption" color="text.secondary">{l.group}</Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(l.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setJournalView({ open: false, voucher: null })} variant="contained">Close</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Voucher"
        message={`Soft delete "${deleteConfirm.entry?.title}" (${formatCurrency(deleteConfirm.entry?.amount)})?`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, entry: null, loading: false })}
        onConfirm={handleDelete}
      />
    </Box>
  );
}
