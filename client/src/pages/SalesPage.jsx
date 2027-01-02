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
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import PictureAsPdfRoundedIcon from '@mui/icons-material/PictureAsPdfRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import PersonAddAlt1RoundedIcon from '@mui/icons-material/PersonAddAlt1Rounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import { useNavigate } from 'react-router-dom';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCashCheck } from '../context/CashCheckContext';
import { usePrinter } from '../context/PrinterContext';
import { useToast } from '../context/ToastContext';
import {
  CUSTOMER_TYPE_LABELS,
  formatCurrency,
  formatDate,
  formatQty,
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

const emptyItem = () => ({ product_id: '', quantity: '1', unit_price: '' });

export default function SalesPage() {
  const navigate = useNavigate();
  const { user, tenantParams, selectedTenantId, showTenantColumn, isSuperAdmin, yards } = useAuth();
  const { cashCheckPending, openCashDialog } = useCashCheck();
  const {
    settings: printerSettings,
    settingsLoaded: printerSettingsLoaded,
    agentBaseUrl,
    agentStatus,
    checkHealth: checkAgentHealth,
    printGatePass,
    openAgentGuide,
  } = usePrinter();
  const { showSuccess, showError, showToast } = useToast();

  const [printOnSave, setPrintOnSave] = useState(true);
  const [reprintingId, setReprintingId] = useState(null);

  const copiesCount = Number(printerSettings?.print_config?.copies_count || 2);
  const isBackdatedSale = Boolean(form.sale_date && form.sale_date < todayInput());

  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState(todayInput());
  const [toDate, setToDate] = useState(todayInput());
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tenant_id: '',
    sale_date: todayInput(),
    customer_id: '',
    customer_name: 'Walk-in Customer',
    customer_type: 'WALK_IN',
    customer_phone: '',
    vehicle_number: '',
    transport_vehicle_id: '',
    transport_cost: '',
    transport_payment_status: 'CREDIT',
    transport_paid_amount: '',
    is_gst_applied: false,
    discount_type: 'FLAT',
    discount_value: '0',
    sale_payment_type: 'PAID', // PAID | CREDIT | PARTIAL
    payment_mode: 'CASH',
    paid_amount: '',
    comments: '',
    items: [emptyItem()],
  });

  const [viewModal, setViewModal] = useState({ open: false, data: null, loading: false });
  const [cancelConfirm, setCancelConfirm] = useState({ open: false, sale: null, loading: false });
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, sale: null, loading: false });
  const [printOpen, setPrintOpen] = useState(false);

  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustSaving, setQuickCustSaving] = useState(false);
  const [quickCustForm, setQuickCustForm] = useState({
    name: '',
    customer_type: 'REGISTERED',
    phone: '',
    company_name: '',
    vehicle_number: '',
    address: '',
  });

  const openQuickRegisterCustomer = () => {
    setQuickCustForm({
      name: form.customer_id ? '' : form.customer_name || '',
      customer_type: form.customer_id ? 'REGISTERED' : form.customer_type || 'REGISTERED',
      phone: form.customer_id ? '' : form.customer_phone || '',
      company_name: '',
      vehicle_number: form.vehicle_number || '',
      address: '',
    });
    setQuickCustOpen(true);
  };

  const handleQuickRegisterCustomer = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickCustSaving(true);
    try {
      const { data } = await api.post('/customers', quickCustForm);
      const created = data.customer;
      setCustomers((prev) =>
        [...prev, created].sort((a, b) => String(a.name).localeCompare(String(b.name)))
      );
      setForm((prev) => ({
        ...prev,
        customer_id: String(created.id),
        customer_name: created.name,
        customer_type: created.customer_type,
        customer_phone: created.phone || '',
        vehicle_number: prev.vehicle_number || created.vehicle_number || '',
      }));
      showSuccess(`Customer "${created.name}" registered and selected.`);
      setQuickCustOpen(false);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setQuickCustSaving(false);
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, pRes, cRes, vRes] = await Promise.all([
        api.get('/sales', {
          params: {
            ...tenantParams,
            search: search || undefined,
            paymentStatus: statusFilter || undefined,
            from: fromDate || undefined,
            to: toDate || undefined,
          },
        }),
        api.get('/products', { params: tenantParams }),
        api.get('/customers', { params: tenantParams }),
        api.get('/vehicles', { params: tenantParams }),
      ]);
      setSales(sRes.data.sales || []);
      setProducts(pRes.data.products || []);
      setCustomers(cRes.data.customers || []);
      setVehicles(vRes.data.vehicles || []);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search, statusFilter, fromDate, toDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadAll, 200);
    return () => clearTimeout(timer);
  }, [loadAll]);

  // Check whether the local thermal print agent is running when entering Sales
  useEffect(() => {
    if (printerSettingsLoaded && printerSettings?.require_agent_for_sales) {
      checkAgentHealth();
    }
  }, [printerSettingsLoaded, printerSettings?.agent_host, printerSettings?.agent_port, printerSettings?.require_agent_for_sales]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePrintSaleGatePass = async (saleObj, opts = {}) => {
    const targetId = saleObj?.id;
    if (!targetId && !saleObj?.items) return;
    setReprintingId(targetId || 'new');
    try {
      let fullSale = saleObj;
      if (!Array.isArray(saleObj?.items) || saleObj.items.length === 0) {
        const { data } = await api.get(`/sales/${targetId}`);
        fullSale = data.sale;
      }
      const res = await printGatePass(fullSale, opts);
      const count = res?.copies_printed || (opts.copyLabel ? 1 : copiesCount);
      showSuccess(
        count === 1
          ? `Gate pass (${opts.copyLabel || '1 copy'}) sent to ${printerSettings.printer_name}.`
          : `${count} gate pass copies sent to ${printerSettings.printer_name}.`
      );
    } catch (err) {
      showToast(`Gate pass not printed: ${err.message || 'Check print agent.'}`, 'warning');
    } finally {
      setReprintingId(null);
    }
  };

  const openCreate = () => {
    setForm({
      tenant_id: isSuperAdmin ? (selectedTenantId !== 'all' ? selectedTenantId : yards[0] ? String(yards[0].id) : '') : String(user?.id || ''),
      sale_date: todayInput(),
      customer_id: '',
      customer_name: 'Walk-in Customer',
      customer_type: 'WALK_IN',
      customer_phone: '',
      vehicle_number: '',
      transport_vehicle_id: '',
      transport_cost: '',
      transport_payment_status: 'CREDIT',
      transport_paid_amount: '',
      is_gst_applied: false,
      discount_type: 'FLAT',
      discount_value: '0',
      sale_payment_type: 'PAID',
      payment_mode: 'CASH',
      paid_amount: '',
      comments: '',
      items: [emptyItem()],
    });
    setPrintOnSave(Boolean(printerSettings?.auto_print_on_sale));
    if (printerSettings?.require_agent_for_sales) {
      checkAgentHealth();
    }
    setCreateOpen(true);
  };

  // Active yard for showing exact tenant-based stock quantities in Sales!
  const activeYardId = isSuperAdmin ? Number(form.tenant_id || 0) : Number(user?.id || 0);
  const getYardStock = (prod) => {
    if (!prod || !activeYardId) return 0;
    const match = (prod.stock_by_yard || []).find((s) => Number(s.tenant_id) === activeYardId);
    return match ? Number(match.stock_qty) : 0;
  };

  const handleCustomerPick = (customerId) => {
    if (!customerId) {
      setForm((p) => ({
        ...p,
        customer_id: '',
        customer_name: 'Walk-in Customer',
        customer_type: 'WALK_IN',
        customer_phone: '',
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
        vehicle_number: p.vehicle_number || cust.vehicle_number || '',
      }));
    }
  };

  const handleVehiclePick = (vehicleId) => {
    const tv = vehicles.find((v) => String(v.id) === String(vehicleId));
    setForm((p) => ({
      ...p,
      transport_vehicle_id: vehicleId,
      vehicle_number: tv ? tv.vehicle_number : p.vehicle_number,
      transport_cost: vehicleId ? p.transport_cost : '',
      transport_paid_amount: vehicleId ? p.transport_paid_amount : '',
    }));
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

  // Live billing math (NO GST/tax calculation — GST toggle is info-only!)
  const subtotal = form.items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0),
    0
  );
  const rawDiscVal = Number(form.discount_value || 0);
  const discountAmount = Math.min(
    subtotal,
    form.discount_type === 'PERCENT' ? (subtotal * rawDiscVal) / 100 : rawDiscVal
  );
  const finalAmount = Math.max(0, subtotal - discountAmount);
  const paidAmount =
    form.sale_payment_type === 'CREDIT'
      ? 0
      : form.sale_payment_type === 'PARTIAL'
      ? Math.min(finalAmount, Math.max(0, Number(form.paid_amount || 0)))
      : finalAmount;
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
        transport_vehicle_id: form.transport_vehicle_id || null,
        paid_amount: form.sale_payment_type === 'CREDIT' ? 0 : form.sale_payment_type === 'PARTIAL' ? form.paid_amount : finalAmount,
      };
      const { data } = await api.post('/sales', payload);
      const savedSale = data.sale;
      showSuccess(`Sale ${savedSale.invoice_number} saved!`);
      setCreateOpen(false);
      loadAll();
      openDetails(savedSale);

      if (printOnSave) {
        if (!printerSettings?.printer_name) {
          showToast(
            'Sale saved! No thermal printer selected — configure one in Settings to print gate passes.',
            'warning'
          );
        } else {
          try {
            const printRes = await printGatePass(savedSale);
            const count = printRes?.copies_printed || copiesCount;
            showSuccess(`Gate pass printed (${count} ${count === 1 ? 'copy' : 'copies'}) on ${printerSettings.printer_name}!`);
          } catch (printErr) {
            showToast(
              `Sale saved, but thermal print failed: ${printErr.message || 'Agent unreachable'}. You can reprint from the invoice.`,
              'warning'
            );
          }
        }
      }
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
      showSuccess('Sale cancelled and yard stock restored.');
      setCancelConfirm({ open: false, sale: null, loading: false });
      loadAll();
    } catch (err) {
      showError(getErrorMessage(err));
      setCancelConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const handleDelete = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/sales/${deleteConfirm.sale.id}`);
      showSuccess('Sale deleted.');
      setDeleteConfirm({ open: false, sale: null, loading: false });
      loadAll();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const completedSalesTotal = sales
    .filter((s) => s.status === 'COMPLETED')
    .reduce((sum, s) => sum + Number(s.final_amount), 0);

  return (
    <Box>
      {printerSettings?.require_agent_for_sales && agentStatus === 'offline' && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Button
                color="inherit"
                size="small"
                variant="outlined"
                startIcon={<RefreshRoundedIcon />}
                onClick={() => checkAgentHealth()}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Retry
              </Button>
              <Button
                color="inherit"
                size="small"
                variant="outlined"
                onClick={openAgentGuide}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Setup Guide
              </Button>
              <Button
                color="inherit"
                size="small"
                variant="outlined"
                startIcon={<SettingsRoundedIcon />}
                onClick={() => navigate('/settings')}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Settings
              </Button>
            </Stack>
          }
        >
          <strong>Thermal Print Agent is offline</strong> (<code>{agentBaseUrl}</code>). You can still record sales, or start the agent to auto-print gate passes.
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={6}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL BILLS
            </Typography>
            <Typography variant="h6">{sales.length}</Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              SALES VALUE
            </Typography>
            <Typography variant="h6" color="success.main">
              {formatCurrency(completedSalesTotal)}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Card>
        <TableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search invoice #, customer, phone, or vehicle..."
          hasActiveFilters={Boolean(statusFilter || fromDate !== todayInput() || toDate !== todayInput())}
          onClearFilters={() => {
            setSearch('');
            setStatusFilter('');
            setFromDate(todayInput());
            setToDate(todayInput());
          }}
          onPrint={() => setPrintOpen(true)}
          countLabel={`${sales.length} bill(s)`}
          actions={
            <Stack direction="row" spacing={1} alignItems="center">
              <Tooltip
                title={
                  agentStatus === 'online'
                    ? `Agent Online at ${agentBaseUrl}${printerSettings?.printer_name ? ` — Printer: ${printerSettings.printer_name}` : ''}`
                    : agentStatus === 'offline'
                    ? `Print Agent Offline (${agentBaseUrl}) — Click to retry`
                    : 'Click to check Thermal Print Agent status'
                }
              >
                <Chip
                  size="small"
                  onClick={() => checkAgentHealth()}
                  icon={
                    agentStatus === 'online' ? (
                      <CheckCircleRoundedIcon />
                    ) : agentStatus === 'offline' ? (
                      <ErrorOutlineRoundedIcon />
                    ) : (
                      <PrintRoundedIcon />
                    )
                  }
                  color={agentStatus === 'online' ? 'success' : agentStatus === 'offline' ? 'error' : 'default'}
                  variant={agentStatus === 'online' ? 'filled' : 'outlined'}
                  label={
                    agentStatus === 'online'
                      ? printerSettings?.printer_name
                        ? `Printer Ready`
                        : 'Agent Online'
                      : agentStatus === 'checking'
                      ? 'Checking...'
                      : agentStatus === 'offline'
                      ? 'Agent Offline'
                      : 'Check Printer'
                  }
                  sx={{ cursor: 'pointer', fontWeight: 600 }}
                />
              </Tooltip>
              <Button
                size="small"
                variant="contained"
                startIcon={<AddRoundedIcon />}
                onClick={openCreate}
                sx={{ height: 38, whiteSpace: 'nowrap', borderRadius: '10px' }}
              >
                New Sale Bill
              </Button>
            </Stack>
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
                label="Payment Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                sx={{ width: { xs: '100% !important', sm: '155px !important' } }}
              >
                <MenuItem value="">All</MenuItem>
                <MenuItem value="PAID">Paid</MenuItem>
                <MenuItem value="PARTIAL">Partial</MenuItem>
                <MenuItem value="CREDIT">Credit</MenuItem>
              </TextField>
            </>
          }
        />
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Invoice #</TableCell>
                {showTenantColumn && <TableCell>Yard</TableCell>}
                <TableCell>Customer</TableCell>
                <TableCell>Items</TableCell>
                <TableCell>Transport</TableCell>
                <TableCell>Date</TableCell>
                <TableCell align="center">GST Bill</TableCell>
                <TableCell align="right">Final Price</TableCell>
                <TableCell align="center">Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && sales.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showTenantColumn ? 10 : 9} align="center" sx={{ py: 5 }}>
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
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 190 }}>
                      <Typography variant="body2" noWrap title={s.item_summary || ''}>
                        {s.item_summary || `${s.item_count} item(s)`}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {s.transport_vehicle_id ? (
                        <>
                          <Typography variant="body2">{s.linked_vehicle_number || s.vehicle_number}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatCurrency(s.transport_cost)} ({s.transport_payment_status})
                          </Typography>
                        </>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          {s.vehicle_number || '—'}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{formatDate(s.sale_date)}</TableCell>
                    <TableCell align="center">
                      {s.is_gst_applied ? <Chip label="Yes" size="small" color="info" /> : 'No'}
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
                      {s.status === 'COMPLETED' && (
                        <Tooltip title={`Print Thermal Gate Pass (${copiesCount} ${copiesCount === 1 ? 'copy' : 'copies'})`}>
                          <span>
                            <IconButton
                              size="small"
                              color="primary"
                              disabled={reprintingId === s.id}
                              onClick={() => handlePrintSaleGatePass(s)}
                            >
                              <PrintRoundedIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      )}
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
                          <IconButton size="small" color="warning" onClick={() => setCancelConfirm({ open: true, sale: s, loading: false })}>
                            <CancelRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                      <Tooltip title="Delete Sale">
                        <IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, sale: s, loading: false })}>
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

      {/* New Sale Billing Popup */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="lg" fullWidth>
        <Box component="form" onSubmit={handleSubmit}>
          <DialogTitle sx={{ fontWeight: 700 }}>New Sale Bill</DialogTitle>
          <DialogContent dividers>
            {!isSuperAdmin && cashCheckPending && (
              <Alert
                severity="warning"
                variant="filled"
                sx={{ mb: 2.5 }}
                action={
                  <Button color="inherit" size="small" variant="outlined" onClick={() => openCashDialog(0)} sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Mark Petty Cash Now
                  </Button>
                }
              >
                <strong>Today’s Petty Cash is not marked yet!</strong> Please mark your cash in drawer before completing sales today.
              </Alert>
            )}

            {isSuperAdmin && yards.length === 0 ? (
              <Alert severity="warning">
                Head Office cannot make sales directly. Please create a Yard account first under <strong>Manage Yards</strong>.
              </Alert>
            ) : products.length === 0 ? (
              <Alert severity="warning">
                Please add at least one <strong>Product</strong> before creating a sale.
              </Alert>
            ) : (
              <Grid container spacing={3}>
                {/* Left column */}
                <Grid item xs={12} lg={8}>
                  <Typography variant="subtitle2" color="text.secondary" fontWeight={700} sx={{ mb: 1.5 }}>
                    1. YARD & CUSTOMER DETAILS
                  </Typography>
                  <Grid container spacing={2} sx={{ mb: 2.5 }}>
                    {isSuperAdmin && (
                      <Grid item xs={12} sm={4}>
                        <TextField
                          select
                          label="Select Yard *"
                          value={form.tenant_id}
                          onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}
                          required
                          helperText="Stock checked from this yard"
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
                      <Stack direction="row" spacing={1} alignItems="flex-start">
                        <TextField
                          select
                          label="Saved Customer (Optional)"
                          value={form.customer_id}
                          onChange={(e) => handleCustomerPick(e.target.value)}
                          helperText="Required for Full Credit / Partial bills"
                          sx={{ flex: 1 }}
                        >
                          <MenuItem value="">— Walk-in Customer (One-time) —</MenuItem>
                          {customers.map((c) => (
                            <MenuItem key={c.id} value={String(c.id)}>
                              {c.name} ({CUSTOMER_TYPE_LABELS[c.customer_type]})
                            </MenuItem>
                          ))}
                        </TextField>
                        <Tooltip title="Register New Customer">
                          <IconButton
                            color="primary"
                            onClick={openQuickRegisterCustomer}
                            aria-label="Register new customer"
                            sx={{
                              width: 40,
                              height: 40,
                              flexShrink: 0,
                              border: 1,
                              borderColor: 'primary.main',
                              borderRadius: '10px',
                              bgcolor: 'background.paper',
                            }}
                          >
                            <PersonAddAlt1RoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Grid>
                    <Grid item xs={12} sm={isSuperAdmin ? 4 : 6}>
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
                            label="Customer Type"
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
                  </Grid>

                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                    <Typography variant="subtitle2" color="text.secondary" fontWeight={700}>
                      2. SELECT PRODUCTS & QUANTITY (YARD STOCK SHOWN)
                    </Typography>
                    <Button
                      size="small"
                      startIcon={<AddRoundedIcon />}
                      onClick={() => setForm((p) => ({ ...p, items: [...p.items, emptyItem()] }))}
                    >
                      Add Item
                    </Button>
                  </Stack>

                  <Stack spacing={1.5} sx={{ mb: 2.5 }}>
                    {form.items.map((item, idx) => {
                      const prod = products.find((p) => String(p.id) === String(item.product_id));
                      const available = prod ? getYardStock(prod) : 0;
                      const lineTotal = Number(item.quantity || 0) * Number(item.unit_price || 0);
                      const overStock = prod && Number(item.quantity || 0) > available;
                      return (
                        <Paper
                          key={idx}
                          variant="outlined"
                          sx={{
                            p: 1.5,
                            bgcolor: (theme) =>
                              overStock
                                ? theme.palette.mode === 'dark'
                                  ? 'rgba(248, 113, 113, 0.14)'
                                  : '#FEF2F2'
                                : theme.palette.background.subtle,
                            borderColor: overStock ? 'error.main' : 'divider',
                          }}
                        >
                          <Grid container spacing={1.5} alignItems="center">
                            <Grid item xs={12} sm={5}>
                              <TextField
                                select
                                label="Product *"
                                value={item.product_id}
                                onChange={(e) => handleProductPick(idx, e.target.value)}
                                required
                                sx={{ bgcolor: 'background.paper' }}
                                helperText={
                                  prod
                                    ? `Available in selected yard: ${formatQty(available)} ${prod.unit}`
                                    : ''
                                }
                              >
                                {products.map((p) => {
                                  const qty = getYardStock(p);
                                  return (
                                    <MenuItem key={p.id} value={String(p.id)}>
                                      {p.name} — {formatQty(qty)} {p.unit} available
                                    </MenuItem>
                                  );
                                })}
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
                                helperText={overStock ? `Only ${formatQty(available)} left` : ''}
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

                  {/* Transport Vehicle Section */}
                  <Typography variant="subtitle2" color="text.secondary" fontWeight={700} sx={{ mb: 1.5 }}>
                    3. TRANSPORT VEHICLE & CHARGES (OPTIONAL)
                  </Typography>
                  <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.toolbar', mb: 2 }}>
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={5}>
                        <TextField
                          select
                          label="Linked Transport Vehicle"
                          value={form.transport_vehicle_id}
                          onChange={(e) => handleVehiclePick(e.target.value)}
                          sx={{ bgcolor: 'background.paper' }}
                        >
                          <MenuItem value="">— None / Customer Pickup —</MenuItem>
                          {vehicles.map((v) => (
                            <MenuItem key={v.id} value={String(v.id)}>
                              {v.vehicle_number} {v.driver_name ? `(${v.driver_name})` : ''}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      {form.transport_vehicle_id ? (
                        <>
                          <Grid item xs={6} sm={3.5}>
                            <TextField
                              label="Transport Cost (₹)"
                              type="number"
                              inputProps={{ step: '0.01', min: '0' }}
                              value={form.transport_cost}
                              onChange={(e) => setForm({ ...form, transport_cost: e.target.value })}
                              sx={{ bgcolor: 'background.paper' }}
                            />
                          </Grid>
                          <Grid item xs={6} sm={3.5}>
                            <TextField
                              select
                              label="Payment Status"
                              value={form.transport_payment_status}
                              onChange={(e) => setForm({ ...form, transport_payment_status: e.target.value })}
                              sx={{ bgcolor: 'background.paper' }}
                            >
                              <MenuItem value="CREDIT">Credit (Pay Later)</MenuItem>
                              <MenuItem value="PAID">Paid Now</MenuItem>
                              <MenuItem value="PARTIAL">Partial Paid Now</MenuItem>
                            </TextField>
                          </Grid>
                          {form.transport_payment_status === 'PARTIAL' && (
                            <Grid item xs={12} sm={4}>
                              <TextField
                                label="Transport Paid Now (₹)"
                                type="number"
                                inputProps={{ step: '0.01', min: '0' }}
                                value={form.transport_paid_amount}
                                onChange={(e) => setForm({ ...form, transport_paid_amount: e.target.value })}
                                sx={{ bgcolor: 'background.paper' }}
                              />
                            </Grid>
                          )}
                        </>
                      ) : (
                        <Grid item xs={12} sm={7}>
                          <TextField
                            label="Manual Vehicle # (If customer's own vehicle)"
                            placeholder="e.g., KL-07-CD-9988"
                            value={form.vehicle_number}
                            onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
                            sx={{ bgcolor: 'background.paper' }}
                          />
                        </Grid>
                      )}
                    </Grid>
                  </Paper>

                  <TextField
                    label="Notes / Remarks (Shown on Invoice)"
                    multiline
                    rows={2}
                    value={form.comments}
                    onChange={(e) => setForm({ ...form, comments: e.target.value })}
                  />
                </Grid>

                {/* Right column: Sale Payment Type, Discount, GST Info Toggle, Summary */}
                <Grid item xs={12} lg={4}>
                  <Paper variant="outlined" sx={{ p: 2.5, bgcolor: 'background.subtle' }}>
                    <Typography variant="subtitle2" color="text.secondary" fontWeight={700} sx={{ mb: 2 }}>
                      4. DISCOUNT & PAYMENT
                    </Typography>

                    <Stack spacing={2}>
                      <Grid container spacing={1.5}>
                        <Grid item xs={5}>
                          <TextField
                            select
                            label="Discount Type"
                            value={form.discount_type}
                            onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                            sx={{ bgcolor: 'background.paper' }}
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
                            sx={{ bgcolor: 'background.paper' }}
                          />
                        </Grid>
                      </Grid>

                      <Paper variant="outlined" sx={{ px: 1.5, py: 0.75, bgcolor: 'background.paper' }}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={form.is_gst_applied}
                              onChange={(e) => setForm({ ...form, is_gst_applied: e.target.checked })}
                            />
                          }
                          label={
                            <Box>
                              <Typography variant="body2" fontWeight={600}>
                                Include GST Bill?
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Information only (tax handled outside)
                              </Typography>
                            </Box>
                          }
                        />
                      </Paper>

                      {/* Credit option cleanly OUTSIDE payment mode */}
                      <Box>
                        <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ mb: 0.75, display: 'block' }}>
                          BILL PAYMENT TYPE
                        </Typography>
                        <ToggleButtonGroup
                          fullWidth
                          size="small"
                          exclusive
                          color="primary"
                          value={form.sale_payment_type}
                          onChange={(_, val) => {
                            if (val) setForm((p) => ({ ...p, sale_payment_type: val, paid_amount: '' }));
                          }}
                          sx={{ bgcolor: 'background.paper' }}
                        >
                          <ToggleButton value="PAID">Paid Now</ToggleButton>
                          <ToggleButton value="PARTIAL">Partial</ToggleButton>
                          <ToggleButton value="CREDIT">Full Credit</ToggleButton>
                        </ToggleButtonGroup>
                      </Box>

                      {form.sale_payment_type !== 'CREDIT' && (
                        <TextField
                          select
                          label="Payment Mode"
                          value={form.payment_mode}
                          onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                          sx={{ bgcolor: 'background.paper' }}
                        >
                          {PAYMENT_MODES.map((m) => (
                            <MenuItem key={m} value={m}>
                              {PAYMENT_MODE_LABELS[m]}
                            </MenuItem>
                          ))}
                        </TextField>
                      )}

                      {form.sale_payment_type === 'PARTIAL' && (
                        <TextField
                          label="Amount Paid Now (₹) *"
                          type="number"
                          inputProps={{ step: '0.01', min: '0' }}
                          value={form.paid_amount}
                          onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
                          sx={{ bgcolor: 'background.paper' }}
                          required
                        />
                      )}

                      <Divider />

                      <Stack spacing={0.75}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="body2" color="text.secondary">Subtotal</Typography>
                          <Typography variant="body2" fontWeight={600}>{formatCurrency(subtotal)}</Typography>
                        </Stack>
                        {discountAmount > 0 && (
                          <Stack direction="row" justifyContent="space-between">
                            <Typography variant="body2" color="warning.main">Discount</Typography>
                            <Typography variant="body2" color="warning.main" fontWeight={600}>
                              - {formatCurrency(discountAmount)}
                            </Typography>
                          </Stack>
                        )}
                      </Stack>

                      <Paper sx={{ p: 2, bgcolor: 'background.highlightPanel', color: '#FFFFFF' }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="body2" sx={{ color: '#CBD5E1' }}>FINAL PRICE</Typography>
                          <Typography variant="h5" sx={{ color: '#FBBF24' }}>{formatCurrency(finalAmount)}</Typography>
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

                      <Paper
                        variant="outlined"
                        sx={{
                          px: 1.5,
                          py: 1,
                          bgcolor: printOnSave ? 'background.paper' : 'action.hover',
                          borderColor: printOnSave && agentStatus === 'offline' ? 'warning.main' : 'divider',
                        }}
                      >
                        <FormControlLabel
                          control={
                            <Switch
                              checked={printOnSave}
                              onChange={(e) => setPrintOnSave(e.target.checked)}
                              color="primary"
                            />
                          }
                          label={
                            <Box>
                              <Typography variant="body2" fontWeight={700}>
                                Print Gate Pass ({copiesCount === 2 ? '2 Copies' : '1 Copy'})
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {printOnSave
                                  ? copiesCount === 2
                                    ? 'Prints Operator Copy + Driver Reference Copy'
                                    : 'Prints 1 gate pass copy'
                                  : 'Skipped (e.g., previous-day or office-only entry)'}
                              </Typography>
                            </Box>
                          }
                        />
                        {isBackdatedSale && printOnSave && (
                          <Alert severity="info" sx={{ mt: 1, py: 0, fontSize: '0.75rem' }}>
                            Previous-day sale date selected — uncheck if no gate pass is needed.
                          </Alert>
                        )}
                        {printOnSave && agentStatus === 'offline' && (
                          <Alert severity="warning" sx={{ mt: 1, py: 0, fontSize: '0.75rem' }}>
                            Print agent is offline. Sale will still save; you can reprint later.
                          </Alert>
                        )}
                        {printOnSave && !printerSettings?.printer_name && (
                          <Alert severity="warning" sx={{ mt: 1, py: 0, fontSize: '0.75rem' }}>
                            No printer selected yet. Configure one in Settings → Thermal Printer.
                          </Alert>
                        )}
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
              disabled={
                saving ||
                products.length === 0 ||
                (isSuperAdmin && yards.length === 0) ||
                (balanceAmount > 0 && !form.customer_id)
              }
            >
              {saving ? 'Saving Bill...' : 'Complete Sale & Save'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* View Invoice Popup */}
      <Dialog open={viewModal.open} onClose={() => setViewModal({ open: false, data: null, loading: false })} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6">Invoice {viewModal.data?.invoice_number || ''}</Typography>
            <Typography variant="body2" color="text.secondary">
              {viewModal.data?.tenant_name}
              {viewModal.data?.is_gst_applied ? ' • GST Bill Requested (Info Only)' : ''}
            </Typography>
          </Box>
          {viewModal.data && (
            <Stack direction="row" spacing={1} flexWrap="wrap" justifyContent="flex-end">
              <Button
                variant="outlined"
                color="primary"
                startIcon={<PrintRoundedIcon />}
                disabled={reprintingId === viewModal.data.id}
                onClick={() => handlePrintSaleGatePass(viewModal.data)}
              >
                {reprintingId === viewModal.data.id
                  ? 'Printing...'
                  : `Gate Pass (${copiesCount === 2 ? '2 Copies' : '1 Copy'})`}
              </Button>
              <Button variant="contained" color="secondary" startIcon={<PictureAsPdfRoundedIcon />} onClick={() => openPdf(viewModal.data.id)}>
                Print / Open PDF
              </Button>
            </Stack>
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
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>CUSTOMER</Typography>
                    <Typography variant="subtitle1" fontWeight={700}>{viewModal.data.customer_name}</Typography>
                    <Typography variant="body2">{CUSTOMER_TYPE_LABELS[viewModal.data.customer_type]}</Typography>
                    {viewModal.data.customer_phone && <Typography variant="body2">{viewModal.data.customer_phone}</Typography>}
                  </Paper>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>PAYMENT & TRANSPORT</Typography>
                    <Typography variant="body2"><strong>Date:</strong> {formatDate(viewModal.data.sale_date)}</Typography>
                    <Typography variant="body2">
                      <strong>Vehicle:</strong> {viewModal.data.vehicle_number || '—'}
                      {viewModal.data.transport_driver_name ? ` (${viewModal.data.transport_driver_name})` : ''}
                    </Typography>
                    {Number(viewModal.data.transport_cost) > 0 && (
                      <Typography variant="body2">
                        <strong>Transport Cost:</strong> {formatCurrency(viewModal.data.transport_cost)} ({viewModal.data.transport_payment_status})
                      </Typography>
                    )}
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
                      <TableCell align="right">{formatQty(item.quantity)} {item.unit}</TableCell>
                      <TableCell align="right">{formatCurrency(item.unit_price)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(item.line_total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <Paper variant="outlined" sx={{ p: 2, alignSelf: 'flex-end', minWidth: 260 }}>
                <Stack spacing={0.5}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2">Subtotal</Typography>
                    <Typography variant="body2">{formatCurrency(viewModal.data.subtotal)}</Typography>
                  </Stack>
                  {Number(viewModal.data.discount_amount) > 0 && (
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2" color="warning.main">Discount</Typography>
                      <Typography variant="body2" color="warning.main">- {formatCurrency(viewModal.data.discount_amount)}</Typography>
                    </Stack>
                  )}
                  <Divider sx={{ my: 0.75 }} />
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="subtitle1" fontWeight={700}>Grand Total</Typography>
                    <Typography variant="subtitle1" fontWeight={700} color="primary.main">
                      {formatCurrency(viewModal.data.final_amount)}
                    </Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="success.main">Paid Now</Typography>
                    <Typography variant="body2" color="success.main" fontWeight={600}>
                      {formatCurrency(viewModal.data.paid_amount)}
                    </Typography>
                  </Stack>
                  {Number(viewModal.data.balance_amount) > 0 && (
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2" color="error.main" fontWeight={700}>Balance / Credit</Typography>
                      <Typography variant="body2" color="error.main" fontWeight={700}>
                        {formatCurrency(viewModal.data.balance_amount)}
                      </Typography>
                    </Stack>
                  )}
                </Stack>
              </Paper>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Box>
            {viewModal.data && copiesCount >= 2 && (
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="text"
                  startIcon={<PrintRoundedIcon fontSize="small" />}
                  disabled={reprintingId === viewModal.data.id}
                  onClick={() =>
                    handlePrintSaleGatePass(viewModal.data, {
                      copyLabel: printerSettings?.print_config?.copy_1_label || 'OPERATOR COPY (LOADING)',
                    })
                  }
                >
                  Operator Copy Only
                </Button>
                <Button
                  size="small"
                  variant="text"
                  startIcon={<PrintRoundedIcon fontSize="small" />}
                  disabled={reprintingId === viewModal.data.id}
                  onClick={() =>
                    handlePrintSaleGatePass(viewModal.data, {
                      copyLabel: printerSettings?.print_config?.copy_2_label || 'DRIVER COPY (REFERENCE)',
                    })
                  }
                >
                  Driver Copy Only
                </Button>
              </Stack>
            )}
          </Box>
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setViewModal({ open: false, data: null, loading: false })} variant="outlined" color="inherit">
              Close
            </Button>
            {viewModal.data && (
              <Button variant="contained" color="secondary" startIcon={<PictureAsPdfRoundedIcon />} onClick={() => openPdf(viewModal.data.id)}>
                Open PDF Invoice
              </Button>
            )}
          </Stack>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={cancelConfirm.open}
        title="Cancel Sale Invoice"
        message={`Cancel invoice "${cancelConfirm.sale?.invoice_number}"? Sold quantities will be restored to yard stock.`}
        confirmLabel="Cancel Sale"
        confirmColor="warning"
        loading={cancelConfirm.loading}
        onClose={() => setCancelConfirm({ open: false, sale: null, loading: false })}
        onConfirm={handleCancel}
      />

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Sale Invoice"
        message={`Soft delete invoice "${deleteConfirm.sale?.invoice_number}"?`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, sale: null, loading: false })}
        onConfirm={handleDelete}
      />

      {/* Quick Register Customer Dialog (inline from Sales screen) */}
      <Dialog open={quickCustOpen} onClose={() => setQuickCustOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleQuickRegisterCustomer}>
          <DialogTitle sx={{ fontWeight: 700 }}>Register New Customer</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <TextField
                label="Customer Name *"
                placeholder="e.g., ABC Constructions, Rajan"
                value={quickCustForm.name}
                onChange={(e) => setQuickCustForm({ ...quickCustForm, name: e.target.value })}
                autoFocus
                required
              />
              <TextField
                select
                label="Customer Type"
                value={quickCustForm.customer_type}
                onChange={(e) => setQuickCustForm({ ...quickCustForm, customer_type: e.target.value })}
              >
                {Object.entries(CUSTOMER_TYPE_LABELS).map(([k, v]) => (
                  <MenuItem key={k} value={k}>
                    {v}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Phone Number"
                value={quickCustForm.phone}
                onChange={(e) => setQuickCustForm({ ...quickCustForm, phone: e.target.value })}
              />
              {quickCustForm.customer_type === 'REGISTERED' && (
                <TextField
                  label="Company Name"
                  value={quickCustForm.company_name}
                  onChange={(e) => setQuickCustForm({ ...quickCustForm, company_name: e.target.value })}
                />
              )}
              <TextField
                label="Vehicle Number (optional)"
                value={quickCustForm.vehicle_number}
                onChange={(e) => setQuickCustForm({ ...quickCustForm, vehicle_number: e.target.value })}
              />
              <TextField
                label="Address (optional)"
                multiline
                rows={2}
                value={quickCustForm.address}
                onChange={(e) => setQuickCustForm({ ...quickCustForm, address: e.target.value })}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setQuickCustOpen(false)} color="inherit" variant="outlined" disabled={quickCustSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" startIcon={<PersonAddAlt1RoundedIcon />} disabled={quickCustSaving}>
              {quickCustSaving ? 'Saving...' : 'Save & Select'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <PrintReportDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print Sales Report"
        endpoint="/api/reports/sales/pdf"
        showDateRange
        initialFilters={{
          search,
          from: fromDate,
          to: toDate,
          customerId: '',
          productId: '',
          vehicleId: '',
          paymentStatus: statusFilter,
          gstBill: '',
        }}
        fields={[
          {
            name: 'customerId',
            label: 'Customer',
            type: 'select',
            options: [
              { value: '', label: 'All Customers' },
              ...customers.map((c) => ({ value: String(c.id), label: c.name })),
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
            name: 'paymentStatus',
            label: 'Payment Status',
            type: 'select',
            options: [
              { value: '', label: 'All Statuses' },
              { value: 'PAID', label: 'Paid Only' },
              { value: 'PARTIAL', label: 'Partial Only' },
              { value: 'CREDIT', label: 'Full Credit Only' },
            ],
          },
          {
            name: 'gstBill',
            label: 'GST Bill Requested',
            type: 'select',
            fullWidth: true,
            options: [
              { value: '', label: 'All Bills' },
              { value: 'YES', label: 'Yes (GST Bill)' },
              { value: 'NO', label: 'No (Regular Bill)' },
            ],
          },
        ]}
      />
    </Box>
  );
}
