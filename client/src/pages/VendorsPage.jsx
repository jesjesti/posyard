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
  InputAdornment,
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
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, NON_CREDIT_MODES, PAYMENT_MODE_LABELS, todayInput } from '../utils/format';
import PageHeader from '../components/PageHeader';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyVendor = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  gst_number: '',
  supplied_products: '',
  address: '',
  notes: '',
};

const emptyPayment = {
  payment_date: todayInput(),
  amount: '',
  payment_mode: 'CASH',
  reference_no: '',
  notes: '',
};

export default function VendorsPage() {
  const { tenantParams, selectedTenantId, showTenantColumn, isSuperAdmin, tenants } = useAuth();
  const { showSuccess, showError } = useToast();

  const [vendors, setVendors] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [vendorModal, setVendorModal] = useState({ open: false, editing: null });
  const [vendorForm, setVendorForm] = useState(emptyVendor);
  const [saving, setSaving] = useState(false);

  const [payModal, setPayModal] = useState({ open: false, vendor: null });
  const [payForm, setPayForm] = useState(emptyPayment);

  const [ledgerModal, setLedgerModal] = useState({ open: false, data: null, loading: false, tab: 0 });
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, vendor: null, loading: false });
  const [deletePayConfirm, setDeletePayConfirm] = useState({ open: false, payment: null, loading: false });

  const loadVendors = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/vendors', { params: { ...tenantParams, search: search || undefined } });
      setVendors(data.vendors || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadVendors, 200);
    return () => clearTimeout(timer);
  }, [loadVendors]);

  const openAdd = () => {
    setVendorForm({
      ...emptyVendor,
      tenant_id: selectedTenantId !== 'all' ? selectedTenantId : '',
    });
    setVendorModal({ open: true, editing: null });
  };

  const openEdit = (vendor) => {
    setVendorForm({
      name: vendor.name || '',
      contact_person: vendor.contact_person || '',
      phone: vendor.phone || '',
      email: vendor.email || '',
      gst_number: vendor.gst_number || '',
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

  const openPayment = (vendor) => {
    setPayForm({
      payment_date: todayInput(),
      amount: Number(vendor.balance_due) > 0 ? String(Number(vendor.balance_due).toFixed(2)) : '',
      payment_mode: 'CASH',
      reference_no: '',
      notes: '',
    });
    setPayModal({ open: true, vendor });
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post(`/vendors/${payModal.vendor.id}/payments`, payForm);
      showSuccess('Vendor payment recorded.');
      setPayModal({ open: false, vendor: null });
      loadVendors();
      if (ledgerModal.open && ledgerModal.data?.vendor?.id === payModal.vendor.id) {
        openLedger(payModal.vendor);
      }
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openLedger = async (vendor) => {
    setLedgerModal({ open: true, data: null, loading: true, tab: 0 });
    try {
      const { data } = await api.get(`/vendors/${vendor.id}/ledger`);
      setLedgerModal({ open: true, data, loading: false, tab: 0 });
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

  return (
    <Box>
      <PageHeader
        title="Vendors & Suppliers"
        subtitle="Manage suppliers, track pending credit balances, and save manual payouts."
        actionLabel="Add Vendor"
        actionIcon={<AddRoundedIcon />}
        onAction={openAdd}
      />

      <Grid container spacing={2} sx={{ mb: 2.5 }}>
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
              TOTAL PENDING TO PAY
            </Typography>
            <Typography variant="h6" color="error.main">
              {formatCurrency(totalPayable)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <TextField
            placeholder="Search vendor name, phone, or materials..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="medium"
            sx={{ bgcolor: '#FFFFFF', height: '100%', justifyContent: 'center' }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon color="action" />
                </InputAdornment>
              ),
            }}
          />
        </Grid>
      </Grid>

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Vendor Name</TableCell>
                {showTenantColumn && <TableCell>Yard</TableCell>}
                <TableCell>Contact / Phone</TableCell>
                <TableCell>Materials Supplied</TableCell>
                <TableCell align="right">Total Purchased</TableCell>
                <TableCell align="right">Paid So Far</TableCell>
                <TableCell align="right">Balance Due</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && vendors.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showTenantColumn ? 8 : 7} align="center" sx={{ py: 5 }}>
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
                        {v.gst_number && (
                          <Typography variant="caption" color="text.secondary">
                            GST: {v.gst_number}
                          </Typography>
                        )}
                      </TableCell>
                      {showTenantColumn && <TableCell>{v.tenant_name}</TableCell>}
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
                      <TableCell align="right">
                        <Chip
                          size="small"
                          color={due > 0 ? 'error' : due < 0 ? 'info' : 'success'}
                          label={formatCurrency(due)}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Record Payment">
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
                        </Tooltip>
                        <Tooltip title="Payout & PO History">
                          <IconButton size="small" color="primary" onClick={() => openLedger(v)}>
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
              {isSuperAdmin && !vendorModal.editing && (
                <Grid item xs={12}>
                  <TextField
                    select
                    label="Assign to Yard / Tenant"
                    value={vendorForm.tenant_id || ''}
                    onChange={(e) => setVendorForm({ ...vendorForm, tenant_id: e.target.value })}
                    helperText="Leave blank to assign to your own account"
                  >
                    <MenuItem value="">My Account</MenuItem>
                    {tenants.map((t) => (
                      <MenuItem key={t.id} value={String(t.id)}>
                        {t.business_name} ({t.name})
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              )}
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
                  label="GST Number"
                  value={vendorForm.gst_number}
                  onChange={(e) => setVendorForm({ ...vendorForm, gst_number: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Products / Materials Supplied"
                  placeholder="e.g., Cement, Sand, 20mm Jelly, Steel Rods"
                  value={vendorForm.supplied_products}
                  onChange={(e) => setVendorForm({ ...vendorForm, supplied_products: e.target.value })}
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
              <Grid item xs={12} sm={6}>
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

      {/* Record Manual Payment Popup */}
      <Dialog open={payModal.open} onClose={() => setPayModal({ open: false, vendor: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSavePayment}>
          <DialogTitle sx={{ fontWeight: 700 }}>Record Vendor Payment</DialogTitle>
          <DialogContent dividers>
            {payModal.vendor && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Paying <strong>{payModal.vendor.name}</strong>
                <br />
                Current Balance Due: <strong>{formatCurrency(payModal.vendor.balance_due)}</strong>
              </Alert>
            )}
            <Stack spacing={2}>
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
                required
              />
              <TextField
                select
                label="Payment Mode"
                value={payForm.payment_mode}
                onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}
              >
                {NON_CREDIT_MODES.map((m) => (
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
                placeholder="e.g., Single settlement for April supplies"
                value={payForm.notes}
                onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setPayModal({ open: false, vendor: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" color="success" disabled={saving}>
              {saving ? 'Saving...' : 'Save Payment'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Vendor Payout & PO History Popup */}
      <Dialog open={ledgerModal.open} onClose={() => setLedgerModal({ open: false, data: null, loading: false, tab: 0 })} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6">{ledgerModal.data?.vendor?.name || 'Vendor History'}</Typography>
            <Typography variant="body2" color="text.secondary">
              Purchase orders and manual payout history
            </Typography>
          </Box>
          {ledgerModal.data?.vendor && (
            <Button
              variant="contained"
              color="success"
              startIcon={<PaymentsRoundedIcon />}
              onClick={() => openPayment({ ...ledgerModal.data.vendor, balance_due: ledgerModal.data.summary.balance_due })}
            >
              Add Payment
            </Button>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {ledgerModal.loading || !ledgerModal.data ? (
            <Typography color="text.secondary">Loading history...</Typography>
          ) : (
            <>
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={4}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      Total Purchased
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatCurrency(ledgerModal.data.summary.total_purchased)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={4}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      Total Paid
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="success.main">
                      {formatCurrency(ledgerModal.data.summary.total_paid)}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={4}>
                  <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      Balance Due
                    </Typography>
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
                        <TableCell>Mode</TableCell>
                        <TableCell>Ref #</TableCell>
                        <TableCell>Notes</TableCell>
                        <TableCell align="right">Amount</TableCell>
                        <TableCell align="right">Delete</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {ledgerModal.data.payments.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell>{formatDate(p.payment_date)}</TableCell>
                          <TableCell>{PAYMENT_MODE_LABELS[p.payment_mode] || p.payment_mode}</TableCell>
                          <TableCell>{p.reference_no || '—'}</TableCell>
                          <TableCell>{p.notes || '—'}</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, color: 'success.main' }}>
                            {formatCurrency(p.amount)}
                          </TableCell>
                          <TableCell align="right">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setDeletePayConfirm({ open: true, payment: p, loading: false })}
                            >
                              <DeleteRoundedIcon fontSize="small" />
                            </IconButton>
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
        message={`Delete "${deleteConfirm.vendor?.name}"? Vendors with existing purchase orders or payments cannot be deleted.`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, vendor: null, loading: false })}
        onConfirm={handleDeleteVendor}
      />

      <ConfirmDialog
        open={deletePayConfirm.open}
        title="Delete Payment Entry"
        message={`Remove this payout of ${formatCurrency(deletePayConfirm.payment?.amount)}? Vendor balance will update automatically.`}
        confirmLabel="Delete"
        loading={deletePayConfirm.loading}
        onClose={() => setDeletePayConfirm({ open: false, payment: null, loading: false })}
        onConfirm={handleDeletePayment}
      />
    </Box>
  );
}
