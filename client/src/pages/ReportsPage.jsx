import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Divider,
  Grid,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import DirectionsCarFilledRoundedIcon from '@mui/icons-material/DirectionsCarFilledRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import PictureAsPdfRoundedIcon from '@mui/icons-material/PictureAsPdfRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ACCOUNTING_CATEGORIES,
  CUSTOMER_TYPE_LABELS,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
} from '../utils/format';
import PageHeader from '../components/PageHeader';

function iso(d) {
  return d.toISOString().slice(0, 10);
}

function getPresetRange(preset) {
  const now = new Date();
  if (preset === 'today') {
    const t = iso(now);
    return { from: t, to: t };
  }
  if (preset === 'yesterday') {
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    const s = iso(y);
    return { from: s, to: s };
  }
  if (preset === 'week') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { from: iso(start), to: iso(now) };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: iso(start), to: iso(now) };
  }
  if (preset === 'last30') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return { from: iso(start), to: iso(now) };
  }
  return { from: '', to: '' };
}

const REPORT_CATALOG = [
  {
    id: 'sales',
    group: 'Sales & Profit',
    title: 'Sales & Billing',
    description: 'All retail invoices with items, GST bill flag, paid, credit balance, and transport cost.',
    endpoint: '/api/reports/sales/pdf',
    icon: <PointOfSaleRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: true,
    filters: ['customerId', 'productId', 'vehicleId', 'paymentStatus', 'gstBill'],
  },
  {
    id: 'profit',
    group: 'Sales & Profit',
    title: 'Profit & Margin Report',
    description: 'Line-by-line historical cost, selling price, margin snapshot, revenue, and gross profit.',
    endpoint: '/api/reports/profit/pdf',
    icon: <TrendingUpRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: true,
    filters: ['customerId', 'productId', 'vehicleId', 'paymentStatus', 'gstBill'],
  },
  {
    id: 'daily_summary',
    group: 'Sales & Profit',
    title: 'Daily Business Summary',
    description: 'Day-by-day summary of sales, profit, collections, credit, purchases, payouts, and expenses.',
    endpoint: '/api/reports/daily-summary/pdf',
    icon: <CalendarMonthRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: false,
    filters: [],
  },
  {
    id: 'purchases',
    group: 'Purchases & Stock',
    title: 'Purchase Orders',
    description: 'Wholesale supplier orders with items, vehicle details, order status, and totals.',
    endpoint: '/api/reports/purchases/pdf',
    icon: <ReceiptLongRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: true,
    filters: ['vendorId', 'productId', 'poStatus'],
  },
  {
    id: 'products',
    group: 'Purchases & Stock',
    title: 'Products & Stock',
    description: 'Current yard stock quantities, cost price, margin, selling price, and total stock valuation.',
    endpoint: '/api/reports/products/pdf',
    icon: <Inventory2RoundedIcon fontSize="small" />,
    showDate: false,
    showSearch: true,
    filters: ['productId', 'category', 'stock'],
  },
  {
    id: 'payments',
    group: 'Accounts & Parties',
    title: 'All Payments & Settlements',
    description: 'Combined cash/UPI/bank flow across vendor payouts (with write-offs), customer settlements, and vehicle payouts.',
    endpoint: '/api/reports/payments/pdf',
    icon: <PaymentsRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: true,
    filters: ['partyType', 'paymentMode', 'vendorId', 'customerId', 'vehicleId'],
  },
  {
    id: 'vendors',
    group: 'Accounts & Parties',
    title: 'Vendors & Balances',
    description: 'Supplier directory with purchased total, paid total, write-off discounts, and balance due.',
    endpoint: '/api/reports/vendors/pdf',
    icon: <LocalShippingRoundedIcon fontSize="small" />,
    showDate: false,
    showSearch: true,
    filters: ['vendorId', 'balance'],
  },
  {
    id: 'customers',
    group: 'Accounts & Parties',
    title: 'Customers & Credit',
    description: 'Customer list with billed total, payments received, and pending credit balances.',
    endpoint: '/api/reports/customers/pdf',
    icon: <PeopleAltRoundedIcon fontSize="small" />,
    showDate: false,
    showSearch: true,
    filters: ['customerId', 'customerType', 'balance'],
  },
  {
    id: 'vehicles',
    group: 'Accounts & Parties',
    title: 'Transport Vehicles',
    description: 'Linked vehicles and drivers with total trips, transport earned, payouts, and balance due.',
    endpoint: '/api/reports/vehicles/pdf',
    icon: <DirectionsCarFilledRoundedIcon fontSize="small" />,
    showDate: false,
    showSearch: true,
    filters: ['vehicleId', 'balance'],
  },
  {
    id: 'daybook',
    group: 'Accounts & Parties',
    title: 'Integrated Day Book (Audit)',
    description: 'Complete Tally-style Pay-In / Pay-Out trail across Sales, Purchases, Settlements, Payouts, Petty Cash & Contra.',
    endpoint: '/api/reports/daybook/pdf',
    icon: <AccountBalanceWalletRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: true,
    filters: ['paymentMode'],
  },
  {
    id: 'journal',
    group: 'Accounts & Parties',
    title: 'Journal Register (Dr / Cr)',
    description: 'Double-entry journal lines for every transaction with trial balance verification.',
    endpoint: '/api/reports/journal/pdf',
    icon: <AccountBalanceWalletRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: false,
    filters: [],
  },
  {
    id: 'pnl',
    group: 'Sales & Profit',
    title: 'Profit & Loss Statement',
    description: 'Formal P&L audit summary: Revenue, COGS, Gross Profit, Transport, Operating Expenses, Write-offs & Net Profit.',
    endpoint: '/api/reports/pnl/pdf',
    icon: <TrendingUpRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: false,
    filters: [],
  },
  {
    id: 'accounting',
    group: 'Accounts & Parties',
    title: 'Manual Daybook Vouchers',
    description: 'Daily debit and credit entries (food, donations, fuel, wages, other custom categories).',
    endpoint: '/api/reports/accounting/pdf',
    icon: <AccountBalanceWalletRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: true,
    filters: ['entryType', 'accountingCategory', 'paymentMode', 'partyName'],
  },
  {
    id: 'staff_wages',
    group: 'Accounts & Parties',
    title: 'Staff Wages & Balances',
    description: 'Staff list across Head Office & yards with wage schemes, earned wages, payouts (HO + Yard), and pending/extra balance.',
    endpoint: '/api/reports/staff/pdf',
    icon: <BadgeRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: true,
    filters: [],
  },
  {
    id: 'staff_attendance',
    group: 'Accounts & Parties',
    title: 'Staff Attendance Summary',
    description: 'Date-range attendance totals (Present, Half Day, Paid Leave, Absent) and total earned wages per staff.',
    endpoint: '/api/reports/staff/attendance/pdf',
    icon: <BadgeRoundedIcon fontSize="small" />,
    showDate: true,
    showSearch: false,
    filters: [],
  },
];

