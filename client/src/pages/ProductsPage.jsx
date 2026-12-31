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
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import PercentRoundedIcon from '@mui/icons-material/PercentRounded';
import InventoryRoundedIcon from '@mui/icons-material/InventoryRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatQty, PRODUCT_UNITS } from '../utils/format';
import PageHeader from '../components/PageHeader';
import ConfirmDialog from '../components/ConfirmDialog';

const emptyProduct = {
  name: '',
  sku: '',
  category: '',
  unit: 'Bag',
  purchase_price: '',
  margin_percent: '10',
  selling_price: '',
  stock_qty: '0',
  low_stock_threshold: '10',
  hsn_code: '',
  default_gst_rate: '18',
  description: '',
};

function calcSelling(cost, margin) {
  const c = Number(cost || 0);
  const m = Number(margin || 0);
  return c >= 0 ? (c * (1 + m / 100)).toFixed(2) : '';
}

function calcMargin(cost, sell) {
  const c = Number(cost || 0);
  const s = Number(sell || 0);
  if (c <= 0) return '0';
  return (((s - c) / c) * 100).toFixed(2);
}

export default function ProductsPage() {
  const { tenantParams, selectedTenantId, showTenantColumn, isSuperAdmin, tenants } = useAuth();
  const { showSuccess, showError } = useToast();

  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState(emptyProduct);
  const [saving, setSaving] = useState(false);

  const [marginModal, setMarginModal] = useState({ open: false, product: null });
  const [marginForm, setMarginForm] = useState({ purchase_price: '', margin_percent: '', selling_price: '' });

  const [stockModal, setStockModal] = useState({ open: false, product: null });
  const [stockForm, setStockForm] = useState({ mode: 'ADD', quantity: '' });

  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, product: null, loading: false });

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
    setForm({ ...emptyProduct, tenant_id: selectedTenantId !== 'all' ? selectedTenantId : '' });
    setModal({ open: true, editing: null });
  };

  const openEdit = (p) => {
    setForm({
      name: p.name || '',
      sku: p.sku || '',
      category: p.category || '',
      unit: p.unit || 'Unit',
      purchase_price: String(p.purchase_price ?? 0),
      margin_percent: String(p.margin_percent ?? 0),
      selling_price: String(p.selling_price ?? 0),
      stock_qty: String(p.stock_qty ?? 0),
      low_stock_threshold: String(p.low_stock_threshold ?? 10),
      hsn_code: p.hsn_code || '',
      default_gst_rate: String(p.default_gst_rate ?? 18),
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
      margin_percent: String(p.margin_percent ?? 0),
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

  const openStockPopup = (p) => {
    setStockForm({ mode: 'ADD', quantity: '' });
    setStockModal({ open: true, product: p });
  };

  const handleSaveStock = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch(`/products/${stockModal.product.id}/stock`, stockForm);
      showSuccess('Stock quantity updated.');
      setStockModal({ open: false, product: null });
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
      <PageHeader
        title="Products & Stock"
        subtitle="Manage building materials, current stock quantities, purchase cost, margin %, and selling prices."
        actionLabel="Add Product"
        actionIcon={<AddRoundedIcon />}
        onAction={openAdd}
      />

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="center">
        <Grid item xs={12} sm={3}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL PRODUCTS
            </Typography>
            <Typography variant="h6">{products.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={3}>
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
          <TextField
            placeholder="Search product name, SKU, or category..."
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
          <FormControlLabel
            control={<Switch checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />}
            label="Low stock"
          />
        </Grid>
      </Grid>

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Product Name</TableCell>
                {showTenantColumn && <TableCell>Yard</TableCell>}
                <TableCell>Category</TableCell>
                <TableCell align="right">In Stock</TableCell>
                <TableCell align="right">Cost Price</TableCell>
                <TableCell align="center">Margin %</TableCell>
                <TableCell align="right">Selling Price</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && products.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showTenantColumn ? 8 : 7} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No products found. Click "Add Product" to add cement, sand, steel, bricks, etc.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                products.map((p) => {
                  const isLow = Number(p.stock_qty) <= Number(p.low_stock_threshold);
                  return (
                    <TableRow key={p.id} hover>
                      <TableCell>
                        <Typography fontWeight={600} variant="body2">
                          {p.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {p.unit}
                          {p.sku ? ` • SKU: ${p.sku}` : ''}
                          {p.hsn_code ? ` • HSN: ${p.hsn_code}` : ''}
                        </Typography>
                      </TableCell>
                      {showTenantColumn && <TableCell>{p.tenant_name}</TableCell>}
                      <TableCell>{p.category || '—'}</TableCell>
                      <TableCell align="right">
                        <Chip
                          size="small"
                          color={Number(p.stock_qty) <= 0 ? 'error' : isLow ? 'warning' : 'success'}
                          label={`${formatQty(p.stock_qty)} ${p.unit}`}
                        />
                      </TableCell>
                      <TableCell align="right">{formatCurrency(p.purchase_price)}</TableCell>
                      <TableCell align="center">
                        <Chip size="small" variant="outlined" color="primary" label={`${Number(p.margin_percent).toFixed(1)}%`} />
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, color: 'primary.main' }}>
                        {formatCurrency(p.selling_price)}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Update Margin / Price">
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<PercentRoundedIcon />}
                            onClick={() => openMarginPopup(p)}
                            sx={{ mr: 0.75 }}
                          >
                            Margin
                          </Button>
                        </Tooltip>
                        <Tooltip title="Adjust Stock">
                          <IconButton size="small" color="primary" onClick={() => openStockPopup(p)}>
                            <InventoryRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Edit Product">
                          <IconButton size="small" onClick={() => openEdit(p)}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete Product">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setDeleteConfirm({ open: true, product: p, loading: false })}
                          >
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
              {isSuperAdmin && !modal.editing && (
                <Grid item xs={12}>
                  <TextField
                    select
                    label="Assign to Yard / Tenant"
                    value={form.tenant_id || ''}
                    onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}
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
              <Grid item xs={12} sm={8}>
                <TextField
                  label="Product Name *"
                  placeholder="e.g., Ultratech Cement 50kg"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  select
                  label="Unit *"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                >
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
                  placeholder="e.g., Cement, Sand, Steel"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="SKU / Code" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Purchase Price (₹) *"
                  type="number"
                  inputProps={{ step: '0.01', min: '0' }}
                  value={form.purchase_price}
                  onChange={(e) => {
                    const cost = e.target.value;
                    setForm({ ...form, purchase_price: cost, selling_price: calcSelling(cost, form.margin_percent) });
                  }}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Margin (%)"
                  type="number"
                  inputProps={{ step: '0.01' }}
                  value={form.margin_percent}
                  onChange={(e) => {
                    const margin = e.target.value;
                    setForm({ ...form, margin_percent: margin, selling_price: calcSelling(form.purchase_price, margin) });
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
                    setForm({ ...form, selling_price: sell, margin_percent: calcMargin(form.purchase_price, sell) });
                  }}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Current Stock Qty"
                  type="number"
                  inputProps={{ step: '0.001', min: '0' }}
                  value={form.stock_qty}
                  onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Low Stock Alert Level"
                  type="number"
                  inputProps={{ step: '0.001', min: '0' }}
                  value={form.low_stock_threshold}
                  onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="HSN Code" value={form.hsn_code} onChange={(e) => setForm({ ...form, hsn_code: e.target.value })} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Default GST (%)"
                  type="number"
                  inputProps={{ step: '0.01', min: '0', max: '100' }}
                  value={form.default_gst_rate}
                  onChange={(e) => setForm({ ...form, default_gst_rate: e.target.value })}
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

      {/* Quick Margin Update Popup */}
      <Dialog open={marginModal.open} onClose={() => setMarginModal({ open: false, product: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveMargin}>
          <DialogTitle sx={{ fontWeight: 700 }}>Update Margin & Price</DialogTitle>
          <DialogContent dividers>
            <Alert severity="info" sx={{ mb: 2 }}>
              <strong>{marginModal.product?.name}</strong> — Change either Margin % or Selling Price and the other updates automatically.
            </Alert>
            <Stack spacing={2}>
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
                    selling_price: calcSelling(cost, marginForm.margin_percent),
                  });
                }}
                required
              />
              <TextField
                label="Margin (%)"
                type="number"
                inputProps={{ step: '0.01' }}
                value={marginForm.margin_percent}
                onChange={(e) => {
                  const margin = e.target.value;
                  setMarginForm({
                    ...marginForm,
                    margin_percent: margin,
                    selling_price: calcSelling(marginForm.purchase_price, margin),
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
                    margin_percent: calcMargin(marginForm.purchase_price, sell),
                  });
                }}
                required
              />
              <Paper variant="outlined" sx={{ p: 1.5, bgcolor: '#F8FAFC' }}>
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

      {/* Quick Stock Adjustment Popup */}
      <Dialog open={stockModal.open} onClose={() => setStockModal({ open: false, product: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleSaveStock}>
          <DialogTitle sx={{ fontWeight: 700 }}>Adjust Stock</DialogTitle>
          <DialogContent dividers>
            <Alert severity="info" sx={{ mb: 2 }}>
              <strong>{stockModal.product?.name}</strong>
              <br />
              Current stock: <strong>{formatQty(stockModal.product?.stock_qty)} {stockModal.product?.unit}</strong>
            </Alert>
            <Stack spacing={2}>
              <TextField
                select
                label="Action"
                value={stockForm.mode}
                onChange={(e) => setStockForm({ ...stockForm, mode: e.target.value })}
              >
                <MenuItem value="ADD">Add Stock (+)</MenuItem>
                <MenuItem value="SUBTRACT">Remove / Damage Stock (-)</MenuItem>
                <MenuItem value="SET">Set Exact Stock Quantity</MenuItem>
              </TextField>
              <TextField
                label="Quantity *"
                type="number"
                inputProps={{ step: '0.001', min: '0' }}
                value={stockForm.quantity}
                onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })}
                required
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setStockModal({ open: false, product: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : 'Update Stock'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Product"
        message={`Delete "${deleteConfirm.product?.name}"? Products used in purchase orders or sales cannot be deleted.`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, product: null, loading: false })}
        onConfirm={handleDelete}
      />
    </Box>
  );
}
