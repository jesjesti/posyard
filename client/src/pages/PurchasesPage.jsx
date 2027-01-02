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
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatQty, todayInput } from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import DateRangeFields from '../components/DateRangeFields';
import PrintReportDialog from '../components/PrintReportDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyItem = () => ({ product_id: '', quantity: '', unit_price: '' });

export default function PurchasesPage() {
  const { tenantParams, selectedTenantId, showTenantColumn, isSuperAdmin, yards } = useAuth();
  const { showSuccess, showError } = useToast();

  const [purchases, setPurchases] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [fromDate, setFromDate] = useState(todayInput());
  const [toDate, setToDate] = useState(todayInput());
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tenant_id: '',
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
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, po: null, loading: false });
  const [printOpen, setPrintOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, vRes, pRes] = await Promise.all([
        api.get('/purchases', {
          params: {
            ...tenantParams,
            search: search || undefined,
            vendorId: vendorFilter || undefined,
            from: fromDate || undefined,
            to: toDate || undefined,
          },
        }),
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
  }, [selectedTenantId, search, vendorFilter, fromDate, toDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadAll, 200);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const openCreate = () => {
    setForm({
      tenant_id: isSuperAdmin ? (selectedTenantId !== 'all' ? selectedTenantId : '') : '',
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
      showSuccess('Purchase order saved and yard stock added.');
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
      showSuccess('Purchase order cancelled and yard stock reversed.');
      setCancelConfirm({ open: false, po: null, loading: false });
      loadAll();
    } catch (err) {
      showError(getErrorMessage(err));
      setCancelConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const handleDelete = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/purchases/${deleteConfirm.po.id}`);
      showSuccess('Purchase order deleted.');
      setDeleteConfirm({ open: false, po: null, loading: false });
      loadAll();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const receivedTotal = purchases
    .filter((p) => p.status === 'RECEIVED')
    .reduce((sum, p) => sum + Number(p.total_amount), 0);

  return (
    <Box>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={6}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL ORDERS
            </Typography>
            <Typography variant="h6">{purchases.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              RECEIVED VALUE
            </Typography>
            <Typography variant="h6" color="primary.main">
              {formatCurrency(receivedTotal)}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Card>
        <TableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search PO #, vendor, vehicle #, or driver..."
          hasActiveFilters={Boolean(vendorFilter || fromDate !== todayInput() || toDate !== todayInput())}
          onClearFilters={() => {
            setSearch('');
            setVendorFilter('');
            setFromDate(todayInput());
            setToDate(todayInput());
          }}
          onPrint={() => setPrintOpen(true)}
          countLabel={`${purchases.length} order(s)`}
          actions={
            <Button
              size="small"
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={openCreate}
              sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
            >
              New Purchase Order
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
                label="Vendor"
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
                sx={{ width: { xs: '100% !important', sm: '185px !important' } }}
              >
                <MenuItem value="">All Vendors</MenuItem>
                {vendors.map((v) => (
                  <MenuItem key={v.id} value={String(v.id)}>
                    {v.name}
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
                      No purchase orders yet. Click "New Purchase Order" when material arrives at a yard.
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
                          <IconButton size="small" color="warning" onClick={() => setCancelConfirm({ open: true, po, loading: false })}>
                            <CancelRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                      <Tooltip title="Delete PO">
                        <IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, po, loading: false })}>
                          <DeleteRoundedIcon fontSize="small" />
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

      {/* New Purchase Order Popup */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="md" fullWidth>
        <Box component="form" onSubmit={handleSubmit}>
          <DialogTitle sx={{ fontWeight: 700 }}>New Purchase Order (Stock In)</DialogTitle>
          <DialogContent dividers>
            {isSuperAdmin && yards.length === 0 ? (
              <Alert severity="warning">
                Head Office cannot record purchases directly. Please create a Yard account first under <strong>Manage Yards</strong>.
              </Alert>
            ) : vendors.length === 0 || products.length === 0 ? (
              <Alert severity="warning">
                Please add at least one <strong>Vendor</strong> and one <strong>Product</strong> before creating a purchase order.
              </Alert>
            ) : (
              <>
                <Grid container spacing={2} sx={{ mb: 2.5 }}>
                  {isSuperAdmin && (
                    <Grid item xs={12} sm={4}>
                      <TextField
                        select
                        label="Select Yard *"
                        value={form.tenant_id}
                        onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}
                        required
                        helperText="Required for Head Office"
                      >
                        {yards.map((y) => (
                          <MenuItem key={y.id} value={String(y.id)}>
                            {y.business_name}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                  )}
                  <Grid item xs={12} sm={isSuperAdmin ? 4 : 6}>
                    <TextField
                      select
                      label="Select Vendor *"
                      value={form.vendor_id}
                      onChange={(e) => setForm({ ...form, vendor_id: e.target.value })}
                      required
                    >
                      {vendors.map((v) => (
                        <MenuItem key={v.id} value={String(v.id)}>
                          {v.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid item xs={12} sm={isSuperAdmin ? 4 : 6}>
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
                    const prod = products.find((p) => String(p.id) === String(item.product_id));
                    const lineTotal = Number(item.quantity || 0) * Number(item.unit_price || 0);
                    return (
                      <Paper key={idx} variant="outlined" sx={{ p: 1.5, bgcolor: 'background.subtle' }}>
                        <Grid container spacing={1.5} alignItems="center">
                          <Grid item xs={12} sm={5}>
                            <TextField
                              select
                              label="Product *"
                              value={item.product_id}
                              onChange={(e) => handleProductPick(idx, e.target.value)}
                              required
                              sx={{ bgcolor: 'background.paper' }}
                            >
                              {products.map((p) => (
                                <MenuItem key={p.id} value={String(p.id)}>
                                  {p.name} ({p.unit})
                                </MenuItem>
                              ))}
                            </TextField>
                          </Grid>
                          <Grid item xs={6} sm={2.5}>
                            <TextField
                              label={prod ? `Qty (${prod.unit}) *` : 'Quantity *'}
                              type="number"
                              inputProps={{ step: '0.001', min: '0.001' }}
                              value={item.quantity}
                              onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                              required
                              sx={{ bgcolor: 'background.paper' }}
                            />
                          </Grid>
                          <Grid item xs={6} sm={2.5}>
                            <TextField
                              label="Rate (₹) *"
                              type="number"
                              inputProps={{ step: '0.01', min: '0' }}
                              value={item.unit_price}
                              onChange={(e) => updateItem(idx, { unit_price: e.target.value })}
                              required
                              sx={{ bgcolor: 'background.paper' }}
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
                  label="Also update each product's Cost & Selling Price (keeping its margin setting)"
                />

                <Grid container spacing={2} sx={{ mt: 0.5 }} alignItems="center">
                  <Grid item xs={12} sm={8}>
                    <TextField
                      label="Comments / Load Notes"
                      multiline
                      rows={2}
                      value={form.comments}
                      onChange={(e) => setForm({ ...form, comments: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Paper sx={{ p: 2, bgcolor: 'background.highlightPanel', color: '#FFFFFF', textAlign: 'right' }}>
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
              disabled={saving || vendors.length === 0 || products.length === 0 || (isSuperAdmin && yards.length === 0)}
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
                      VENDOR & YARD
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {viewModal.data.vendor_name}
                    </Typography>
                    <Typography variant="body2">Yard: {viewModal.data.tenant_name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {viewModal.data.vendor_phone || ''}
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
                      <strong>Driver:</strong> {viewModal.data.driver_name || '—'}
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>

              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell align="right">Quantity</TableCell>
                    <TableCell align="right">Rate</TableCell>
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

              <Paper variant="outlined" sx={{ p: 2, alignSelf: 'flex-end', minWidth: 220, textAlign: 'right' }}>
                <Typography variant="caption" color="text.secondary">
                  GRAND TOTAL
                </Typography>
                <Typography variant="h5" color="primary.main">
                  {formatCurrency(viewModal.data.total_amount)}
                </Typography>
              </Paper>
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
        message={`Cancel PO "${cancelConfirm.po?.po_number}"? Added yard stock will be reversed.`}
        confirmLabel="Cancel PO"
        confirmColor="warning"
        loading={cancelConfirm.loading}
        onClose={() => setCancelConfirm({ open: false, po: null, loading: false })}
        onConfirm={handleCancel}
      />

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Purchase Order"
        message={`Soft delete PO "${deleteConfirm.po?.po_number}"?`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, po: null, loading: false })}
        onConfirm={handleDelete}
      />

      <PrintReportDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print Purchase Orders Report"
        endpoint="/api/reports/purchases/pdf"
        showDateRange
        initialFilters={{ search, from: fromDate, to: toDate, vendorId: vendorFilter, productId: '', status: '' }}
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
            name: 'productId',
            label: 'Product',
            type: 'select',
            options: [
              { value: '', label: 'All Products' },
              ...products.map((p) => ({ value: String(p.id), label: `${p.name} (${p.unit})` })),
            ],
          },
          {
            name: 'status',
            label: 'Order Status',
            type: 'select',
            fullWidth: true,
            options: [
              { value: '', label: 'All Statuses' },
              { value: 'RECEIVED', label: 'Received Only' },
              { value: 'CANCELLED', label: 'Cancelled Only' },
            ],
          },
        ]}
      />
    </Box>
  );
}
