import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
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
  Switch,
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
import PictureAsPdfRoundedIcon from '@mui/icons-material/PictureAsPdfRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CUSTOMER_TYPE_LABELS,
  formatCurrency,
  formatDate,
  formatQty,
  PAYMENT_MODE_LABELS,
  todayInput,
} from '../utils/format';
import PageHeader from '../components/PageHeader';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyItem = () => ({ product_id: '', quantity: '1', unit_price: '' });

export default function SalesPage() {
  const { tenantParams, selectedTenantId, showTenantColumn } = useAuth();
  const { showSuccess, showError } = useToast();

  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    sale_date: todayInput(),
    customer_id: '',
    customer_name: 'Walk-in Customer',
    customer_type: 'WALK_IN',
    customer_phone: '',
    customer_gst: '',
    vehicle_number: '',
    is_gst_applied: false,
    gst_rate: '18',
    discount_type: 'FLAT',
    discount_value: '0',
    payment_mode: 'CASH',
    paid_amount: '',
    comments: '',
    items: [emptyItem()],
  });

  const [viewModal, setViewModal] = useState({ open: false, data: null, loading: false });
  const [cancelConfirm, setCancelConfirm] = useState({ open: false, sale: null, loading: false });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, pRes, cRes] = await Promise.all([
        api.get('/sales', {
          params: {
            ...tenantParams,
            search: search || undefined,
            paymentStatus: statusFilter || undefined,
          },
        }),
        api.get('/products', { params: tenantParams }),
        api.get('/customers', { params: tenantParams }),
      ]);
      setSales(sRes.data.sales || []);
      setProducts(pRes.data.products || []);
      setCustomers(cRes.data.customers || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadAll, 200);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const openCreate = () => {
    setForm({
      sale_date: todayInput(),
      customer_id: '',
      customer_name: 'Walk-in Customer',
      customer_type: 'WALK_IN',
      customer_phone: '',
      customer_gst: '',
      vehicle_number: '',
      is_gst_applied: false,
      gst_rate: '18',
      discount_type: 'FLAT',
      discount_value: '0',
      payment_mode: 'CASH',
      paid_amount: '',
      comments: '',
      items: [emptyItem()],
    });
    setCreateOpen(true);
  };

  const selectedCustomer = customers.find((c) => String(c.id) === String(form.customer_id));
  const availableProducts = selectedCustomer
    ? products.filter((p) => Number(p.tenant_id) === Number(selectedCustomer.tenant_id))
    : products;

  const handleCustomerPick = (customerId) => {
    if (!customerId) {
      setForm((p) => ({
        ...p,
        customer_id: '',
        customer_name: 'Walk-in Customer',
        customer_type: 'WALK_IN',
        customer_phone: '',
        customer_gst: '',
        vehicle_number: '',
      }));
      return;
    }
    const cust = customers.find((c) => String(c.id) === String(customerId));
    if (cust) {
      setForm((p) => ({
        ...p,
        customer_id: String(cust.id),
        customer_name: cust.name,
        customer_type: cust.customer_type,
        customer_phone: cust.phone || '',
        customer_gst: cust.gst_number || '',
        vehicle_number: cust.vehicle_number || '',
        items: p.items,
      }));
    }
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
      unit_price: prod ? String(prod.selling_price) : '',
    });
  };

  // Live billing totals calculation
  const subtotal = form.items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0),
    0
  );
  const rawDiscVal = Number(form.discount_value || 0);
  const discountAmount = Math.min(
    subtotal,
    form.discount_type === 'PERCENT' ? (subtotal * rawDiscVal) / 100 : rawDiscVal
  );
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const gstRate = form.is_gst_applied ? Number(form.gst_rate || 0) : 0;
  const gstAmount = form.is_gst_applied ? (taxableAmount * gstRate) / 100 : 0;
  const finalAmount = taxableAmount + gstAmount;
  const paidAmount =
    form.payment_mode === 'CREDIT'
      ? 0
      : form.paid_amount === ''
      ? finalAmount
      : Math.min(finalAmount, Math.max(0, Number(form.paid_amount || 0)));
  const balanceAmount = Math.max(0, finalAmount - paidAmount);

  const openPdf = (saleId) => {
    window.open(`/api/sales/${saleId}/pdf`, '_blank', 'noopener,noreferrer');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        customer_id: form.customer_id || null,
        paid_amount: form.payment_mode === 'CREDIT' ? 0 : form.paid_amount === '' ? finalAmount : form.paid_amount,
      };
      const { data } = await api.post('/sales', payload);
      showSuccess(`Sale ${data.sale.invoice_number} saved!`);
      setCreateOpen(false);
      loadAll();
      // Open detail popup immediately so staff can print PDF with one click
      openDetails(data.sale);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (sale) => {
    setViewModal({ open: true, data: null, loading: true });
    try {
      const { data } = await api.get(`/sales/${sale.id}`);
      setViewModal({ open: true, data: data.sale, loading: false });
    } catch (err) {
      showError(getErrorMessage(err));
      setViewModal({ open: false, data: null, loading: false });
    }
  };

  const handleCancel = async () => {
    setCancelConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.post(`/sales/${cancelConfirm.sale.id}/cancel`);
      showSuccess('Sale cancelled and stock restored.');
      setCancelConfirm({ open: false, sale: null, loading: false });
      loadAll();
    } catch (err) {
      showError(getErrorMessage(err));
      setCancelConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const completedSalesTotal = sales
    .filter((s) => s.status === 'COMPLETED')
    .reduce((sum, s) => sum + Number(s.final_amount), 0);

  return (
    <Box>
      <PageHeader
        title="Sales & Billing"
        subtitle="Create retail bills with GST option, discounts, credit tracking, and instant printable PDF invoices."
        actionLabel="New Sale Bill"
        actionIcon={<AddRoundedIcon />}
        onAction={openCreate}
      />

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="center">
        <Grid item xs={12} sm={3}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL BILLS
            </Typography>
            <Typography variant="h6">{sales.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={3}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              SALES VALUE
            </Typography>
            <Typography variant="h6" color="success.main">
              {formatCurrency(completedSalesTotal)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <TextField
            placeholder="Search invoice #, customer, phone, or vehicle..."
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
        <Grid item xs={12} sm={2}>
          <TextField
            select
            size="medium"
            label="Payment"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ bgcolor: '#FFFFFF' }}
          >
            <MenuItem value="">All</MenuItem>
            <MenuItem value="PAID">Paid</MenuItem>
            <MenuItem value="PARTIAL">Partial</MenuItem>
            <MenuItem value="CREDIT">Credit</MenuItem>
          </TextField>
        </Grid>
      </Grid>

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Invoice #</TableCell>
                {showTenantColumn && <TableCell>Yard</TableCell>}
                <TableCell>Customer</TableCell>
                <TableCell>Items</TableCell>
                <TableCell>Date</TableCell>
                <TableCell align="center">GST</TableCell>
                <TableCell align="right">Final Price</TableCell>
                <TableCell align="center">Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && sales.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showTenantColumn ? 9 : 8} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No sales yet. Click "New Sale Bill" to start billing.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                sales.map((s) => (
                  <TableRow key={s.id} hover>
                    <TableCell sx={{ fontWeight: 700 }}>{s.invoice_number}</TableCell>
                    {showTenantColumn && <TableCell>{s.tenant_name}</TableCell>}
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {s.customer_name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {CUSTOMER_TYPE_LABELS[s.customer_type] || s.customer_type}
                        {s.vehicle_number ? ` • ${s.vehicle_number}` : ''}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 220 }}>
                      <Typography variant="body2" noWrap title={s.item_summary || ''}>
                        {s.item_summary || `${s.item_count} item(s)`}
                      </Typography>
                    </TableCell>
                    <TableCell>{formatDate(s.sale_date)}</TableCell>
                    <TableCell align="center">
                      {s.is_gst_applied ? `${Number(s.gst_rate)}%` : 'No'}
                    </TableCell>
                    <TableCell align="right">
                      <Typography fontWeight={700} variant="body2">
                        {formatCurrency(s.final_amount)}
                      </Typography>
                      {Number(s.balance_amount) > 0 && s.status === 'COMPLETED' && (
                        <Typography variant="caption" color="error.main" fontWeight={600}>
                          Due: {formatCurrency(s.balance_amount)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="center">
                      <StatusChip status={s.status === 'CANCELLED' ? 'CANCELLED' : s.payment_status} />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Print / Download PDF Invoice">
                        <IconButton size="small" color="secondary" onClick={() => openPdf(s.id)}>
                          <PictureAsPdfRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="View Invoice">
                        <IconButton size="small" color="primary" onClick={() => openDetails(s)}>
                          <VisibilityRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {s.status === 'COMPLETED' && (
                        <Tooltip title="Cancel Sale & Restore Stock">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setCancelConfirm({ open: true, sale: s, loading: false })}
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

      {/* New Sale Billing Popup */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="lg" fullWidth>
        <Box component="form" onSubmit={handleSubmit}>
          <DialogTitle sx={{ fontWeight: 700 }}>New Sale Bill</DialogTitle>
          <DialogContent dividers>
            {products.length === 0 ? (
              <Alert severity="warning">
                Please add at least one <strong>Product</strong> before creating a sale.
              </Alert>
            ) : (
              <Grid container spacing={3}>
                {/* Left side: Customer & Products */}
                <Grid item xs={12} lg={8}>
                  <Typography variant="subtitle2" color="text.secondary" fontWeight={700} sx={{ mb: 1.5 }}>
                    1. CUSTOMER DETAILS
                  </Typography>
                  <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        select
                        label="Saved Customer (Optional)"
                        value={form.customer_id}
                        onChange={(e) => handleCustomerPick(e.target.value)}
                        helperText="Required for Credit or Partial payment bills"
                      >
                        <MenuItem value="">— Walk-in Customer (One-time) —</MenuItem>
                        {customers.map((c) => (
                          <MenuItem key={c.id} value={String(c.id)}>
                            {c.name} ({CUSTOMER_TYPE_LABELS[c.customer_type]})
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="Sale Date *"
                        type="date"
                        value={form.sale_date}
                        onChange={(e) => setForm({ ...form, sale_date: e.target.value })}
                        InputLabelProps={{ shrink: true }}
                        required
                      />
                    </Grid>
                    {!form.customer_id && (
                      <>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            label="Customer Name"
                            value={form.customer_name}
                            onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                          />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            select
                            label="Type"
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
                        <Grid item xs={12} sm={4}>
                          <TextField
                            label="Phone"
                            value={form.customer_phone}
                            onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                          />
                        </Grid>
                      </>
                    )}
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="Vehicle # (Delivery / Gatepass)"
                        placeholder="e.g., KL-07-CD-9988"
                        value={form.vehicle_number}
                        onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="Customer GST # (Optional)"
                        value={form.customer_gst}
                        onChange={(e) => setForm({ ...form, customer_gst: e.target.value })}
                      />
                    </Grid>
                  </Grid>

                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                    <Typography variant="subtitle2" color="text.secondary" fontWeight={700}>
                      2. SELECT PRODUCTS & QUANTITY
                    </Typography>
                    <Button
                      size="small"
                      startIcon={<AddRoundedIcon />}
                      onClick={() => setForm((p) => ({ ...p, items: [...p.items, emptyItem()] }))}
                    >
                      Add Item
                    </Button>
                  </Stack>

                  <Stack spacing={1.5}>
                    {form.items.map((item, idx) => {
                      const prod = products.find((p) => String(p.id) === String(item.product_id));
                      const lineTotal = Number(item.quantity || 0) * Number(item.unit_price || 0);
                      const overStock = prod && Number(item.quantity || 0) > Number(prod.stock_qty);
                      return (
                        <Paper
                          key={idx}
                          variant="outlined"
                          sx={{ p: 1.5, bgcolor: overStock ? '#FEF2F2' : '#F8FAFC', borderColor: overStock ? 'error.main' : 'divider' }}
                        >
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
                                    {p.name} ({formatQty(p.stock_qty)} {p.unit} left)
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid item xs={6} sm={2.5}>
                              <TextField
                                label={prod ? `Qty (${prod.unit}) *` : 'Qty *'}
                                type="number"
                                inputProps={{ step: '0.001', min: '0.001' }}
                                value={item.quantity}
                                onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                                error={Boolean(overStock)}
                                helperText={overStock ? `Only ${formatQty(prod.stock_qty)} left` : ''}
                                required
                                sx={{ bgcolor: '#FFFFFF' }}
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

                  <TextField
                    sx={{ mt: 2 }}
                    label="Notes / Remarks (Shown on Invoice)"
                    multiline
                    rows={2}
                    value={form.comments}
                    onChange={(e) => setForm({ ...form, comments: e.target.value })}
                  />
                </Grid>

                {/* Right side: Discount, GST, Payment Summary */}
                <Grid item xs={12} lg={4}>
                  <Paper variant="outlined" sx={{ p: 2.5, bgcolor: '#F8FAFC' }}>
                    <Typography variant="subtitle2" color="text.secondary" fontWeight={700} sx={{ mb: 2 }}>
                      3. GST, DISCOUNT & PAYMENT
                    </Typography>

                    <Stack spacing={2}>
                      <Grid container spacing={1.5}>
                        <Grid item xs={5}>
                          <TextField
                            select
                            label="Discount Type"
                            value={form.discount_type}
                            onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                            sx={{ bgcolor: '#FFFFFF' }}
                          >
                            <MenuItem value="FLAT">Flat (₹)</MenuItem>
                            <MenuItem value="PERCENT">Percent (%)</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={7}>
                          <TextField
                            label="Discount Value"
                            type="number"
                            inputProps={{ step: '0.01', min: '0' }}
                            value={form.discount_value}
                            onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                            sx={{ bgcolor: '#FFFFFF' }}
                          />
                        </Grid>
                      </Grid>

                      <Paper variant="outlined" sx={{ p: 1.5, bgcolor: '#FFFFFF' }}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={form.is_gst_applied}
                              onChange={(e) => setForm({ ...form, is_gst_applied: e.target.checked })}
                            />
                          }
                          label={<Typography fontWeight={600}>Include GST Bill?</Typography>}
                        />
                        {form.is_gst_applied && (
                          <TextField
                            select
                            label="GST Rate (%)"
                            value={form.gst_rate}
                            onChange={(e) => setForm({ ...form, gst_rate: e.target.value })}
                            sx={{ mt: 1 }}
                          >
                            <MenuItem value="5">5% (CGST 2.5% + SGST 2.5%)</MenuItem>
                            <MenuItem value="12">12% (CGST 6% + SGST 6%)</MenuItem>
                            <MenuItem value="18">18% (CGST 9% + SGST 9%)</MenuItem>
                            <MenuItem value="28">28% (CGST 14% + SGST 14%)</MenuItem>
                          </TextField>
                        )}
                      </Paper>

                      <TextField
                        select
                        label="Payment Mode"
                        value={form.payment_mode}
                        onChange={(e) => setForm({ ...form, payment_mode: e.target.value, paid_amount: '' })}
                        sx={{ bgcolor: '#FFFFFF' }}
                      >
                        {Object.entries(PAYMENT_MODE_LABELS).map(([k, v]) => (
                          <MenuItem key={k} value={k}>
                            {v}
                          </MenuItem>
                        ))}
                      </TextField>

                      {form.payment_mode !== 'CREDIT' && (
                        <TextField
                          label="Amount Paid Now (₹)"
                          type="number"
                          inputProps={{ step: '0.01', min: '0' }}
                          placeholder={finalAmount.toFixed(2)}
                          helperText="Leave blank if customer paid the full amount"
                          value={form.paid_amount}
                          onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
                          sx={{ bgcolor: '#FFFFFF' }}
                        />
                      )}

                      <Divider />

                      <Stack spacing={0.75}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="body2" color="text.secondary">
                            Subtotal
                          </Typography>
                          <Typography variant="body2" fontWeight={600}>
                            {formatCurrency(subtotal)}
                          </Typography>
                        </Stack>
                        {discountAmount > 0 && (
                          <Stack direction="row" justifyContent="space-between">
                            <Typography variant="body2" color="warning.main">
                              Discount
                            </Typography>
                            <Typography variant="body2" color="warning.main" fontWeight={600}>
                              - {formatCurrency(discountAmount)}
                            </Typography>
                          </Stack>
                        )}
                        {form.is_gst_applied && (
                          <Stack direction="row" justifyContent="space-between">
                            <Typography variant="body2" color="text.secondary">
                              GST ({gstRate}%)
                            </Typography>
                            <Typography variant="body2" fontWeight={600}>
                              {formatCurrency(gstAmount)}
                            </Typography>
                          </Stack>
                        )}
                      </Stack>

                      <Paper sx={{ p: 2, bgcolor: '#142740', color: '#FFFFFF' }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="body2" sx={{ color: '#CBD5E1' }}>
                            FINAL PRICE
                          </Typography>
                          <Typography variant="h5" sx={{ color: '#FBBF24' }}>
                            {formatCurrency(finalAmount)}
                          </Typography>
                        </Stack>
                        <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
                          <Typography variant="caption" sx={{ color: '#86EFAC' }}>
                            Paid Now: {formatCurrency(paidAmount)}
                          </Typography>
                          <Typography variant="caption" sx={{ color: balanceAmount > 0 ? '#FCA5A5' : '#86EFAC', fontWeight: 700 }}>
                            Credit Due: {formatCurrency(balanceAmount)}
                          </Typography>
                        </Stack>
                      </Paper>

                      {balanceAmount > 0 && !form.customer_id && (
                        <Alert severity="warning">
                          Select a saved Customer above to save a Credit or Partial bill.
                        </Alert>
                      )}
                    </Stack>
                  </Paper>
                </Grid>
              </Grid>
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
              disabled={saving || products.length === 0 || (balanceAmount > 0 && !form.customer_id)}
            >
              {saving ? 'Saving Bill...' : 'Complete Sale & Save'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* View Invoice & PDF Print Popup */}
      <Dialog open={viewModal.open} onClose={() => setViewModal({ open: false, data: null, loading: false })} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6">Invoice {viewModal.data?.invoice_number || ''}</Typography>
            <Typography variant="body2" color="text.secondary">
              {viewModal.data?.is_gst_applied ? 'GST Tax Invoice' : 'Retail Sales Invoice'}
            </Typography>
          </Box>
          {viewModal.data && (
            <Button
              variant="contained"
              color="secondary"
              startIcon={<PictureAsPdfRoundedIcon />}
              onClick={() => openPdf(viewModal.data.id)}
            >
              Print / Open PDF
            </Button>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {viewModal.loading || !viewModal.data ? (
            <Typography color="text.secondary">Loading invoice...</Typography>
          ) : (
            <Stack spacing={2.5}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      CUSTOMER
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {viewModal.data.customer_name}
                    </Typography>
                    <Typography variant="body2">
                      {CUSTOMER_TYPE_LABELS[viewModal.data.customer_type] || viewModal.data.customer_type}
                    </Typography>
                    {viewModal.data.customer_phone && <Typography variant="body2">{viewModal.data.customer_phone}</Typography>}
                    {viewModal.data.customer_gst && (
                      <Typography variant="body2">GST: {viewModal.data.customer_gst}</Typography>
                    )}
                  </Paper>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      INVOICE INFO
                    </Typography>
                    <Typography variant="body2">
                      <strong>Date:</strong> {formatDate(viewModal.data.sale_date)}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Payment Mode:</strong> {PAYMENT_MODE_LABELS[viewModal.data.payment_mode] || viewModal.data.payment_mode}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Vehicle #:</strong> {viewModal.data.vehicle_number || '—'}
                    </Typography>
                    <Box sx={{ mt: 0.5 }}>
                      <StatusChip status={viewModal.data.status === 'CANCELLED' ? 'CANCELLED' : viewModal.data.payment_status} />
                    </Box>
                  </Paper>
                </Grid>
              </Grid>

              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell align="right">Quantity</TableCell>
                    <TableCell align="right">Rate</TableCell>
                    <TableCell align="right">Amount</TableCell>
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

              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2}>
                <Box>
                  {viewModal.data.comments && (
                    <>
                      <Typography variant="caption" color="text.secondary" fontWeight={700}>
                        NOTES
                      </Typography>
                      <Typography variant="body2">{viewModal.data.comments}</Typography>
                    </>
                  )}
                </Box>
                <Paper variant="outlined" sx={{ p: 2, minWidth: 260 }}>
                  <Stack spacing={0.5}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2">Subtotal</Typography>
                      <Typography variant="body2">{formatCurrency(viewModal.data.subtotal)}</Typography>
                    </Stack>
                    {Number(viewModal.data.discount_amount) > 0 && (
                      <Stack direction="row" justifyContent="space-between">
                        <Typography variant="body2" color="warning.main">
                          Discount
                        </Typography>
                        <Typography variant="body2" color="warning.main">
                          - {formatCurrency(viewModal.data.discount_amount)}
                        </Typography>
                      </Stack>
                    )}
                    {Boolean(viewModal.data.is_gst_applied) && (
                      <Stack direction="row" justifyContent="space-between">
                        <Typography variant="body2">GST ({Number(viewModal.data.gst_rate)}%)</Typography>
                        <Typography variant="body2">{formatCurrency(viewModal.data.gst_amount)}</Typography>
                      </Stack>
                    )}
                    <Divider sx={{ my: 0.75 }} />
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="subtitle1" fontWeight={700}>
                        Grand Total
                      </Typography>
                      <Typography variant="subtitle1" fontWeight={700} color="primary.main">
                        {formatCurrency(viewModal.data.final_amount)}
                      </Typography>
                    </Stack>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2" color="success.main">
                        Paid Now
                      </Typography>
                      <Typography variant="body2" color="success.main" fontWeight={600}>
                        {formatCurrency(viewModal.data.paid_amount)}
                      </Typography>
                    </Stack>
                    {Number(viewModal.data.balance_amount) > 0 && (
                      <Stack direction="row" justifyContent="space-between">
                        <Typography variant="body2" color="error.main" fontWeight={700}>
                          Balance / Credit
                        </Typography>
                        <Typography variant="body2" color="error.main" fontWeight={700}>
                          {formatCurrency(viewModal.data.balance_amount)}
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                </Paper>
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setViewModal({ open: false, data: null, loading: false })} variant="outlined" color="inherit">
            Close
          </Button>
          {viewModal.data && (
            <Button
              variant="contained"
              color="secondary"
              startIcon={<PictureAsPdfRoundedIcon />}
              onClick={() => openPdf(viewModal.data.id)}
            >
              Open PDF Invoice
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={cancelConfirm.open}
        title="Cancel Sale Invoice"
        message={`Cancel invoice "${cancelConfirm.sale?.invoice_number}"? Sold quantities will be restored back to product stock.`}
        confirmLabel="Cancel Sale"
        loading={cancelConfirm.loading}
        onClose={() => setCancelConfirm({ open: false, sale: null, loading: false })}
        onConfirm={handleCancel}
      />
    </Box>
  );
}
