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
import { formatCurrency, formatDate, PAYMENT_MODE_LABELS, PAYMENT_MODES, todayInput } from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import DateRangeFields from '../components/DateRangeFields';
import PrintReportDialog from '../components/PrintReportDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyVendor = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  supplied_products: '',
  address: '',
  notes: '',
};

const emptyPayment = {
  payment_date: todayInput(),
  amount: '',
  write_off_amount: '0',
  payment_mode: 'CASH',
  tenant_id: 'head_office',
  reference_no: '',
  notes: '',
};

export default function VendorsPage() {
  const { tenantParams, selectedTenantId, isSuperAdmin, yards } = useAuth();
  const { showSuccess, showError } = useToast();

  const [vendors, setVendors] = useState([]);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(todayInput());
  const [toDate, setToDate] = useState(todayInput());
  const [loading, setLoading] = useState(true);

  const [vendorModal, setVendorModal] = useState({ open: false, editing: null });
  const [vendorForm, setVendorForm] = useState(emptyVendor);
  const [saving, setSaving] = useState(false);

  const [payModal, setPayModal] = useState({ open: false, vendor: null, editingPayment: null });
  const [payForm, setPayForm] = useState(emptyPayment);

  const [ledgerModal, setLedgerModal] = useState({ open: false, data: null, loading: false, tab: 0 });
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, vendor: null, loading: false });
  const [deletePayConfirm, setDeletePayConfirm] = useState({ open: false, payment: null, loading: false });
  const [printOpen, setPrintOpen] = useState(false);
  const [ledgerPrintOpen, setLedgerPrintOpen] = useState(false);
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  const loadVendors = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/vendors', {
        params: {
          ...tenantParams,
          search: search || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
        },
      });
      setVendors(data.vendors || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search, fromDate, toDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadVendors, 200);
    return () => clearTimeout(timer);
  }, [loadVendors]);

  const openAdd = () => {
    setVendorForm(emptyVendor);
    setVendorModal({ open: true, editing: null });
  };

  const openEdit = (vendor) => {
    setVendorForm({
      name: vendor.name || '',
      contact_person: vendor.contact_person || '',
      phone: vendor.phone || '',
      email: vendor.email || '',
      supplied_products: vendor.supplied_products || '',
      address: vendor.address || '',
      notes: vendor.notes || '',
    });
    setVendorModal({ open: true, editing: vendor });
  };

  const handleSaveVendor = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (vendorModal.editing) {
        await api.put(`/vendors/${vendorModal.editing.id}`, vendorForm);
        showSuccess('Vendor updated successfully.');
      } else {
        await api.post('/vendors', vendorForm);
        showSuccess('Vendor added successfully.');
      }
      setVendorModal({ open: false, editing: null });
      loadVendors();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openPayment = (vendor, editingPayment = null) => {
    if (editingPayment) {
      setPayForm({
        payment_date: String(editingPayment.payment_date).slice(0, 10),
        amount: String(editingPayment.amount ?? 0),
        write_off_amount: String(editingPayment.write_off_amount ?? 0),
        payment_mode: editingPayment.payment_mode,
        tenant_id: editingPayment.tenant_id ? String(editingPayment.tenant_id) : 'head_office',
        reference_no: editingPayment.reference_no || '',
        notes: editingPayment.notes || '',
      });
    } else {
      setPayForm({
        payment_date: todayInput(),
        amount: Number(vendor.balance_due) > 0 ? String(Number(vendor.balance_due).toFixed(2)) : '',
        write_off_amount: '0',
        payment_mode: 'CASH',
        tenant_id: selectedTenantId !== 'all' ? selectedTenantId : 'head_office',
        reference_no: '',
        notes: '',
      });
    }
    setPayModal({ open: true, vendor, editingPayment });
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
        await api.put(`/vendors/payments/${payModal.editingPayment.id}`, payload);
        showSuccess('Vendor payment updated.');
      } else {
        await api.post(`/vendors/${payModal.vendor.id}/payments`, payload);
        showSuccess('Vendor payment recorded.');
      }
      const vendor = payModal.vendor;
      setPayModal({ open: false, vendor: null, editingPayment: null });
      loadVendors();
      if (ledgerModal.open && ledgerModal.data?.vendor?.id === vendor.id) {
        openLedger(vendor);
      }
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openLedger = async (vendor, f = ledgerFrom, t = ledgerTo) => {
    setLedgerModal((prev) => ({ open: true, data: prev.data, loading: true, tab: prev.open && prev.data?.vendor?.id === vendor.id ? prev.tab : 0 }));
    try {
      const { data } = await api.get(`/vendors/${vendor.id}/ledger`, {
        params: { ...tenantParams, from: f || undefined, to: t || undefined },
      });
      setLedgerModal((prev) => ({ open: true, data, loading: false, tab: prev.tab }));
    } catch (err) {
      showError(getErrorMessage(err));
      setLedgerModal({ open: false, data: null, loading: false, tab: 0 });
    }
  };

  const handleDeleteVendor = async () => {
    setDeleteConfirm((prev) => ({ ...prev, loading: true }));
    try {
      await api.delete(`/vendors/${deleteConfirm.vendor.id}`);
      showSuccess('Vendor deleted.');
      setDeleteConfirm({ open: false, vendor: null, loading: false });
      loadVendors();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleDeletePayment = async () => {
    setDeletePayConfirm((prev) => ({ ...prev, loading: true }));
    try {
      await api.delete(`/vendors/payments/${deletePayConfirm.payment.id}`);
      showSuccess('Payment removed.');
      const currentVendor = ledgerModal.data?.vendor;
      setDeletePayConfirm({ open: false, payment: null, loading: false });
      loadVendors();
      if (currentVendor) openLedger(currentVendor);
    } catch (err) {
      showError(getErrorMessage(err));
      setDeletePayConfirm((prev) => ({ ...prev, loading: false }));
    }
  };

  const totalPayable = vendors.reduce((sum, v) => sum + Math.max(0, Number(v.balance_due)), 0);
  const totalWriteOff = vendors.reduce((sum, v) => sum + Number(v.total_write_off || 0), 0);

  return (
    <Box>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL VENDORS
            </Typography>
            <Typography variant="h6">{vendors.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              PENDING TO PAY {isSuperAdmin && selectedTenantId === 'all' ? '(CONSOLIDATED)' : '(THIS YARD)'}
            </Typography>
            <Typography variant="h6" color="error.main">
              {formatCurrency(totalPayable)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL WRITE-OFF / DISCOUNTS
            </Typography>
            <Typography variant="h6" color="primary.main">
              {formatCurrency(totalWriteOff)}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Card>
        <TableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search vendor name, phone, or materials..."
          hasActiveFilters={Boolean(fromDate !== todayInput() || toDate !== todayInput())}
          onClearFilters={() => {
            setSearch('');
            setFromDate(todayInput());
            setToDate(todayInput());
          }}
          onPrint={() => setPrintOpen(true)}
          countLabel={`${vendors.length} vendor(s)`}
          actions={
            <Button
              size="small"
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={openAdd}
              sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
            >
              Add Vendor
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
                <TableCell>Vendor Name</TableCell>
                <TableCell>Contact / Phone</TableCell>
                <TableCell>Materials Supplied</TableCell>
                <TableCell align="right">Purchased</TableCell>
                <TableCell align="right">Paid</TableCell>
                <TableCell align="right">Write-off</TableCell>
                <TableCell align="right">Balance Due</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && vendors.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No vendors found. Click "Add Vendor" to add your first material supplier.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                vendors.map((v) => {
                  const due = Number(v.balance_due || 0);
                  return (
                    <TableRow key={v.id} hover>
                      <TableCell>
                        <Typography fontWeight={600} variant="body2">
                          {v.name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{v.contact_person || '—'}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {v.phone || ''}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 200 }}>
                        <Typography variant="body2" noWrap title={v.supplied_products || ''}>
                          {v.supplied_products || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{formatCurrency(v.total_purchased)}</TableCell>
                      <TableCell align="right" sx={{ color: 'success.main', fontWeight: 600 }}>
                        {formatCurrency(v.total_paid)}
                      </TableCell>
                      <TableCell align="right" sx={{ color: 'info.main', fontWeight: 600 }}>
                        {formatCurrency(v.total_write_off)}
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
                          onClick={() => openPayment(v)}
                          sx={{ mr: 0.75 }}
                        >
                          Pay
                        </Button>
                        <Tooltip title="Payout & PO History">
                          <IconButton size="small" color="primary" onClick={() => { setLedgerFrom(''); setLedgerTo(''); openLedger(v, '', ''); }}>
                            <HistoryRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Edit Vendor">
                          <IconButton size="small" onClick={() => openEdit(v)}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete Vendor">
                          <IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, vendor: v, loading: false })}>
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

      {/* Add / Edit Vendor Popup */}
      <Dialog open={vendorModal.open} onClose={() => setVendorModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSaveVendor}>
          <DialogTitle sx={{ fontWeight: 700 }}>{vendorModal.editing ? 'Edit Vendor' : 'Add New Vendor'}</DialogTitle>
          <DialogContent dividers>
            <Grid container spacing={2} sx={{ pt: 0.5 }}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Vendor / Supplier Name *"
                  value={vendorForm.name}
                  onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Contact Person"
                  value={vendorForm.contact_person}
                  onChange={(e) => setVendorForm({ ...vendorForm, contact_person: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Phone Number"
                  value={vendorForm.phone}
                  onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Email"
                  type="email"
                  value={vendorForm.email}
                  onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Products / Materials Supplied"
                  placeholder="e.g., M-Sand, 20mm Metal, Granite, Cement"
                  value={vendorForm.supplied_products}
                  onChange={(e) => setVendorForm({ ...vendorForm, supplied_products: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Address"
                  value={vendorForm.address}
                  onChange={(e) => setVendorForm({ ...vendorForm, address: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Notes"
                  multiline
                  rows={2}
                  value={vendorForm.notes}
                  onChange={(e) => setVendorForm({ ...vendorForm, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setVendorModal({ open: false, editing: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : 'Save Vendor'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Record / Edit Vendor Payment & Write-off Popup */}
      <Dialog open={payModal.open} onClose={() => setPayModal({ open: false, vendor: null, editingPayment: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSavePayment}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {payModal.editingPayment ? 'Edit Vendor Payment' : 'Record Vendor Payment'}
          </DialogTitle>
          <DialogContent dividers>
            {payModal.vendor && !payModal.editingPayment && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Paying <strong>{payModal.vendor.name}</strong>
                <br />
                Current Balance Due: <strong>{formatCurrency(payModal.vendor.balance_due)}</strong>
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
                label="Amount Paid (₹)"
                type="number"
                inputProps={{ step: '0.01', min: '0' }}
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              />
              <TextField
                label="Write-off / Discount (₹)"
                type="number"
                inputProps={{ step: '0.01', min: '0' }}
                value={payForm.write_off_amount}
                onChange={(e) => setPayForm({ ...payForm, write_off_amount: e.target.value })}
                helperText="Discount waived by vendor (reduces balance without paying cash)"
              />
              <Paper variant="outlined" sx={{ p: 1.25, bgcolor: 'background.subtle' }}>
                <Typography variant="caption" color="text.secondary">
                  Total Settled (Paid + Write-off):
                </Typography>
                <Typography variant="subtitle1" fontWeight={700} color="success.main">
                  {formatCurrency(Number(payForm.amount || 0) + Number(payForm.write_off_amount || 0))}
                </Typography>
              </Paper>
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
                label="Reference / Cheque / UPI ID"
                value={payForm.reference_no}
                onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })}
              />
              <TextField
                label="Notes"
                multiline
                rows={2}
                placeholder="e.g., Discount settled on bulk order"
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setPayModal({ open: false, vendor: null, editingPayment: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" color="success" disabled={saving}>
              {saving ? 'Saving...' : payModal.editingPayment ? 'Update Payment' : 'Save Payment'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Vendor Ledger Popup */}
      <Dialog open={ledgerModal.open} onClose={() => setLedgerModal({ open: false, data: null, loading: false, tab: 0 })} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6">{ledgerModal.data?.vendor?.name || 'Vendor History'}</Typography>
            <Typography variant="body2" color="text.secondary">
              {ledgerModal.data?.scope_label}
            </Typography>
          </Box>
          {ledgerModal.data?.vendor && (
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
                onClick={() => openPayment({ ...ledgerModal.data.vendor, balance_due: ledgerModal.data.summary.balance_due })}
              >
                Add Payment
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
                      openLedger(ledgerModal.data.vendor, f, t);
                    }}
                  />
                </Stack>
              </Paper>

              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Total Purchased</Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatCurrency(ledgerModal.data.summary.total_purchased)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Total Paid</Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="success.main">
                      {formatCurrency(ledgerModal.data.summary.total_paid)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Write-off / Discount</Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="info.main">
                      {formatCurrency(ledgerModal.data.summary.total_write_off)}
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
                <Tab label={`Purchase Orders (${ledgerModal.data.purchases.length})`} />
              </Tabs>

              {ledgerModal.tab === 0 ? (
                ledgerModal.data.payments.length === 0 ? (
                  <Alert severity="info">No payouts recorded yet for this vendor.</Alert>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Date</TableCell>
                        <TableCell>Paid By</TableCell>
                        <TableCell>Mode</TableCell>
                        <TableCell align="right">Paid</TableCell>
                        <TableCell align="right">Write-off</TableCell>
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
                          <TableCell align="right" sx={{ fontWeight: 700, color: 'success.main' }}>
                            {formatCurrency(p.amount)}
                          </TableCell>
                          <TableCell align="right" sx={{ color: 'info.main', fontWeight: 600 }}>
                            {Number(p.write_off_amount) > 0 ? formatCurrency(p.write_off_amount) : '—'}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Tooltip title="Edit Payment">
                              <IconButton size="small" onClick={() => openPayment(ledgerModal.data.vendor, p)}>
                                <EditRoundedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Delete Payment">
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
              ) : ledgerModal.data.purchases.length === 0 ? (
                <Alert severity="info">No purchase orders found for this vendor.</Alert>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>PO #</TableCell>
                      <TableCell>Yard</TableCell>
                      <TableCell>Date</TableCell>
                      <TableCell>Vehicle #</TableCell>
                      <TableCell align="right">Amount</TableCell>
                      <TableCell align="center">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {ledgerModal.data.purchases.map((po) => (
                      <TableRow key={po.id}>
                        <TableCell sx={{ fontWeight: 600 }}>{po.po_number}</TableCell>
                        <TableCell>{po.tenant_name}</TableCell>
                        <TableCell>{formatDate(po.order_date)}</TableCell>
                        <TableCell>{po.vehicle_number || '—'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          {formatCurrency(po.total_amount)}
                        </TableCell>
                        <TableCell align="center">
                          <StatusChip status={po.status} />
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
        title="Delete Vendor"
        message={`Soft delete "${deleteConfirm.vendor?.name}"? Existing purchase history will stay safe.`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, vendor: null, loading: false })}
        onConfirm={handleDeleteVendor}
      />

      <ConfirmDialog
        open={deletePayConfirm.open}
        title="Delete Payment Entry"
        message={`Remove this payout of ${formatCurrency(deletePayConfirm.payment?.amount)}?`}
        confirmLabel="Delete"
        loading={deletePayConfirm.loading}
        onClose={() => setDeletePayConfirm({ open: false, payment: null, loading: false })}
        onConfirm={handleDeletePayment}
      />

      <PrintReportDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print Vendors Report"
        endpoint="/api/reports/vendors/pdf"
        initialFilters={{ search, vendorId: '', balance: '' }}
        fields={[
          {
            name: 'vendorId',
            label: 'Vendor',
            type: 'select',
            options: [
              { value: '', label: 'All Vendors' },
              ...vendors.map((v) => ({ value: String(v.id), label: v.name })),
            ],
          },
          {
            name: 'balance',
            label: 'Balance Filter',
            type: 'select',
            options: [
              { value: '', label: 'All Vendors' },
              { value: 'DUE', label: 'Pending Balance Due Only' },
              { value: 'SETTLED', label: 'Settled (Zero / Advance) Only' },
            ],
          },
        ]}
      />
      {ledgerModal.data?.vendor && (
        <PrintReportDialog
          open={ledgerPrintOpen}
          onClose={() => setLedgerPrintOpen(false)}
          title={`Print Ledger — ${ledgerModal.data.vendor.name}`}
          endpoint={`/api/reports/vendors/${ledgerModal.data.vendor.id}/ledger/pdf`}
          showDateRange
          initialFilters={{ section: 'ALL', paymentMode: '', from: ledgerFrom, to: ledgerTo }}
          fields={[
            {
              name: 'section',
              label: 'Include Entries',
              type: 'select',
              options: [
                { value: 'ALL', label: 'Both Purchases & Payouts' },
                { value: 'PAYMENTS', label: 'Payouts Only' },
                { value: 'PURCHASES', label: 'Purchase Orders Only' },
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
