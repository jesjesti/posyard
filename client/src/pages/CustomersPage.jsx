import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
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
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CUSTOMER_TYPE_LABELS,
  formatCurrency,
  formatDate,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  todayInput,
} from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import DateRangeFields from '../components/DateRangeFields';
import PrintReportDialog from '../components/PrintReportDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyCustomer = {
  name: '',
  customer_type: 'WALK_IN',
  company_name: '',
  phone: '',
  email: '',
  vehicle_number: '',
  address: '',
  notes: '',
};

const emptyPayment = {
  payment_date: todayInput(),
  amount: '',
  payment_mode: 'CASH',
  tenant_id: 'head_office',
  reference_no: '',
  notes: '',
};

export default function CustomersPage() {
  const { tenantParams, selectedTenantId, isSuperAdmin, yards } = useAuth();
  const { showSuccess, showError } = useToast();

  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState(todayInput());
  const [toDate, setToDate] = useState(todayInput());
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState(emptyCustomer);
  const [saving, setSaving] = useState(false);

  const [settleModal, setSettleModal] = useState({ open: false, customer: null, editingPayment: null });
  const [payForm, setPayForm] = useState(emptyPayment);

  const [ledgerModal, setLedgerModal] = useState({ open: false, data: null, loading: false, tab: 0 });
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, customer: null, loading: false });
  const [deletePayConfirm, setDeletePayConfirm] = useState({ open: false, payment: null, loading: false });
  const [printOpen, setPrintOpen] = useState(false);
  const [ledgerPrintOpen, setLedgerPrintOpen] = useState(false);
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/customers', {
        params: {
          ...tenantParams,
          search: search || undefined,
          type: typeFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
        },
      });
      setCustomers(data.customers || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search, typeFilter, fromDate, toDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadCustomers, 200);
    return () => clearTimeout(timer);
  }, [loadCustomers]);

  const openAdd = () => {
    setForm(emptyCustomer);
    setModal({ open: true, editing: null });
  };

  const openEdit = (c) => {
    setForm({
      name: c.name || '',
      customer_type: c.customer_type || 'WALK_IN',
      company_name: c.company_name || '',
      phone: c.phone || '',
      email: c.email || '',
      vehicle_number: c.vehicle_number || '',
      address: c.address || '',
      notes: c.notes || '',
    });
    setModal({ open: true, editing: c });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (modal.editing) {
        await api.put(`/customers/${modal.editing.id}`, form);
        showSuccess('Customer updated successfully.');
      } else {
        await api.post('/customers', form);
        showSuccess('Customer added successfully.');
      }
      setModal({ open: false, editing: null });
      loadCustomers();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openSettle = (c, editingPayment = null) => {
    if (editingPayment) {
      setPayForm({
        payment_date: String(editingPayment.payment_date).slice(0, 10),
        amount: String(editingPayment.amount),
        payment_mode: editingPayment.payment_mode,
        tenant_id: editingPayment.tenant_id ? String(editingPayment.tenant_id) : 'head_office',
        reference_no: editingPayment.reference_no || '',
        notes: editingPayment.notes || '',
      });
    } else {
      setPayForm({
        payment_date: todayInput(),
        amount: Number(c.credit_balance) > 0 ? String(Number(c.credit_balance).toFixed(2)) : '',
        payment_mode: 'CASH',
        tenant_id: selectedTenantId !== 'all' ? selectedTenantId : 'head_office',
        reference_no: '',
        notes: '',
      });
    }
    setSettleModal({ open: true, customer: c, editingPayment });
  };

  const handleSaveSettlement = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...payForm,
        tenant_id: isSuperAdmin ? payForm.tenant_id : undefined,
      };
      if (settleModal.editingPayment) {
        await api.put(`/customers/payments/${settleModal.editingPayment.id}`, payload);
        showSuccess('Settlement updated.');
      } else {
        await api.post(`/customers/${settleModal.customer.id}/payments`, payload);
        showSuccess('Settlement payment saved.');
      }
      const cust = settleModal.customer;
      setSettleModal({ open: false, customer: null, editingPayment: null });
      loadCustomers();
      if (ledgerModal.open && ledgerModal.data?.customer?.id === cust.id) {
        openLedger(cust);
      }
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openLedger = async (c, f = ledgerFrom, t = ledgerTo) => {
    setLedgerModal((prev) => ({ open: true, data: prev.data, loading: true, tab: prev.open && prev.data?.customer?.id === c.id ? prev.tab : 0 }));
    try {
      const { data } = await api.get(`/customers/${c.id}/ledger`, {
        params: { ...tenantParams, from: f || undefined, to: t || undefined },
      });
      setLedgerModal((prev) => ({ open: true, data, loading: false, tab: prev.tab }));
    } catch (err) {
      showError(getErrorMessage(err));
      setLedgerModal({ open: false, data: null, loading: false, tab: 0 });
    }
  };

  const handleDeleteCustomer = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/customers/${deleteConfirm.customer.id}`);
      showSuccess('Customer deleted.');
      setDeleteConfirm({ open: false, customer: null, loading: false });
      loadCustomers();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const handleDeletePayment = async () => {
    setDeletePayConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/customers/payments/${deletePayConfirm.payment.id}`);
      showSuccess('Settlement entry deleted.');
      const cust = ledgerModal.data?.customer;
      setDeletePayConfirm({ open: false, payment: null, loading: false });
      loadCustomers();
      if (cust) openLedger(cust);
    } catch (err) {
      showError(getErrorMessage(err));
      setDeletePayConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const totalReceivable = customers.reduce((sum, c) => sum + Math.max(0, Number(c.credit_balance)), 0);

  return (
    <Box>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={6}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL CUSTOMERS
            </Typography>
            <Typography variant="h6">{customers.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              CREDIT PENDING TO COLLECT {isSuperAdmin && selectedTenantId === 'all' ? '(CONSOLIDATED)' : '(THIS YARD)'}
            </Typography>
            <Typography variant="h6" color="warning.main">
              {formatCurrency(totalReceivable)}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Card>
        <TableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search customer, company, phone, or vehicle..."
          hasActiveFilters={Boolean(typeFilter || fromDate !== todayInput() || toDate !== todayInput())}
          onClearFilters={() => {
            setSearch('');
            setTypeFilter('');
            setFromDate(todayInput());
            setToDate(todayInput());
          }}
          onPrint={() => setPrintOpen(true)}
          countLabel={`${customers.length} customer(s)`}
          actions={
            <Button
              size="small"
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={openAdd}
              sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
            >
              Add Customer
            </Button>
          }
          filters={
            <>
              <DateRangeFields
                from={fromDate}
                to={toDate}
                onChange={(f, t) => {
                  setFromDate(f);
                  setToDate(t);
                }}
              />
              <TextField
                select
                fullWidth={false}
                size="small"
                label="Customer Type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                sx={{ width: { xs: '100% !important', sm: '155px !important' } }}
              >
                <MenuItem value="">All Types</MenuItem>
                <MenuItem value="WALK_IN">Walk-in</MenuItem>
                <MenuItem value="REGISTERED">Registered</MenuItem>
                <MenuItem value="DRIVER">Driver</MenuItem>
              </TextField>
            </>
          }
        />
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Customer</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Phone / Vehicle</TableCell>
                <TableCell align="right">Total Billed</TableCell>
                <TableCell align="right">Total Paid</TableCell>
                <TableCell align="right">Credit Due</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && customers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No customers found. Click "Add Customer" to add a construction company, driver, or regular buyer.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                customers.map((c) => {
                  const credit = Number(c.credit_balance || 0);
                  return (
                    <TableRow key={c.id} hover>
                      <TableCell>
                        <Typography fontWeight={600} variant="body2">
                          {c.name}
                        </Typography>
                        {c.company_name && (
                          <Typography variant="caption" color="text.secondary">
                            {c.company_name}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusChip status={c.customer_type} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{c.phone || '—'}</Typography>
                        {c.vehicle_number && (
                          <Typography variant="caption" color="text.secondary">
                            Vehicle: {c.vehicle_number}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">{formatCurrency(c.total_billed)}</TableCell>
                      <TableCell align="right" sx={{ color: 'success.main', fontWeight: 600 }}>
                        {formatCurrency(c.total_paid)}
                      </TableCell>
                      <TableCell align="right">
                        <Chip
                          size="small"
                          color={credit > 0 ? 'error' : credit < 0 ? 'info' : 'success'}
                          label={formatCurrency(credit)}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button
                          size="small"
                          variant="contained"
                          color="success"
                          startIcon={<PaymentsRoundedIcon />}
                          onClick={() => openSettle(c)}
                          sx={{ mr: 0.75 }}
                        >
                          Settle
                        </Button>
                        <Tooltip title="Credit & Payment History">
                          <IconButton size="small" color="primary" onClick={() => { setLedgerFrom(''); setLedgerTo(''); openLedger(c, '', ''); }}>
                            <HistoryRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Edit Customer">
                          <IconButton size="small" onClick={() => openEdit(c)}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete Customer">
                          <IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, customer: c, loading: false })}>
                            <DeleteRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Add / Edit Customer Dialog */}
      <Dialog open={modal.open} onClose={() => setModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{modal.editing ? 'Edit Customer' : 'Add New Customer'}</DialogTitle>
          <DialogContent dividers>
            <Grid container spacing={2} sx={{ pt: 0.5 }}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Customer Name *"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Customer Type *"
                  value={form.customer_type}
                  onChange={(e) => setForm({ ...form, customer_type: e.target.value })}
                >
                  {Object.entries(CUSTOMER_TYPE_LABELS).map(([k, v]) => (
                    <MenuItem key={k} value={k}>
                      {v}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Company / Site Name"
                  value={form.company_name}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Vehicle Number (Optional)"
                  placeholder="e.g., KL-07-AB-1234"
                  value={form.vehicle_number}
                  onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Notes" multiline rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setModal({ open: false, editing: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : 'Save Customer'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Record / Edit Customer Settlement Popup */}
      <Dialog open={settleModal.open} onClose={() => setSettleModal({ open: false, customer: null, editingPayment: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveSettlement}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {settleModal.editingPayment ? 'Edit Customer Settlement' : 'Record Customer Settlement'}
          </DialogTitle>
          <DialogContent dividers>
            {settleModal.customer && !settleModal.editingPayment && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Receiving from <strong>{settleModal.customer.name}</strong>
                <br />
                Pending Credit Balance: <strong>{formatCurrency(settleModal.customer.credit_balance)}</strong>
              </Alert>
            )}
            <Stack spacing={2}>
              {isSuperAdmin && (
                <TextField
                  select
                  label="Received At"
                  value={payForm.tenant_id}
                  onChange={(e) => setPayForm({ ...payForm, tenant_id: e.target.value })}
                >
                  <MenuItem value="head_office">Head Office (Consolidated)</MenuItem>
                  {yards.map((y) => (
                    <MenuItem key={y.id} value={String(y.id)}>
                      {y.business_name}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              <TextField
                label="Payment Date *"
                type="date"
                value={payForm.payment_date}
                onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
                required
              />
              <TextField
                label="Amount Received (₹) *"
                type="number"
                inputProps={{ step: '0.01', min: '0.01' }}
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                required
              />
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
              <TextField
                label="Reference / UPI / Cheque #"
                value={payForm.reference_no}
                onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })}
              />
              <TextField
                label="Notes"
                multiline
                rows={2}
                placeholder="e.g., Full single-time settlement"
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setSettleModal({ open: false, customer: null, editingPayment: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" color="success" disabled={saving}>
              {saving ? 'Saving...' : settleModal.editingPayment ? 'Update Settlement' : 'Save Settlement'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Customer Ledger Popup */}
      <Dialog open={ledgerModal.open} onClose={() => setLedgerModal({ open: false, data: null, loading: false, tab: 0 })} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6">{ledgerModal.data?.customer?.name || 'Customer Ledger'}</Typography>
            <Typography variant="body2" color="text.secondary">
              {ledgerModal.data?.scope_label}
            </Typography>
          </Box>
          {ledgerModal.data?.customer && (
            <Stack direction="row" spacing={1}>
              <Button
                variant="outlined"
                startIcon={<PrintRoundedIcon />}
                onClick={() => setLedgerPrintOpen(true)}
              >
                Print PDF
              </Button>
              <Button
                variant="contained"
                color="success"
                startIcon={<PaymentsRoundedIcon />}
                onClick={() => openSettle({ ...ledgerModal.data.customer, credit_balance: ledgerModal.data.summary.credit_balance })}
              >
                Receive Payment
              </Button>
            </Stack>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {ledgerModal.loading || !ledgerModal.data ? (
            <Typography color="text.secondary">Loading history...</Typography>
          ) : (
            <>
              <Paper variant="outlined" sx={{ p: 1.5, mb: 2, bgcolor: 'background.toolbar' }}>
                <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="caption" fontWeight={700} color="text.secondary">
                    FILTER DATES:
                  </Typography>
                  <DateRangeFields
                    from={ledgerFrom}
                    to={ledgerTo}
                    onChange={(f, t) => {
                      setLedgerFrom(f);
                      setLedgerTo(t);
                      openLedger(ledgerModal.data.customer, f, t);
                    }}
                  />
                </Stack>
              </Paper>

              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Total Billed</Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatCurrency(ledgerModal.data.summary.total_billed)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Paid on Bills</Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatCurrency(ledgerModal.data.summary.total_upfront_paid)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Later Settlements</Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="success.main">
                      {formatCurrency(ledgerModal.data.summary.total_settlement_paid)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Credit Balance</Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="error.main">
                      {formatCurrency(ledgerModal.data.summary.credit_balance)}
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>

              <Tabs value={ledgerModal.tab} onChange={(_, tab) => setLedgerModal((p) => ({ ...p, tab }))} sx={{ mb: 2 }}>
                <Tab label={`Sales / Credit Bills (${ledgerModal.data.sales.length})`} />
                <Tab label={`Settlement Payments (${ledgerModal.data.payments.length})`} />
              </Tabs>

              {ledgerModal.tab === 0 ? (
                ledgerModal.data.sales.length === 0 ? (
                  <Alert severity="info">No sales recorded for this customer yet.</Alert>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Invoice #</TableCell>
                        <TableCell>Yard</TableCell>
                        <TableCell>Date</TableCell>
                        <TableCell align="right">Bill Total</TableCell>
                        <TableCell align="right">Paid on Bill</TableCell>
                        <TableCell align="right">Credit</TableCell>
                        <TableCell align="center">Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {ledgerModal.data.sales.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell sx={{ fontWeight: 600 }}>{s.invoice_number}</TableCell>
                          <TableCell>{s.tenant_name}</TableCell>
                          <TableCell>{formatDate(s.sale_date)}</TableCell>
                          <TableCell align="right">{formatCurrency(s.final_amount)}</TableCell>
                          <TableCell align="right" sx={{ color: 'success.main' }}>
                            {formatCurrency(s.paid_amount)}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, color: Number(s.balance_amount) > 0 ? 'error.main' : 'inherit' }}>
                            {formatCurrency(s.balance_amount)}
                          </TableCell>
                          <TableCell align="center">
                            <StatusChip status={s.status === 'CANCELLED' ? 'CANCELLED' : s.payment_status} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )
              ) : ledgerModal.data.payments.length === 0 ? (
                <Alert severity="info">No manual settlement payments recorded yet.</Alert>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell>Received At</TableCell>
                      <TableCell>Mode</TableCell>
                      <TableCell>Notes</TableCell>
                      <TableCell align="right">Amount</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {ledgerModal.data.payments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{formatDate(p.payment_date)}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={p.received_by_label}
                            color={p.received_by_label === 'Head Office' ? 'secondary' : 'default'}
                          />
                        </TableCell>
                        <TableCell>{PAYMENT_MODE_LABELS[p.payment_mode] || p.payment_mode}</TableCell>
                        <TableCell>{p.notes || p.reference_no || '—'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, color: 'success.main' }}>
                          {formatCurrency(p.amount)}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Tooltip title="Edit Settlement">
                            <IconButton size="small" onClick={() => openSettle(ledgerModal.data.customer, p)}>
                              <EditRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete Settlement">
                            <IconButton size="small" color="error" onClick={() => setDeletePayConfirm({ open: true, payment: p, loading: false })}>
                              <DeleteRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </DialogContent>
        <Divider />
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setLedgerModal({ open: false, data: null, loading: false, tab: 0 })} variant="contained">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Customer"
        message={`Soft delete "${deleteConfirm.customer?.name}"? Existing invoices will stay intact.`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, customer: null, loading: false })}
        onConfirm={handleDeleteCustomer}
      />

      <ConfirmDialog
        open={deletePayConfirm.open}
        title="Delete Settlement Entry"
        message={`Remove this settlement of ${formatCurrency(deletePayConfirm.payment?.amount)}?`}
        confirmLabel="Delete"
        loading={deletePayConfirm.loading}
        onClose={() => setDeletePayConfirm({ open: false, payment: null, loading: false })}
        onConfirm={handleDeletePayment}
      />

      <PrintReportDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print Customers Report"
        endpoint="/api/reports/customers/pdf"
        initialFilters={{ search, customerId: '', type: typeFilter, balance: '' }}
        fields={[
          {
            name: 'customerId',
            label: 'Customer',
            type: 'select',
            fullWidth: true,
            options: [
              { value: '', label: 'All Customers' },
              ...customers.map((c) => ({ value: String(c.id), label: `${c.name} (${CUSTOMER_TYPE_LABELS[c.customer_type]})` })),
            ],
          },
          {
            name: 'type',
            label: 'Customer Type',
            type: 'select',
            options: [
              { value: '', label: 'All Types' },
              { value: 'WALK_IN', label: 'Walk-in' },
              { value: 'REGISTERED', label: 'Registered Company' },
              { value: 'DRIVER', label: 'Vehicle Driver' },
            ],
          },
          {
            name: 'balance',
            label: 'Credit Balance',
            type: 'select',
            options: [
              { value: '', label: 'All Customers' },
              { value: 'DUE', label: 'With Credit Due Only' },
              { value: 'SETTLED', label: 'No Credit Due Only' },
            ],
          },
        ]}
      />
      {ledgerModal.data?.customer && (
        <PrintReportDialog
          open={ledgerPrintOpen}
          onClose={() => setLedgerPrintOpen(false)}
          title={`Print Ledger — ${ledgerModal.data.customer.name}`}
          endpoint={`/api/reports/customers/${ledgerModal.data.customer.id}/ledger/pdf`}
          showDateRange
          initialFilters={{ section: 'ALL', paymentStatus: '', from: ledgerFrom, to: ledgerTo }}
          fields={[
            {
              name: 'section',
              label: 'Include Entries',
              type: 'select',
              options: [
                { value: 'ALL', label: 'Both Sales Bills & Settlements' },
                { value: 'PAYMENTS', label: 'Settlements Only' },
                { value: 'SALES', label: 'Sales / Credit Bills Only' },
              ],
            },
            {
              name: 'paymentStatus',
              label: 'Bill Payment Status',
              type: 'select',
              options: [
                { value: '', label: 'All Bills' },
                { value: 'PAID', label: 'Paid Only' },
                { value: 'PARTIAL', label: 'Partial Only' },
                { value: 'CREDIT', label: 'Full Credit Only' },
              ],
            },
          ]}
        />
      )}
    </Box>
  );
}
