import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  IconButton,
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
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import InventoryRoundedIcon from '@mui/icons-material/InventoryRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatQty, PRODUCT_UNITS } from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import PrintReportDialog from '../components/PrintReportDialog';
import ConfirmDialog from '../components/ConfirmDialog';

const emptyProduct = {
  name: '',
  sku: '',
  category: '',
  unit: 'Foot',
  purchase_price: '',
  margin_type: 'PERCENT',
  margin_value: '10',
  selling_price: '',
  stock_qty: '0',
  stock_tenant_id: '',
  low_stock_threshold: '10',
  description: '',
};

function calcSelling(cost, marginType, marginVal) {
  const c = Number(cost || 0);
  const m = Number(marginVal || 0);
  if (marginType === 'FIXED') return (c + m).toFixed(2);
  return (c * (1 + m / 100)).toFixed(2);
}

function calcMarginValue(cost, marginType, sell) {
  const c = Number(cost || 0);
  const s = Number(sell || 0);
  if (marginType === 'FIXED') return (s - c).toFixed(2);
  if (c <= 0) return '0';
  return (((s - c) / c) * 100).toFixed(2);
}

export default function ProductsPage() {
  const { tenantParams, selectedTenantId, isSuperAdmin, yards } = useAuth();
  const { showSuccess, showError } = useToast();

  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState(emptyProduct);
  const [saving, setSaving] = useState(false);

  const [marginModal, setMarginModal] = useState({ open: false, product: null });
  const [marginForm, setMarginForm] = useState({
    purchase_price: '',
    margin_type: 'PERCENT',
    margin_value: '',
    selling_price: '',
  });

  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [stockCatalog, setStockCatalog] = useState([]);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockForm, setStockForm] = useState({ product_id: '', tenant_id: '', mode: 'ADD', quantity: '' });

  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, product: null, loading: false });
  const [printOpen, setPrintOpen] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/products', {
        params: {
          ...tenantParams,
          search: search || undefined,
          lowStock: lowStockOnly ? 'true' : undefined,
        },
      });
      setProducts(data.products || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search, lowStockOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadProducts, 200);
    return () => clearTimeout(timer);
  }, [loadProducts]);

  const openAdd = () => {
    setForm({
      ...emptyProduct,
      stock_tenant_id: selectedTenantId !== 'all' ? selectedTenantId : yards[0] ? String(yards[0].id) : '',
    });
    setModal({ open: true, editing: null });
  };

  const openEdit = (p) => {
    setForm({
      name: p.name || '',
      sku: p.sku || '',
      category: p.category || '',
      unit: p.unit || 'Foot',
      purchase_price: String(p.purchase_price ?? 0),
      margin_type: p.margin_type || 'PERCENT',
      margin_value: String(p.margin_value ?? p.margin_percent ?? 0),
      selling_price: String(p.selling_price ?? 0),
      stock_qty: String(p.stock_qty ?? 0),
      stock_tenant_id: '',
      low_stock_threshold: String(p.low_stock_threshold ?? 10),
      description: p.description || '',
    });
    setModal({ open: true, editing: p });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (modal.editing) {
        await api.put(`/products/${modal.editing.id}`, form);
        showSuccess('Product updated successfully.');
      } else {
        await api.post('/products', form);
        showSuccess('Product added successfully.');
      }
      setModal({ open: false, editing: null });
      loadProducts();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openMarginPopup = (p) => {
    setMarginForm({
      purchase_price: String(p.purchase_price ?? 0),
      margin_type: p.margin_type || 'PERCENT',
      margin_value: String(p.margin_value ?? p.margin_percent ?? 0),
      selling_price: String(p.selling_price ?? 0),
    });
    setMarginModal({ open: true, product: p });
  };

  const handleSaveMargin = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch(`/products/${marginModal.product.id}/margin`, marginForm);
      showSuccess('Price & margin updated.');
      setMarginModal({ open: false, product: null });
      loadProducts();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openStockPopup = async () => {
    const defaultTenantId = selectedTenantId !== 'all' ? selectedTenantId : yards[0] ? String(yards[0].id) : '';
    setStockForm({
      product_id: '',
      tenant_id: defaultTenantId,
      mode: 'ADD',
      quantity: '',
    });
    setStockModalOpen(true);
    setStockLoading(true);
    try {
      const { data } = await api.get('/products', { params: { ...tenantParams } });
      setStockCatalog(data.products || []);
    } catch (err) {
      showError(getErrorMessage(err));
      setStockCatalog(products);
    } finally {
      setStockLoading(false);
    }
  };

  const selectedStockProduct = stockCatalog.find((p) => String(p.id) === String(stockForm.product_id)) || null;

  const getProductYardStock = (product, yardId) => {
    if (!product) return 0;
    if (isSuperAdmin && yardId) {
      const match = product.stock_by_yard?.find((sy) => String(sy.tenant_id) === String(yardId));
      return match ? Number(match.stock_qty) : 0;
    }
    return Number(product.stock_qty || 0);
  };

  const currentStockQty = getProductYardStock(selectedStockProduct, stockForm.tenant_id);
  const hasStockQtyInput = stockForm.quantity !== '' && stockForm.quantity !== null;
  const adjustQtyVal = hasStockQtyInput ? Number(stockForm.quantity) : 0;
  const nextStockQty = !hasStockQtyInput
    ? currentStockQty
    : stockForm.mode === 'ADD'
    ? currentStockQty + adjustQtyVal
    : stockForm.mode === 'SUBTRACT'
    ? currentStockQty - adjustQtyVal
    : adjustQtyVal;
  const isNegativeResult = hasStockQtyInput && nextStockQty < 0;

  const handleSaveStock = async (e) => {
    e.preventDefault();
    if (!selectedStockProduct) {
      showError('Please select a product to adjust stock.');
      return;
    }
    if (isNegativeResult) {
      showError('Yard stock quantity cannot become negative.');
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/products/${selectedStockProduct.id}/stock`, {
        tenant_id: stockForm.tenant_id,
        mode: stockForm.mode,
        quantity: stockForm.quantity,
      });
      showSuccess(`Stock updated for ${selectedStockProduct.name}.`);
      setStockModalOpen(false);
      loadProducts();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/products/${deleteConfirm.product.id}`);
      showSuccess('Product deleted.');
      setDeleteConfirm({ open: false, product: null, loading: false });
      loadProducts();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const lowCount = products.filter((p) => Number(p.stock_qty) <= Number(p.low_stock_threshold)).length;

  return (
    <Box>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL PRODUCTS
            </Typography>
            <Typography variant="h6">{products.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              LOW STOCK ITEMS
            </Typography>
            <Typography variant="h6" color={lowCount > 0 ? 'warning.main' : 'success.main'}>
              {lowCount}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              STOCK VIEW
            </Typography>
            <Typography variant="h6">
              {isSuperAdmin && selectedTenantId === 'all' ? 'All Yards Combined' : 'Selected Yard'}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Card>
        <TableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search product name, SKU, or category..."
          hasActiveFilters={lowStockOnly}
          onClearFilters={() => {
            setSearch('');
            setLowStockOnly(false);
          }}
          onPrint={() => setPrintOpen(true)}
          countLabel={`${products.length} product(s)`}
          actions={
            <>
              <Button
                size="small"
                variant="outlined"
                startIcon={<InventoryRoundedIcon fontSize="small" />}
                onClick={openStockPopup}
                sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px', bgcolor: 'background.paper' }}
              >
                Adjust Stock
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<AddRoundedIcon />}
                onClick={openAdd}
                sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
              >
                Add Product
              </Button>
            </>
          }
          filters={
            <FormControlLabel
              control={<Switch size="small" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />}
              label={<Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>Low stock only</Typography>}
              sx={{ m: 0, px: 1.5, height: 40, borderRadius: 2.5, border: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
            />
          }
        />
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Product Name</TableCell>
                <TableCell>Category</TableCell>
                <TableCell align="right">In Stock ({isSuperAdmin && selectedTenantId === 'all' ? 'Total' : 'Yard'})</TableCell>
                <TableCell align="right">Cost Price</TableCell>
                <TableCell align="center">Margin</TableCell>
                <TableCell align="right">Selling Price</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && products.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No products found. Click "Add Product" to add materials (Foot / Ton units).
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                products.map((p) => {
                  const isLow = Number(p.stock_qty) <= Number(p.low_stock_threshold);
                  const isFixed = p.margin_type === 'FIXED';
                  return (
                    <TableRow key={p.id} hover>
                      <TableCell>
                        <Typography fontWeight={600} variant="body2">
                          {p.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Unit: {p.unit}
                          {p.sku ? ` • SKU: ${p.sku}` : ''}
                        </Typography>
                      </TableCell>
                      <TableCell>{p.category || '—'}</TableCell>
                      <TableCell align="right">
                        <Chip
                          size="small"
                          color={Number(p.stock_qty) <= 0 ? 'error' : isLow ? 'warning' : 'success'}
                          label={`${formatQty(p.stock_qty)} ${p.unit}`}
                        />
                        {isSuperAdmin && selectedTenantId === 'all' && p.stock_by_yard?.length > 0 && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                            {p.stock_by_yard.map((sy) => `${sy.yard_name}: ${formatQty(sy.stock_qty)}`).join(' | ')}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">{formatCurrency(p.purchase_price)}</TableCell>
                      <TableCell align="center">
                        <Chip
                          size="small"
                          variant="outlined"
                          color={isFixed ? 'secondary' : 'primary'}
                          label={isFixed ? `+${formatCurrency(p.margin_value)}` : `${Number(p.margin_value ?? p.margin_percent).toFixed(1)}%`}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, color: 'primary.main' }}>
                        {formatCurrency(p.selling_price)}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<TuneRoundedIcon />}
                          onClick={() => openMarginPopup(p)}
                          sx={{ mr: 0.75 }}
                        >
                          Margin
                        </Button>
                        <Tooltip title="Edit Product">
                          <IconButton size="small" onClick={() => openEdit(p)}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete Product">
                          <IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, product: p, loading: false })}>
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

      {/* Add / Edit Product Dialog */}
      <Dialog open={modal.open} onClose={() => setModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{modal.editing ? 'Edit Product' : 'Add New Product'}</DialogTitle>
          <DialogContent dividers>
            <Grid container spacing={2} sx={{ pt: 0.5 }}>
              <Grid item xs={12} sm={8}>
                <TextField
                  label="Product Name *"
                  placeholder="e.g., M-Sand, 20mm Metal, River Sand"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField select label="Unit *" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                  {PRODUCT_UNITS.map((u) => (
                    <MenuItem key={u} value={u}>
                      {u}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Category"
                  placeholder="e.g., Sand, Aggregates, Steel"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="SKU / Code" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
              </Grid>

              <Grid item xs={12}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Typography variant="body2" fontWeight={600} color="text.secondary">
                    Margin Type:
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={form.margin_type}
                    onChange={(_, val) => {
                      if (!val) return;
                      setForm((prev) => ({
                        ...prev,
                        margin_type: val,
                        margin_value: calcMarginValue(prev.purchase_price, val, prev.selling_price || prev.purchase_price),
                      }));
                    }}
                  >
                    <ToggleButton value="PERCENT">Percent (%)</ToggleButton>
                    <ToggleButton value="FIXED">Fixed Amount (₹)</ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
              </Grid>

              <Grid item xs={12} sm={4}>
                <TextField
                  label="Cost Price (₹) *"
                  type="number"
                  inputProps={{ step: '0.01', min: '0' }}
                  value={form.purchase_price}
                  onChange={(e) => {
                    const cost = e.target.value;
                    setForm({ ...form, purchase_price: cost, selling_price: calcSelling(cost, form.margin_type, form.margin_value) });
                  }}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label={form.margin_type === 'FIXED' ? 'Margin (₹ Fixed)' : 'Margin (%)'}
                  type="number"
                  inputProps={{ step: '0.01' }}
                  value={form.margin_value}
                  onChange={(e) => {
                    const mVal = e.target.value;
                    setForm({ ...form, margin_value: mVal, selling_price: calcSelling(form.purchase_price, form.margin_type, mVal) });
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Selling Price (₹) *"
                  type="number"
                  inputProps={{ step: '0.01', min: '0' }}
                  value={form.selling_price}
                  onChange={(e) => {
                    const sell = e.target.value;
                    setForm({ ...form, selling_price: sell, margin_value: calcMarginValue(form.purchase_price, form.margin_type, sell) });
                  }}
                  required
                />
              </Grid>

              {!modal.editing && (
                <>
                  {isSuperAdmin && (
                    <Grid item xs={12} sm={6}>
                      <TextField
                        select
                        label="Opening Stock Yard"
                        value={form.stock_tenant_id}
                        onChange={(e) => setForm({ ...form, stock_tenant_id: e.target.value })}
                      >
                        <MenuItem value="">No opening stock</MenuItem>
                        {yards.map((y) => (
                          <MenuItem key={y.id} value={String(y.id)}>
                            {y.business_name}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                  )}
                  <Grid item xs={12} sm={isSuperAdmin ? 6 : 6}>
                    <TextField
                      label="Opening Stock Qty"
                      type="number"
                      inputProps={{ step: '0.001', min: '0' }}
                      value={form.stock_qty}
                      onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                    />
                  </Grid>
                </>
              )}

              <Grid item xs={12} sm={6}>
                <TextField
                  label="Low Stock Alert Level"
                  type="number"
                  inputProps={{ step: '0.001', min: '0' }}
                  value={form.low_stock_threshold}
                  onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Description / Notes"
                  multiline
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setModal({ open: false, editing: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : 'Save Product'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Quick Margin Popup (% or Fixed ₹) */}
      <Dialog open={marginModal.open} onClose={() => setMarginModal({ open: false, product: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveMargin}>
          <DialogTitle sx={{ fontWeight: 700 }}>Update Margin & Price</DialogTitle>
          <DialogContent dividers>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
              {marginModal.product?.name} (per {marginModal.product?.unit})
            </Typography>
            <Stack spacing={2}>
              <ToggleButtonGroup
                fullWidth
                size="small"
                exclusive
                value={marginForm.margin_type}
                onChange={(_, val) => {
                  if (!val) return;
                  setMarginForm((prev) => ({
                    ...prev,
                    margin_type: val,
                    margin_value: calcMarginValue(prev.purchase_price, val, prev.selling_price),
                  }));
                }}
              >
                <ToggleButton value="PERCENT">Percent (%)</ToggleButton>
                <ToggleButton value="FIXED">Fixed Value (₹)</ToggleButton>
              </ToggleButtonGroup>

              <TextField
                label="Purchase Cost (₹)"
                type="number"
                inputProps={{ step: '0.01', min: '0' }}
                value={marginForm.purchase_price}
                onChange={(e) => {
                  const cost = e.target.value;
                  setMarginForm({
                    ...marginForm,
                    purchase_price: cost,
                    selling_price: calcSelling(cost, marginForm.margin_type, marginForm.margin_value),
                  });
                }}
                required
              />
              <TextField
                label={marginForm.margin_type === 'FIXED' ? 'Fixed Margin (₹)' : 'Margin (%)'}
                type="number"
                inputProps={{ step: '0.01' }}
                value={marginForm.margin_value}
                onChange={(e) => {
                  const mVal = e.target.value;
                  setMarginForm({
                    ...marginForm,
                    margin_value: mVal,
                    selling_price: calcSelling(marginForm.purchase_price, marginForm.margin_type, mVal),
                  });
                }}
                required
              />
              <TextField
                label="Final Selling Price (₹)"
                type="number"
                inputProps={{ step: '0.01', min: '0' }}
                value={marginForm.selling_price}
                onChange={(e) => {
                  const sell = e.target.value;
                  setMarginForm({
                    ...marginForm,
                    selling_price: sell,
                    margin_value: calcMarginValue(marginForm.purchase_price, marginForm.margin_type, sell),
                  });
                }}
                required
              />
              <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.subtle' }}>
                <Typography variant="caption" color="text.secondary">
                  Profit per {marginModal.product?.unit}:
                </Typography>
                <Typography variant="h6" color="success.main">
                  {formatCurrency(Number(marginForm.selling_price || 0) - Number(marginForm.purchase_price || 0))}
                </Typography>
              </Paper>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setMarginModal({ open: false, product: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Updating...' : 'Update Price'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Common Stock Adjustment Popup */}
      <Dialog open={stockModalOpen} onClose={() => setStockModalOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveStock}>
          <DialogTitle sx={{ fontWeight: 700 }}>Stock Adjustment</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              {isSuperAdmin && (
                <TextField
                  select
                  label="Select Yard *"
                  value={stockForm.tenant_id}
                  onChange={(e) => setStockForm({ ...stockForm, tenant_id: e.target.value })}
                  required
                >
                  {yards.map((y) => (
                    <MenuItem key={y.id} value={String(y.id)}>
                      {y.business_name}
                    </MenuItem>
                  ))}
                </TextField>
              )}

              <Autocomplete
                options={stockCatalog}
                loading={stockLoading}
                value={selectedStockProduct}
                onChange={(_, val) => setStockForm((prev) => ({ ...prev, product_id: val ? String(val.id) : '' }))}
                getOptionLabel={(opt) => `${opt.name} (${opt.unit})`}
                isOptionEqualToValue={(opt, val) => String(opt.id) === String(val.id)}
                noOptionsText={stockLoading ? 'Loading products...' : 'No products found'}
                renderOption={(props, opt) => {
                  const { key, ...optionProps } = props;
                  const qty = getProductYardStock(opt, stockForm.tenant_id);
                  return (
                    <Box
                      component="li"
                      key={opt.id}
                      {...optionProps}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between !important',
                        gap: 1,
                      }}
                    >
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {opt.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Unit: {opt.unit}
                          {opt.category ? ` • ${opt.category}` : ''}
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        color={qty <= 0 ? 'error' : qty <= Number(opt.low_stock_threshold) ? 'warning' : 'success'}
                        label={`${formatQty(qty)} ${opt.unit}`}
                      />
                    </Box>
                  );
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Select Product *"
                    placeholder="Choose product to adjust..."
                    required={!selectedStockProduct}
                  />
                )}
              />

              {selectedStockProduct && (
                <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.subtle' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        CURRENT STOCK
                      </Typography>
                      <Typography variant="h6">
                        {formatQty(currentStockQty)} {selectedStockProduct.unit}
                      </Typography>
                    </Box>
                    {hasStockQtyInput && (
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography variant="caption" color="text.secondary" fontWeight={600}>
                          NEW STOCK
                        </Typography>
                        <Typography variant="h6" color={isNegativeResult ? 'error.main' : 'primary.main'}>
                          {formatQty(nextStockQty)} {selectedStockProduct.unit}
                        </Typography>
                      </Box>
                    )}
                  </Stack>
                </Paper>
              )}

              <TextField
                select
                label="Action"
                value={stockForm.mode}
                onChange={(e) => setStockForm({ ...stockForm, mode: e.target.value })}
              >
                <MenuItem value="ADD">Add Stock (+)</MenuItem>
                <MenuItem value="SUBTRACT">Remove / Damage Stock (-)</MenuItem>
                <MenuItem value="SET">Set Exact Quantity</MenuItem>
              </TextField>

              <TextField
                label={`Quantity (${selectedStockProduct?.unit || 'Unit'}) *`}
                type="number"
                inputProps={{ step: '0.001', min: '0' }}
                value={stockForm.quantity}
                onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })}
                disabled={!selectedStockProduct}
                required
              />

              {isNegativeResult && (
                <Alert severity="error">
                  Stock cannot become negative. Current stock is {formatQty(currentStockQty)} {selectedStockProduct?.unit}.
                </Alert>
              )}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setStockModalOpen(false)} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={saving || !selectedStockProduct || (isSuperAdmin && !stockForm.tenant_id) || !hasStockQtyInput || isNegativeResult}
            >
              {saving ? 'Saving...' : 'Update Stock'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Product"
        message={`Soft delete "${deleteConfirm.product?.name}"? Historical invoices will remain intact.`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, product: null, loading: false })}
        onConfirm={handleDelete}
      />

      <PrintReportDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print Products & Stock Report"
        endpoint="/api/reports/products/pdf"
        initialFilters={{ search, productId: '', category: '', stock: lowStockOnly ? 'LOW' : '' }}
        fields={[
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
            name: 'category',
            label: 'Category',
            type: 'select',
            options: [
              { value: '', label: 'All Categories' },
              ...[...new Set(products.map((p) => p.category).filter(Boolean))].map((cat) => ({
                value: cat,
                label: cat,
              })),
            ],
          },
          {
            name: 'stock',
            label: 'Stock Filter',
            type: 'select',
            fullWidth: true,
            options: [
              { value: '', label: 'All Products' },
              { value: 'LOW', label: 'Low Stock Only' },
              { value: 'OUT', label: 'Out of Stock Only' },
            ],
          },
        ]}
      />
    </Box>
  );
}
