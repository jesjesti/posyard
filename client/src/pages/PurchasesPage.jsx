import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatQty, todayInput } from '../utils/format';
import PageHeader from '../components/PageHeader';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyItem = () => ({ product_id: '', quantity: '', unit_price: '' });

export default function PurchasesPage() {
  const { tenantParams, selectedTenantId, showTenantColumn } = useAuth();
  const { showSuccess, showError } = useToast();

  const [purchases, setPurchases] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    vendor_id: '',
    order_date: todayInput(),
    vehicle_number: '',
    driver_name: '',
    driver_phone: '',
    transporter_name: '',
    comments: '',
    update_product_cost: true,
    items: [emptyItem()],
  });

  const [viewModal, setViewModal] = useState({ open: false, data: null, loading: false });
  const [cancelConfirm, setCancelConfirm] = useState({ open: false, po: null, loading: false });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, vRes, pRes] = await Promise.all([
        api.get('/purchases', { params: { ...tenantParams, search: search || undefined } }),
        api.get('/vendors', { params: tenantParams }),
        api.get('/products', { params: tenantParams }),
      ]);
      setPurchases(poRes.data.purchases || []);
      setVendors(vRes.data.vendors || []);
      setProducts(pRes.data.products || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadAll, 200);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const openCreate = () => {
    setForm({
      vendor_id: '',
      order_date: todayInput(),
      vehicle_number: '',
      driver_name: '',
      driver_phone: '',
      transporter_name: '',
      comments: '',
      update_product_cost: true,
      items: [emptyItem()],
    });
    setCreateOpen(true);
  };

  const selectedVendor = vendors.find((v) => String(v.id) === String(form.vendor_id));
  const availableProducts = selectedVendor
    ? products.filter((p) => Number(p.tenant_id) === Number(selectedVendor.tenant_id))
    : products;

  const updateItem = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const handleProductPick = (idx, productId) => {
    const prod = products.find((p) => String(p.id) === String(productId));
    updateItem(idx, {
      product_id: productId,
      unit_price: prod ? String(prod.purchase_price) : '',
    });
  };

  const poSubtotal = form.items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0),
    0
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/purchases', form);
      showSuccess('Purchase order saved and stock added automatically.');
      setCreateOpen(false);
      loadAll();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (po) => {
    setViewModal({ open: true, data: null, loading: true });
    try {
      const { data } = await api.get(`/purchases/${po.id}`);
      setViewModal({ open: true, data: data.purchase, loading: false });
    } catch (err) {
      showError(getErrorMessage(err));
      setViewModal({ open: false, data: null, loading: false });
    }
  };

  const handleCancel = async () => {
    setCancelConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.post(`/purchases/${cancelConfirm.po.id}/cancel`);
      showSuccess('Purchase order cancelled and stock reversed.');
      setCancelConfirm({ open: false, po: null, loading: false });
      loadAll();
    } catch (err) {
      showError(getErrorMessage(err));
      setCancelConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const receivedTotal = purchases
    .filter((p) => p.status === 'RECEIVED')
    .reduce((sum, p) => sum + Number(p.total_amount), 0);

  return (
    <Box>
      <PageHeader
        title="Purchase Orders"
        subtitle="Record wholesale material purchases from vendors with transport vehicle details. Payments are tracked in Vendors."
        actionLabel="New Purchase Order"
        actionIcon={<AddRoundedIcon />}
        onAction={openCreate}
      />

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="center">
        <Grid item xs={12} sm={3}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL ORDERS
            </Typography>
            <Typography variant="h6">{purchases.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={3}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              RECEIVED VALUE
            </Typography>
            <Typography variant="h6" color="primary.main">
              {formatCurrency(receivedTotal)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            placeholder="Search PO #, vendor, vehicle number, or driver..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="medium"
            sx={{ bgcolor: '#FFFFFF' }}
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
                <TableCell>PO #</TableCell>
                {showTenantColumn && <TableCell>Yard</TableCell>}
                <TableCell>Vendor</TableCell>
                <TableCell>Items Purchased</TableCell>
                <TableCell>Vehicle / Driver</TableCell>
                <TableCell>Date</TableCell>
                <TableCell align="right">Total Value</TableCell>
                <TableCell align="center">Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && purchases.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showTenantColumn ? 9 : 8} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No purchase orders yet. Click "New Purchase Order" when material arrives at your yard.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                purchases.map((po) => (
                  <TableRow key={po.id} hover>
                    <TableCell sx={{ fontWeight: 700 }}>{po.po_number}</TableCell>
                    {showTenantColumn && <TableCell>{po.tenant_name}</TableCell>}
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {po.vendor_name}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 230 }}>
                      <Typography variant="body2" noWrap title={po.item_summary || ''}>
                        {po.item_summary || `${po.item_count} item(s)`}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{po.vehicle_number || '—'}</Typography>
                      {po.driver_name && (
                        <Typography variant="caption" color="text.secondary">
                          {po.driver_name}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{formatDate(po.order_date)}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      {formatCurrency(po.total_amount)}
                    </TableCell>
                    <TableCell align="center">
                      <StatusChip status={po.status} />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="View Details">
                        <IconButton size="small" color="primary" onClick={() => openDetails(po)}>
                          <VisibilityRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {po.status === 'RECEIVED' && (
                        <Tooltip title="Cancel PO & Reverse Stock">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setCancelConfirm({ open: true, po, loading: false })}
                          >
                            <CancelRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* New Purchase Order Popup */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="md" fullWidth>
        <Box component="form" onSubmit={handleSubmit}>
          <DialogTitle sx={{ fontWeight: 700 }}>New Purchase Order (Stock In)</DialogTitle>
          <DialogContent dividers>
            <Alert severity="info" sx={{ mb: 2 }}>
              Saving this Purchase Order automatically adds the quantity to product stock. Vendor payout is tracked separately in the <strong>Vendors</strong> screen.
            </Alert>

            {vendors.length === 0 || products.length === 0 ? (
              <Alert severity="warning">
                Please add at least one <strong>Vendor</strong> and one <strong>Product</strong> before creating a purchase order.
              </Alert>
            ) : (
              <>
                <Grid container spacing={2} sx={{ mb: 2.5 }}>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      select
                      label="Select Vendor *"
                      value={form.vendor_id}
                      onChange={(e) => setForm({ ...form, vendor_id: e.target.value, items: [emptyItem()] })}
                      required
                    >
                      {vendors.map((v) => (
                        <MenuItem key={v.id} value={String(v.id)}>
                          {v.name} {showTenantColumn ? `(${v.tenant_name})` : ''}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Purchase Date *"
                      type="date"
                      value={form.order_date}
                      onChange={(e) => setForm({ ...form, order_date: e.target.value })}
                      InputLabelProps={{ shrink: true }}
                      required
                    />
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <TextField
                      label="Vehicle Number"
                      placeholder="KL-07-AB-1234"
                      value={form.vehicle_number}
                      onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <TextField
                      label="Driver Name"
                      value={form.driver_name}
                      onChange={(e) => setForm({ ...form, driver_name: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <TextField
                      label="Driver Phone"
                      value={form.driver_phone}
                      onChange={(e) => setForm({ ...form, driver_phone: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <TextField
                      label="Transporter Name"
                      value={form.transporter_name}
                      onChange={(e) => setForm({ ...form, transporter_name: e.target.value })}
                    />
                  </Grid>
                </Grid>

                <Divider sx={{ my: 2 }} />
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Materials / Products Received
                  </Typography>
                  <Button
                    size="small"
                    startIcon={<AddRoundedIcon />}
                    onClick={() => setForm((p) => ({ ...p, items: [...p.items, emptyItem()] }))}
                  >
                    Add Row
                  </Button>
                </Stack>

                <Stack spacing={1.5}>
                  {form.items.map((item, idx) => {
                    const lineTotal = Number(item.quantity || 0) * Number(item.unit_price || 0);
                    return (
                      <Paper key={idx} variant="outlined" sx={{ p: 1.5, bgcolor: '#F8FAFC' }}>
                        <Grid container spacing={1.5} alignItems="center">
                          <Grid item xs={12} sm={5}>
                            <TextField
                              select
                              label="Product *"
                              value={item.product_id}
                              onChange={(e) => handleProductPick(idx, e.target.value)}
                              required
                              sx={{ bgcolor: '#FFFFFF' }}
                            >
                              {availableProducts.map((p) => (
                                <MenuItem key={p.id} value={String(p.id)}>
                                  {p.name} ({p.unit}) — Stock: {formatQty(p.stock_qty)}
                                </MenuItem>
                              ))}
                            </TextField>
                          </Grid>
                          <Grid item xs={6} sm={2.5}>
                            <TextField
                              label="Quantity *"
                              type="number"
                              inputProps={{ step: '0.001', min: '0.001' }}
                              value={item.quantity}
                              onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                              required
                              sx={{ bgcolor: '#FFFFFF' }}
                            />
                          </Grid>
                          <Grid item xs={6} sm={2.5}>
                            <TextField
                              label="Rate at Purchase (₹) *"
                              type="number"
                              inputProps={{ step: '0.01', min: '0' }}
                              value={item.unit_price}
                              onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                              required
                              sx={{ bgcolor: '#FFFFFF' }}
                            />
                          </Grid>
                          <Grid item xs={10} sm={1.5}>
                            <Typography variant="body2" fontWeight={700} align="right">
                              {formatCurrency(lineTotal)}
                            </Typography>
                          </Grid>
                          <Grid item xs={2} sm={0.5} textAlign="right">
                            {form.items.length > 1 && (
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))}
                              >
                                <DeleteOutlineRoundedIcon fontSize="small" />
                              </IconButton>
                            )}
                          </Grid>
                        </Grid>
                      </Paper>
                    );
                  })}
                </Stack>

                <FormControlLabel
                  sx={{ mt: 2 }}
                  control={
                    <Checkbox
                      checked={form.update_product_cost}
                      onChange={(e) => setForm({ ...form, update_product_cost: e.target.checked })}
                    />
                  }
                  label="Also update each product's Purchase Cost & Selling Price (keeping its Margin %)"
                />

                <Grid container spacing={2} sx={{ mt: 0.5 }} alignItems="center">
                  <Grid item xs={12} sm={8}>
                    <TextField
                      label="Comments / Load Notes"
                      multiline
                      rows={2}
                      placeholder="e.g., Full lorry load, weighbridge slip attached..."
                      value={form.comments}
                      onChange={(e) => setForm({ ...form, comments: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Paper sx={{ p: 2, bgcolor: '#142740', color: '#FFFFFF', textAlign: 'right' }}>
                      <Typography variant="caption" sx={{ color: '#CBD5E1' }}>
                        PURCHASE ORDER TOTAL
                      </Typography>
                      <Typography variant="h5" sx={{ color: '#FBBF24' }}>
                        {formatCurrency(poSubtotal)}
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>
              </>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setCreateOpen(false)} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={saving || vendors.length === 0 || products.length === 0}
            >
              {saving ? 'Saving PO...' : 'Save Purchase Order'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* View PO Details Popup */}
      <Dialog open={viewModal.open} onClose={() => setViewModal({ open: false, data: null, loading: false })} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          Purchase Order {viewModal.data?.po_number || ''}
        </DialogTitle>
        <DialogContent dividers>
          {viewModal.loading || !viewModal.data ? (
            <Typography color="text.secondary">Loading details...</Typography>
          ) : (
            <Stack spacing={2.5}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      VENDOR
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {viewModal.data.vendor_name}
                    </Typography>
                    <Typography variant="body2">{viewModal.data.vendor_phone || ''}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {viewModal.data.vendor_address || ''}
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      TRANSPORT & DATE
                    </Typography>
                    <Typography variant="body2">
                      <strong>Date:</strong> {formatDate(viewModal.data.order_date)}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Vehicle #:</strong> {viewModal.data.vehicle_number || '—'}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Driver:</strong> {viewModal.data.driver_name || '—'} {viewModal.data.driver_phone ? `(${viewModal.data.driver_phone})` : ''}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Transporter:</strong> {viewModal.data.transporter_name || '—'}
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>

              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell align="right">Quantity</TableCell>
                    <TableCell align="right">Purchase Rate</TableCell>
                    <TableCell align="right">Total</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(viewModal.data.items || []).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell sx={{ fontWeight: 600 }}>{item.product_name}</TableCell>
                      <TableCell align="right">
                        {formatQty(item.quantity)} {item.unit}
                      </TableCell>
                      <TableCell align="right">{formatCurrency(item.unit_price)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>
                        {formatCurrency(item.line_total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems="flex-start" spacing={2}>
                <Box>
                  {viewModal.data.comments && (
                    <>
                      <Typography variant="caption" color="text.secondary" fontWeight={700}>
                        COMMENTS
                      </Typography>
                      <Typography variant="body2">{viewModal.data.comments}</Typography>
                    </>
                  )}
                </Box>
                <Paper variant="outlined" sx={{ p: 2, minWidth: 220, textAlign: 'right' }}>
                  <Typography variant="caption" color="text.secondary">
                    GRAND TOTAL
                  </Typography>
                  <Typography variant="h5" color="primary.main">
                    {formatCurrency(viewModal.data.total_amount)}
                  </Typography>
                </Paper>
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setViewModal({ open: false, data: null, loading: false })} variant="contained">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={cancelConfirm.open}
        title="Cancel Purchase Order"
        message={`Cancel PO "${cancelConfirm.po?.po_number}"? The added stock quantities will be deducted back.`}
        confirmLabel="Cancel PO"
        loading={cancelConfirm.loading}
        onClose={() => setCancelConfirm({ open: false, po: null, loading: false })}
        onConfirm={handleCancel}
      />
    </Box>
  );
}