const GROUPS = ['Sales & Profit', 'Purchases & Stock', 'Accounts & Parties'];

const emptyFilters = {
  from: '',
  to: '',
  search: '',
  vendorId: '',
  customerId: '',
  productId: '',
  vehicleId: '',
  category: '',
  paymentStatus: '',
  poStatus: '',
  gstBill: '',
  stock: '',
  balance: '',
  customerType: '',
  partyType: 'ALL',
  entryType: '',
  paymentMode: '',
  partyName: '',
};

export default function ReportsPage() {
  const { isSuperAdmin, yards, selectedTenantId } = useAuth();
  const { showError } = useToast();

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));
  const filterPanelRef = useRef(null);

  const [selectedId, setSelectedId] = useState('sales');
  const [tenantId, setTenantId] = useState(selectedTenantId || 'all');
  const [filters, setFilters] = useState({ ...emptyFilters, ...getPresetRange('month') });

  const [vendors, setVendors] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [vehicles, setVehicles] = useState([]);

  useEffect(() => {
    setTenantId(selectedTenantId || 'all');
  }, [selectedTenantId]);

  useEffect(() => {
    Promise.all([
      api.get('/vendors'),
      api.get('/customers'),
      api.get('/products'),
      api.get('/vehicles'),
    ])
      .then(([v, c, p, tv]) => {
        setVendors(v.data.vendors || []);
        setCustomers(c.data.customers || []);
        setProducts(p.data.products || []);
        setVehicles(tv.data.vehicles || []);
      })
      .catch((err) => showError(getErrorMessage(err, 'Failed to load filter options.')));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const report = REPORT_CATALOG.find((r) => r.id === selectedId) || REPORT_CATALOG[0];
  const productCategories = [...new Set(products.map((p) => p.category).filter(Boolean))];

  const update = (key, val) => setFilters((prev) => ({ ...prev, [key]: val }));

  const handleReset = () => {
    setFilters({ ...emptyFilters });
    setTenantId(selectedTenantId || 'all');
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (isSuperAdmin && tenantId && tenantId !== 'all') params.set('tenantId', tenantId);
    if (report.showDate) {
      if (filters.from) params.set('from', filters.from);
      if (filters.to) params.set('to', filters.to);
    }
    if (report.showSearch && filters.search) params.set('search', filters.search);

    const setIf = (param, val) => {
      if (val !== undefined && val !== null && val !== '') params.set(param, String(val));
    };

    if (report.filters.includes('vendorId')) setIf('vendorId', filters.vendorId);
    if (report.filters.includes('customerId')) setIf('customerId', filters.customerId);
    if (report.filters.includes('productId')) setIf('productId', filters.productId);
    if (report.filters.includes('vehicleId')) setIf('vehicleId', filters.vehicleId);
    if (report.filters.includes('category')) setIf('category', filters.category);
    if (report.filters.includes('accountingCategory')) setIf('category', filters.category);
    if (report.filters.includes('paymentStatus')) setIf('paymentStatus', filters.paymentStatus);
    if (report.filters.includes('poStatus')) setIf('status', filters.poStatus);
    if (report.filters.includes('gstBill')) setIf('gstBill', filters.gstBill);
    if (report.filters.includes('stock')) setIf('stock', filters.stock);
    if (report.filters.includes('balance')) setIf('balance', filters.balance);
    if (report.filters.includes('customerType')) setIf('type', filters.customerType);
    if (report.filters.includes('entryType')) setIf('type', filters.entryType);
    if (report.filters.includes('partyType')) setIf('partyType', filters.partyType);
    if (report.filters.includes('paymentMode')) setIf('paymentMode', filters.paymentMode);
    if (report.filters.includes('partyName')) setIf('partyName', filters.partyName);

    const qs = params.toString();
    window.open(qs ? `${report.endpoint}?${qs}` : report.endpoint, '_blank', 'noopener,noreferrer');
  };

  const hasFilter = (key) => report.filters.includes(key);

  return (
    <Box>
      <PageHeader
        title="Reports Center"
        subtitle="Generate clean, printable PDF reports for every module with flexible date, yard, and entity filters."
      />

      <Grid container spacing={2.5} alignItems="flex-start">
        {/* Left: Report Catalog */}
        <Grid item xs={12} lg={5}>
          <Card sx={{ p: 2 }}>
            <Stack spacing={2.5}>
              {GROUPS.map((group) => (
                <Box key={group}>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    fontWeight={700}
                    sx={{ px: 1, mb: 1, display: 'block', letterSpacing: '0.05em', textTransform: 'uppercase' }}
                  >
                    {group}
                  </Typography>
                  <Stack spacing={0.75}>
                    {REPORT_CATALOG.filter((r) => r.group === group).map((r) => {
                      const active = r.id === selectedId;
                      return (
                        <Card
                          key={r.id}
                          variant="outlined"
                          sx={{
                            borderColor: active ? 'primary.main' : 'divider',
                            bgcolor: active ? 'background.subtle' : 'background.paper',
                          }}
                        >
                          <CardActionArea
                            onClick={() => {
                              setSelectedId(r.id);
                              if (isMobile) {
                                setTimeout(() => {
                                  filterPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }, 60);
                              }
                            }}
                            sx={{ px: 1.75, py: 1.25 }}
                          >
                            <Stack direction="row" spacing={1.5} alignItems="center">
                              <Box
                                sx={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: 2,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  bgcolor: active ? 'primary.main' : 'background.badge',
                                  color: active ? 'primary.contrastText' : 'text.secondary',
                                  flexShrink: 0,
                                }}
                              >
                                {r.icon}
                              </Box>
                              <Box sx={{ minWidth: 0 }}>
                                <Typography variant="body2" fontWeight={700} color={active ? 'primary.main' : 'text.primary'}>
                                  {r.title}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                                  {r.description}
                                </Typography>
                              </Box>
                            </Stack>
                          </CardActionArea>
                        </Card>
                      );
                    })}
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Card>
        </Grid>

        {/* Right: Filter & Generate Panel */}
        <Grid item xs={12} lg={7} ref={filterPanelRef} sx={{ scrollMarginTop: 84 }}>
          <Card component="form" onSubmit={handleGenerate}>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 0.75 }}>
                <PictureAsPdfRoundedIcon color="secondary" />
                <Typography variant="h6">{report.title}</Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                {report.description}
              </Typography>
              <Divider sx={{ mb: 2.5 }} />

              <Grid container spacing={2}>
                {isSuperAdmin && (
                  <Grid item xs={12}>
                    <TextField
                      select
                      label="Yard / Scope"
                      value={tenantId}
                      onChange={(e) => setTenantId(e.target.value)}
                    >
                      <MenuItem value="all">All Yards (Consolidated)</MenuItem>
                      {yards.map((y) => (
                        <MenuItem key={y.id} value={String(y.id)}>
                          {y.business_name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {report.showDate && (
                  <>
                    <Grid item xs={12}>
                      <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>
                        QUICK DATE RANGE
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {[
                          { id: 'today', label: 'Today' },
                          { id: 'yesterday', label: 'Yesterday' },
                          { id: 'week', label: 'Last 7 Days' },
                          { id: 'month', label: 'This Month' },
                          { id: 'last30', label: 'Last 30 Days' },
                          { id: 'all', label: 'All Time' },
                        ].map((p) => (
                          <Chip
                            key={p.id}
                            label={p.label}
                            size="small"
                            clickable
                            variant="outlined"
                            onClick={() => setFilters((prev) => ({ ...prev, ...getPresetRange(p.id) }))}
                          />
                        ))}
                      </Stack>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="From Date"
                        type="date"
                        value={filters.from}
                        onChange={(e) => update('from', e.target.value)}
                        InputLabelProps={{ shrink: true }}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="To Date"
                        type="date"
                        value={filters.to}
                        onChange={(e) => update('to', e.target.value)}
                        InputLabelProps={{ shrink: true }}
                      />
                    </Grid>
                  </>
                )}

                {hasFilter('partyType') && (
                  <Grid item xs={12} sm={6}>
                    <TextField
                      select
                      label="Payment Type"
                      value={filters.partyType}
                      onChange={(e) => update('partyType', e.target.value)}
                    >
                      <MenuItem value="ALL">All Payments & Settlements</MenuItem>
                      <MenuItem value="VENDOR">Vendor Payouts Only</MenuItem>
                      <MenuItem value="CUSTOMER">Customer Settlements Only</MenuItem>
                      <MenuItem value="VEHICLE">Vehicle Transport Payouts Only</MenuItem>
                    </TextField>
                  </Grid>
                )}

                {hasFilter('vendorId') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Vendor" value={filters.vendorId} onChange={(e) => update('vendorId', e.target.value)}>
                      <MenuItem value="">All Vendors</MenuItem>
                      {vendors.map((v) => (
                        <MenuItem key={v.id} value={String(v.id)}>
                          {v.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('customerId') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Customer" value={filters.customerId} onChange={(e) => update('customerId', e.target.value)}>
                      <MenuItem value="">All Customers</MenuItem>
                      {customers.map((c) => (
                        <MenuItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('productId') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Product" value={filters.productId} onChange={(e) => update('productId', e.target.value)}>
                      <MenuItem value="">All Products</MenuItem>
                      {products.map((p) => (
                        <MenuItem key={p.id} value={String(p.id)}>
                          {p.name} ({p.unit})
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('vehicleId') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Transport Vehicle" value={filters.vehicleId} onChange={(e) => update('vehicleId', e.target.value)}>
                      <MenuItem value="">All Vehicles</MenuItem>
                      {vehicles.map((v) => (
                        <MenuItem key={v.id} value={String(v.id)}>
                          {v.driver_name ? `${v.vehicle_number} (${v.driver_name})` : v.vehicle_number}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('category') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Product Category" value={filters.category} onChange={(e) => update('category', e.target.value)}>
                      <MenuItem value="">All Categories</MenuItem>
                      {productCategories.map((cat) => (
                        <MenuItem key={cat} value={cat}>
                          {cat}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('accountingCategory') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Expense / Income Category" value={filters.category} onChange={(e) => update('category', e.target.value)}>
                      <MenuItem value="">All Categories</MenuItem>
                      {ACCOUNTING_CATEGORIES.map((cat) => (
                        <MenuItem key={cat} value={cat}>
                          {cat}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('entryType') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Entry Type" value={filters.entryType} onChange={(e) => update('entryType', e.target.value)}>
                      <MenuItem value="">All (Debit & Credit)</MenuItem>
                      <MenuItem value="DEBIT">Debit (Money Out)</MenuItem>
                      <MenuItem value="CREDIT">Credit (Money In)</MenuItem>
                    </TextField>
                  </Grid>
                )}

                {hasFilter('paymentMode') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Payment Mode" value={filters.paymentMode} onChange={(e) => update('paymentMode', e.target.value)}>
                      <MenuItem value="">All Modes</MenuItem>
                      {PAYMENT_MODES.map((m) => (
                        <MenuItem key={m} value={m}>
                          {PAYMENT_MODE_LABELS[m]}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('paymentStatus') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Payment Status" value={filters.paymentStatus} onChange={(e) => update('paymentStatus', e.target.value)}>
                      <MenuItem value="">All Statuses</MenuItem>
                      <MenuItem value="PAID">Paid Only</MenuItem>
                      <MenuItem value="PARTIAL">Partial Only</MenuItem>
                      <MenuItem value="CREDIT">Full Credit Only</MenuItem>
                    </TextField>
                  </Grid>
                )}

                {hasFilter('poStatus') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Order Status" value={filters.poStatus} onChange={(e) => update('poStatus', e.target.value)}>
                      <MenuItem value="">All Statuses</MenuItem>
                      <MenuItem value="RECEIVED">Received Only</MenuItem>
                      <MenuItem value="CANCELLED">Cancelled Only</MenuItem>
                    </TextField>
                  </Grid>
                )}

                {hasFilter('gstBill') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="GST Bill Requested" value={filters.gstBill} onChange={(e) => update('gstBill', e.target.value)}>
                      <MenuItem value="">All Bills</MenuItem>
                      <MenuItem value="YES">Yes (GST Bill)</MenuItem>
                      <MenuItem value="NO">No (Regular Bill)</MenuItem>
                    </TextField>
                  </Grid>
                )}

                {hasFilter('stock') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Stock Status" value={filters.stock} onChange={(e) => update('stock', e.target.value)}>
                      <MenuItem value="">All Products</MenuItem>
                      <MenuItem value="LOW">Low Stock Only</MenuItem>
                      <MenuItem value="OUT">Out of Stock Only</MenuItem>
                    </TextField>
                  </Grid>
                )}

                {hasFilter('customerType') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Customer Type" value={filters.customerType} onChange={(e) => update('customerType', e.target.value)}>
                      <MenuItem value="">All Types</MenuItem>
                      {Object.entries(CUSTOMER_TYPE_LABELS).map(([k, v]) => (
                        <MenuItem key={k} value={k}>
                          {v}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                )}

                {hasFilter('balance') && (
                  <Grid item xs={12} sm={6}>
                    <TextField select label="Balance Filter" value={filters.balance} onChange={(e) => update('balance', e.target.value)}>
                      <MenuItem value="">All Records</MenuItem>
                      <MenuItem value="DUE">Pending Balance Due Only</MenuItem>
                      <MenuItem value="SETTLED">Settled / Zero Due Only</MenuItem>
                    </TextField>
                  </Grid>
                )}

                {hasFilter('partyName') && (
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Paid To / Received From"
                      placeholder="Filter by party or shop name"
                      value={filters.partyName}
                      onChange={(e) => update('partyName', e.target.value)}
                    />
                  </Grid>
                )}

                {report.showSearch && (
                  <Grid item xs={12}>
                    <TextField
                      label="Search Keyword (Optional)"
                      placeholder="Filter by invoice #, name, vehicle #, notes..."
                      value={filters.search}
                      onChange={(e) => update('search', e.target.value)}
                    />
                  </Grid>
                )}
              </Grid>

              <Paper variant="outlined" sx={{ p: 2, mt: 3, bgcolor: 'background.subtle' }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={1.5}>
                  <Button variant="outlined" color="inherit" startIcon={<RestartAltRoundedIcon />} onClick={handleReset}>
                    Reset Filters
                  </Button>
                  <Button type="submit" variant="contained" color="secondary" size="large" startIcon={<PictureAsPdfRoundedIcon />}>
                    Generate Printable PDF
                  </Button>
                </Stack>
              </Paper>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
