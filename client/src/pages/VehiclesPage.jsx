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
import { formatCurrency, formatDate, PAYMENT_MODE_LABELS, PAYMENT_MODES, todayInput, VEHICLE_TYPES } from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import DateRangeFields from '../components/DateRangeFields';
import PrintReportDialog from '../components/PrintReportDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyVehicle = {
  vehicle_number: '',
  vehicle_type: 'Tipper',
  driver_name: '',
  driver_phone: '',
  owner_name: '',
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

export default function VehiclesPage() {
  const { tenantParams, selectedTenantId, isSuperAdmin, yards } = useAuth();
  const { showSuccess, showError } = useToast();

  const [vehicles, setVehicles] = useState([]);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(todayInput());
  const [toDate, setToDate] = useState(todayInput());
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState(emptyVehicle);
  const [saving, setSaving] = useState(false);

  const [payModal, setPayModal] = useState({ open: false, vehicle: null, editingPayment: null });
  const [payForm, setPayForm] = useState(emptyPayment);

  const [ledgerModal, setLedgerModal] = useState({ open: false, data: null, loading: false, tab: 0 });
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, vehicle: null, loading: false });
  const [deletePayConfirm, setDeletePayConfirm] = useState({ open: false, payment: null, loading: false });
  const [printOpen, setPrintOpen] = useState(false);
  const [ledgerPrintOpen, setLedgerPrintOpen] = useState(false);
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  const loadVehicles = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/vehicles', {
        params: {
          ...tenantParams,
          search: search || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
        },
      });
      setVehicles(data.vehicles || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search, fromDate, toDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadVehicles, 200);
    return () => clearTimeout(timer);
  }, [loadVehicles]);

  const openAdd = () => {
    setForm(emptyVehicle);
    setModal({ open: true, editing: null });
  };

  const openEdit = (v) => {
    setForm({
      vehicle_number: v.vehicle_number || '',
      vehicle_type: v.vehicle_type || 'Tipper',
      driver_name: v.driver_name || '',
      driver_phone: v.driver_phone || '',
      owner_name: v.owner_name || '',
      notes: v.notes || '',
    });
    setModal({ open: true, editing: v });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (modal.editing) {
        await api.put(`/vehicles/${modal.editing.id}`, form);
        showSuccess('Transport vehicle updated.');
      } else {
        await api.post('/vehicles', form);
        showSuccess('Transport vehicle added.');
      }
      setModal({ open: false, editing: null });
      loadVehicles();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openPay = (vehicle, editingPayment = null) => {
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
        amount: Number(vehicle.balance_due) > 0 ? String(Number(vehicle.balance_due).toFixed(2)) : '',
        payment_mode: 'CASH',
        tenant_id: selectedTenantId !== 'all' ? selectedTenantId : 'head_office',
        reference_no: '',
        notes: '',
      });
    }
    setPayModal({ open: true, vehicle, editingPayment });
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...payForm,
        tenant_id: isSuperAdmin ? payForm.tenant_id : undefined,
      };
      if (payModal.editingPayment) {
        await api.put(`/vehicles/payments/${payModal.editingPayment.id}`, payload);
        showSuccess('Transport payout updated.');
      } else {
        await api.post(`/vehicles/${payModal.vehicle.id}/payments`, payload);
        showSuccess('Transport payout recorded.');
      }
      const veh = payModal.vehicle;
      setPayModal({ open: false, vehicle: null, editingPayment: null });
      loadVehicles();
      if (ledgerModal.open && ledgerModal.data?.vehicle?.id === veh.id) {
        openLedger(veh);
      }
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openLedger = async (vehicle, f = ledgerFrom, t = ledgerTo) => {
    setLedgerModal((prev) => ({ open: true, data: prev.data, loading: true, tab: prev.open && prev.data?.vehicle?.id === vehicle.id ? prev.tab : 0 }));
    try {
      const { data } = await api.get(`/vehicles/${vehicle.id}/ledger`, {
        params: { ...tenantParams, from: f || undefined, to: t || undefined },
      });
      setLedgerModal((prev) => ({ open: true, data, loading: false, tab: prev.tab }));
    } catch (err) {
      showError(getErrorMessage(err));
      setLedgerModal({ open: false, data: null, loading: false, tab: 0 });
    }
  };

  const handleDeleteVehicle = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/vehicles/${deleteConfirm.vehicle.id}`);
      showSuccess('Transport vehicle deleted.');
      setDeleteConfirm({ open: false, vehicle: null, loading: false });
      loadVehicles();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const handleDeletePayment = async () => {
    setDeletePayConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/vehicles/payments/${deletePayConfirm.payment.id}`);
      showSuccess('Transport payout deleted.');
      const veh = ledgerModal.data?.vehicle;
      setDeletePayConfirm({ open: false, payment: null, loading: false });
      loadVehicles();
      if (veh) openLedger(veh);
    } catch (err) {
      showError(getErrorMessage(err));
      setDeletePayConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const totalDue = vehicles.reduce((sum, v) => sum + Math.max(0, Number(v.balance_due)), 0);

  return (
    <Box>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              LINKED VEHICLES
            </Typography>
            <Typography variant="h6">{vehicles.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL TRANSPORT DUE {selectedTenantId === 'all' && isSuperAdmin ? '(CONSOLIDATED)' : '(THIS YARD)'}
            </Typography>
            <Typography variant="h6" color="error.main">
              {formatCurrency(totalDue)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL TRIPS
            </Typography>
            <Typography variant="h6">{vehicles.reduce((sum, v) => sum + Number(v.trip_count || 0), 0)}</Typography>
          </Paper>
        </Grid>
      </Grid>

      <Card>
        <TableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search vehicle #, driver name, phone, or owner..."
          hasActiveFilters={Boolean(fromDate !== todayInput() || toDate !== todayInput())}
          onClearFilters={() => {
            setSearch('');
            setFromDate(todayInput());
            setToDate(todayInput());
          }}
          onPrint={() => setPrintOpen(true)}
          countLabel={`${vehicles.length} vehicle(s)`}
          actions={
            <Button
              size="small"
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={openAdd}
              sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
            >
              Add Vehicle
            </Button>
          }
          filters={
            <DateRangeFields
              from={fromDate}
              to={toDate}
              onChange={(f, t) => {
                setFromDate(f);
                setToDate(t);
              }}
            />
          }
        />
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Vehicle #</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Driver / Phone</TableCell>
                <TableCell align="center">Trips</TableCell>
                <TableCell align="right">Transport Earned</TableCell>
                <TableCell align="right">Paid So Far</TableCell>
                <TableCell align="right">Balance Due</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && vehicles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No transport vehicles added yet. Click "Add Vehicle" to link a driver or lorry.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                vehicles.map((v) => {
                  const due = Number(v.balance_due || 0);
                  return (
                    <TableRow key={v.id} hover>
                      <TableCell>
                        <Typography fontWeight={700} variant="body2">
                          {v.vehicle_number}
                        </Typography>
                        {v.owner_name && (
                          <Typography variant="caption" color="text.secondary">
                            Owner: {v.owner_name}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{v.vehicle_type}</TableCell>
                      <TableCell>
                        <Typography variant="body2">{v.driver_name || '—'}</Typography>
                        {v.driver_phone && (
                          <Typography variant="caption" color="text.secondary">
                            {v.driver_phone}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="center">{v.trip_count}</TableCell>
                      <TableCell align="right">{formatCurrency(v.total_freight)}</TableCell>
                      <TableCell align="right" sx={{ color: 'success.main', fontWeight: 600 }}>
                        {formatCurrency(v.total_paid)}
                      </TableCell>
                      <TableCell align="right">
                        <Chip
                          size="small"
                          color={due > 0 ? 'error' : due < 0 ? 'info' : 'success'}
                          label={formatCurrency(due)}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button
                          size="small"
                          variant="contained"
                          color="success"
                          startIcon={<PaymentsRoundedIcon />}
                          onClick={() => openPay(v)}
                          sx={{ mr: 0.75 }}
                        >
                          Pay
                        </Button>
                        <Tooltip title="Trips & Payout History">
                          <IconButton size="small" color="primary" onClick={() => { setLedgerFrom(''); setLedgerTo(''); openLedger(v, '', ''); }}>
                            <HistoryRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Edit Vehicle">
                          <IconButton size="small" onClick={() => openEdit(v)}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete Vehicle">
                          <IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, vehicle: v, loading: false })}>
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

      {/* Add / Edit Vehicle Popup */}
      <Dialog open={modal.open} onClose={() => setModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{modal.editing ? 'Edit Transport Vehicle' : 'Add Transport Vehicle'}</DialogTitle>
          <DialogContent dividers>
            <Grid container spacing={2} sx={{ pt: 0.5 }}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Vehicle Number *"
                  placeholder="e.g., KL-07-AB-1234"
                  value={form.vehicle_number}
                  onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Vehicle Type"
                  value={form.vehicle_type}
                  onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
                >
                  {VEHICLE_TYPES.map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Driver Name"
                  value={form.driver_name}
                  onChange={(e) => setForm({ ...form, driver_name: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Driver Phone"
                  value={form.driver_phone}
                  onChange={(e) => setForm({ ...form, driver_phone: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Vehicle Owner Name (if different)"
                  value={form.owner_name}
                  onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Notes"
                  multiline
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setModal({ open: false, editing: null })} variant="outlined" color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : 'Save Vehicle'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Record / Edit Transport Payout Popup */}
      <Dialog open={payModal.open} onClose={() => setPayModal({ open: false, vehicle: null, editingPayment: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSavePayment}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {payModal.editingPayment ? 'Edit Vehicle Payout' : 'Record Vehicle Payout'}
          </DialogTitle>
          <DialogContent dividers>
            {payModal.vehicle && !payModal.editingPayment && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Paying <strong>{payModal.vehicle.vehicle_number}</strong>
                {payModal.vehicle.driver_name ? ` (${payModal.vehicle.driver_name})` : ''}
                <br />
                Current Balance Due: <strong>{formatCurrency(payModal.vehicle.balance_due)}</strong>
              </Alert>
            )}
            <Stack spacing={2}>
              {isSuperAdmin && (
                <TextField
                  select
                  label="Paid From"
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
                label="Amount Paid (₹) *"
                type="number"
                inputProps={{ step: '0.01', min: '0.01' }}
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                helperText="Enter full balance or partial settlement amount"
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
                label="Reference / UPI #"
                value={payForm.reference_no}
                onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })}
              />
              <TextField
                label="Notes"
                multiline
                rows={2}
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setPayModal({ open: false, vehicle: null, editingPayment: null })} variant="outlined" color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" color="success" disabled={saving}>
              {saving ? 'Saving...' : payModal.editingPayment ? 'Update Payout' : 'Save Payout'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Trips & Payout History Ledger */}
      <Dialog open={ledgerModal.open} onClose={() => setLedgerModal({ open: false, data: null, loading: false, tab: 0 })} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6">{ledgerModal.data?.vehicle?.vehicle_number || 'Vehicle Ledger'}</Typography>
            <Typography variant="body2" color="text.secondary">
              {ledgerModal.data?.scope_label}
              {ledgerModal.data?.vehicle?.driver_name ? ` • Driver: ${ledgerModal.data.vehicle.driver_name}` : ''}
            </Typography>
          </Box>
          {ledgerModal.data?.vehicle && (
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
                onClick={() => openPay({ ...ledgerModal.data.vehicle, balance_due: ledgerModal.data.summary.balance_due })}
              >
                Add Payout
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
                      openLedger(ledgerModal.data.vehicle, f, t);
                    }}
                  />
                </Stack>
              </Paper>

              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Total Transport</Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatCurrency(ledgerModal.data.summary.total_freight)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Paid on Trip</Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatCurrency(ledgerModal.data.summary.total_upfront_paid)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Later Payouts</Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="success.main">
                      {formatCurrency(ledgerModal.data.summary.total_settlement_paid)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Balance Due</Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="error.main">
                      {formatCurrency(ledgerModal.data.summary.balance_due)}
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>

              <Tabs value={ledgerModal.tab} onChange={(_, tab) => setLedgerModal((p) => ({ ...p, tab }))} sx={{ mb: 2 }}>
                <Tab label={`Payout History (${ledgerModal.data.payments.length})`} />
                <Tab label={`Delivery Trips (${ledgerModal.data.trips.length})`} />
              </Tabs>

              {ledgerModal.tab === 0 ? (
                ledgerModal.data.payments.length === 0 ? (
                  <Alert severity="info">No payouts recorded yet.</Alert>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Date</TableCell>
                        <TableCell>Paid By</TableCell>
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
                              label={p.paid_by_label}
                              color={p.paid_by_label === 'Head Office' ? 'secondary' : 'default'}
                            />
                          </TableCell>
                          <TableCell>{PAYMENT_MODE_LABELS[p.payment_mode] || p.payment_mode}</TableCell>
                          <TableCell>{p.notes || p.reference_no || '—'}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, color: 'success.main' }}>
                            {formatCurrency(p.amount)}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Tooltip title="Edit Payout">
                              <IconButton size="small" onClick={() => openPay(ledgerModal.data.vehicle, p)}>
                                <EditRoundedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Delete Payout">
                              <IconButton size="small" color="error" onClick={() => setDeletePayConfirm({ open: true, payment: p, loading: false })}>
                                <DeleteRoundedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )
              ) : ledgerModal.data.trips.length === 0 ? (
                <Alert severity="info">No sales trips assigned to this vehicle yet.</Alert>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Invoice #</TableCell>
                      <TableCell>Yard</TableCell>
                      <TableCell>Customer</TableCell>
                      <TableCell>Date</TableCell>
                      <TableCell align="right">Transport Cost</TableCell>
                      <TableCell align="right">Paid on Trip</TableCell>
                      <TableCell align="center">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {ledgerModal.data.trips.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell sx={{ fontWeight: 600 }}>{t.invoice_number}</TableCell>
                        <TableCell>{t.tenant_name}</TableCell>
                        <TableCell>{t.customer_name}</TableCell>
                        <TableCell>{formatDate(t.sale_date)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          {formatCurrency(t.transport_cost)}
                        </TableCell>
                        <TableCell align="right" sx={{ color: 'success.main' }}>
                          {formatCurrency(t.transport_paid_amount)}
                        </TableCell>
                        <TableCell align="center">
                          <StatusChip status={t.status === 'CANCELLED' ? 'CANCELLED' : t.transport_payment_status === 'NONE' ? 'PAID' : t.transport_payment_status} />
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
        title="Delete Transport Vehicle"
        message={`Soft delete vehicle "${deleteConfirm.vehicle?.vehicle_number}"? Past trip history will be kept safely.`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, vehicle: null, loading: false })}
        onConfirm={handleDeleteVehicle}
      />

      <ConfirmDialog
        open={deletePayConfirm.open}
        title="Delete Payout Entry"
        message={`Remove this vehicle payout of ${formatCurrency(deletePayConfirm.payment?.amount)}?`}
        confirmLabel="Delete"
        loading={deletePayConfirm.loading}
        onClose={() => setDeletePayConfirm({ open: false, payment: null, loading: false })}
        onConfirm={handleDeletePayment}
      />

      <PrintReportDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print Transport Vehicles Report"
        endpoint="/api/reports/vehicles/pdf"
        initialFilters={{ search, vehicleId: '', balance: '' }}
        fields={[
          {
            name: 'vehicleId',
            label: 'Transport Vehicle',
            type: 'select',
            options: [
              { value: '', label: 'All Vehicles' },
              ...vehicles.map((v) => ({
                value: String(v.id),
                label: v.driver_name ? `${v.vehicle_number} (${v.driver_name})` : v.vehicle_number,
              })),
            ],
          },
          {
            name: 'balance',
            label: 'Balance Filter',
            type: 'select',
            options: [
              { value: '', label: 'All Vehicles' },
              { value: 'DUE', label: 'Pending Transport Due Only' },
              { value: 'SETTLED', label: 'Settled Only' },
            ],
          },
        ]}
      />
      {ledgerModal.data?.vehicle && (
        <PrintReportDialog
          open={ledgerPrintOpen}
          onClose={() => setLedgerPrintOpen(false)}
          title={`Print Ledger — ${ledgerModal.data.vehicle.vehicle_number}`}
          endpoint={`/api/reports/vehicles/${ledgerModal.data.vehicle.id}/ledger/pdf`}
          showDateRange
          initialFilters={{ section: 'ALL', paymentMode: '', from: ledgerFrom, to: ledgerTo }}
          fields={[
            {
              name: 'section',
              label: 'Include Entries',
              type: 'select',
              options: [
                { value: 'ALL', label: 'Both Trips & Payouts' },
                { value: 'PAYMENTS', label: 'Payouts Only' },
                { value: 'TRIPS', label: 'Delivery Trips Only' },
              ],
            },
            {
              name: 'paymentMode',
              label: 'Payout Mode',
              type: 'select',
              options: [
                { value: '', label: 'All Modes' },
                ...PAYMENT_MODES.map((m) => ({ value: m, label: PAYMENT_MODE_LABELS[m] })),
              ],
            },
          ]}
        />
      )}
    </Box>
  );
}
