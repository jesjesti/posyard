import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Grid,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import DirectionsCarFilledRoundedIcon from '@mui/icons-material/DirectionsCarFilledRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import CreditCardOffRoundedIcon from '@mui/icons-material/CreditCardOffRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatQty } from '../utils/format';
import PageHeader from '../components/PageHeader';
import StatusChip from '../components/StatusChip';

function StatCard({ label, value, helper, icon, accent, onClick }) {
  return (
    <Card
      sx={{
        height: '100%',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
        '&:hover': onClick ? { transform: 'translateY(-2px)', borderColor: 'primary.main' } : undefined,
      }}
    >
      <CardActionArea onClick={onClick} sx={{ height: '100%' }} disabled={!onClick}>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
            <Box>
              <Typography variant="body2" color="text.secondary" fontWeight={600}>
                {label}
              </Typography>
              <Typography variant="h5" sx={{ mt: 0.75, color: 'text.primary' }}>
                {value}
              </Typography>
              {helper && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                  {helper}
                </Typography>
              )}
            </Box>
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2.5,
                bgcolor: accent.bg,
                color: accent.fg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {icon}
            </Box>
          </Stack>
          {onClick && (
            <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 1.5, color: 'primary.main' }}>
              <Typography variant="caption" fontWeight={700}>
                Open section
              </Typography>
              <ArrowForwardRoundedIcon sx={{ fontSize: 14 }} />
            </Stack>
          )}
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

const QUICK_LINKS = [
  { label: 'Sales & Billing', path: '/sales', icon: <PointOfSaleRoundedIcon fontSize="small" /> },
  { label: 'Products & Stock', path: '/products', icon: <Inventory2RoundedIcon fontSize="small" /> },
  { label: 'Purchase Orders', path: '/purchases', icon: <ReceiptLongRoundedIcon fontSize="small" /> },
  { label: 'Transport Vehicles', path: '/vehicles', icon: <DirectionsCarFilledRoundedIcon fontSize="small" /> },
  { label: 'Vendors', path: '/vendors', icon: <LocalShippingRoundedIcon fontSize="small" /> },
  { label: 'Customers', path: '/customers', icon: <PeopleAltRoundedIcon fontSize="small" /> },
  { label: 'Accounting', path: '/accounting', icon: <AccountBalanceWalletRoundedIcon fontSize="small" /> },
];

export default function DashboardPage() {
  const { user, tenantParams, selectedTenantId, showTenantColumn } = useAuth();
  const { showError } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creditTab, setCreditTab] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/summary', { params: tenantParams });
      setData(res.data);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Box>
      <PageHeader
        title={`Welcome, ${user?.name || 'User'}`}
        subtitle="Quick overview of today's sales, profit, pending credit transactions, payouts, and yard stock alerts."
        extra={
          <Button variant="outlined" startIcon={<ReceiptLongRoundedIcon />} onClick={() => navigate('/purchases')}>
            New Purchase Order
          </Button>
        }
        actionLabel="New Sale Bill"
        actionIcon={<PointOfSaleRoundedIcon />}
        onAction={() => navigate('/sales')}
      />

      {/* Quick Section Links */}
      <Paper variant="outlined" sx={{ p: 1.5, mb: 3, bgcolor: 'background.paper' }}>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
          <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ px: 1 }}>
            GO TO:
          </Typography>
          {QUICK_LINKS.map((link) => (
            <Button
              key={link.path}
              size="small"
              variant="text"
              startIcon={link.icon}
              onClick={() => navigate(link.path)}
              sx={{
                borderRadius: 2,
                px: 1.5,
                py: 0.75,
                bgcolor: 'background.subtle',
                color: 'text.primary',
                '&:hover': { bgcolor: 'action.hover', color: 'primary.main' },
              }}
            >
              {link.label}
            </Button>
          ))}
        </Stack>
      </Paper>

      {loading || !data ? (
        <Grid container spacing={2.5}>
          {[1, 2, 3, 4].map((i) => (
            <Grid item xs={12} sm={6} lg={3} key={i}>
              <Skeleton variant="rounded" height={140} />
            </Grid>
          ))}
        </Grid>
      ) : (
        <>
          <Grid container spacing={2.5} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={6} lg={3}>
              <StatCard
                label="Today's Sales"
                value={formatCurrency(data.kpis.salesTodayAmount)}
                helper={`${data.kpis.salesTodayCount} bill(s) • Est. Profit: ${formatCurrency(data.kpis.profitToday || 0)}`}
                icon={<TrendingUpRoundedIcon />}
                accent={{ bg: 'success.light', fg: 'success.main' }}
                onClick={() => navigate('/sales')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <StatCard
                label="Customer Credit Due"
                value={formatCurrency(data.kpis.customerReceivable)}
                helper="Pending to collect from buyers"
                icon={<PeopleAltRoundedIcon />}
                accent={{ bg: 'warning.light', fg: 'warning.main' }}
                onClick={() => navigate('/customers')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <StatCard
                label="Vendor Balance Due"
                value={formatCurrency(data.kpis.vendorPayable)}
                helper="After payouts & write-offs"
                icon={<LocalShippingRoundedIcon />}
                accent={{ bg: 'error.light', fg: 'error.main' }}
                onClick={() => navigate('/vendors')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <StatCard
                label="Transport Vehicle Due"
                value={formatCurrency(data.kpis.transportPayable)}
                helper="Pending freight payouts"
                icon={<DirectionsCarFilledRoundedIcon />}
                accent={{
                  bg: (theme) => (theme.palette.mode === 'dark' ? 'rgba(56, 189, 248, 0.16)' : '#E0F2FE'),
                  fg: 'info.main',
                }}
                onClick={() => navigate('/vehicles')}
              />
            </Grid>
          </Grid>

          <Grid container spacing={2.5}>
            {/* Pending Credit Transactions Panel */}
            <Grid item xs={12}>
              <Card>
                <Box sx={{ px: 2.5, pt: 2, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <CreditCardOffRoundedIcon color="error" fontSize="small" />
                    <Typography variant="h6">Pending Credit Transactions</Typography>
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="outlined" onClick={() => navigate('/customers')}>
                      Settle Customer
                    </Button>
                    <Button size="small" variant="outlined" onClick={() => navigate('/vehicles')}>
                      Pay Vehicle
                    </Button>
                  </Stack>
                </Box>
                <Tabs
                  value={creditTab}
                  onChange={(_, v) => setCreditTab(v)}
                  sx={{ px: 2.5, mt: 1, borderBottom: 1, borderColor: 'divider' }}
                >
                  <Tab label={`Customer Credit Bills (${data.creditSales?.length || 0})`} />
                  <Tab label={`Credit Freight Trips (${data.creditTransport?.length || 0})`} />
                </Tabs>

                {creditTab === 0 ? (
                  !data.creditSales || data.creditSales.length === 0 ? (
                    <Box sx={{ p: 2.5 }}>
                      <Alert severity="success">No pending customer credit bills!</Alert>
                    </Box>
                  ) : (
                    <TableContainer>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Invoice #</TableCell>
                            <TableCell>Customer</TableCell>
                            {showTenantColumn && <TableCell>Yard</TableCell>}
                            <TableCell>Date</TableCell>
                            <TableCell align="right">Bill Total</TableCell>
                            <TableCell align="right">Paid</TableCell>
                            <TableCell align="right">Credit Due</TableCell>
                            <TableCell align="center">Status</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {data.creditSales.map((cs) => (
                            <TableRow key={cs.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate('/sales')}>
                              <TableCell sx={{ fontWeight: 600 }}>{cs.invoice_number}</TableCell>
                              <TableCell sx={{ fontWeight: 600 }}>{cs.customer_name}</TableCell>
                              {showTenantColumn && <TableCell>{cs.tenant_name}</TableCell>}
                              <TableCell>{formatDate(cs.sale_date)}</TableCell>
                              <TableCell align="right">{formatCurrency(cs.final_amount)}</TableCell>
                              <TableCell align="right" sx={{ color: 'success.main' }}>{formatCurrency(cs.paid_amount)}</TableCell>
                              <TableCell align="right" sx={{ color: 'error.main', fontWeight: 700 }}>
                                {formatCurrency(cs.balance_amount)}
                              </TableCell>
                              <TableCell align="center">
                                <StatusChip status={cs.payment_status} />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )
                ) : !data.creditTransport || data.creditTransport.length === 0 ? (
                  <Box sx={{ p: 2.5 }}>
                    <Alert severity="success">No pending credit freight trips!</Alert>
                  </Box>
                ) : (
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Invoice #</TableCell>
                          <TableCell>Vehicle / Driver</TableCell>
                          {showTenantColumn && <TableCell>Yard</TableCell>}
                          <TableCell>Customer</TableCell>
                          <TableCell>Date</TableCell>
                          <TableCell align="right">Freight Cost</TableCell>
                          <TableCell align="right">Due</TableCell>
                          <TableCell align="center">Status</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {data.creditTransport.map((ct) => (
                          <TableRow key={ct.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate('/vehicles')}>
                            <TableCell sx={{ fontWeight: 600 }}>{ct.invoice_number}</TableCell>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>{ct.vehicle_number}</Typography>
                              {ct.driver_name && <Typography variant="caption" color="text.secondary">{ct.driver_name}</Typography>}
                            </TableCell>
                            {showTenantColumn && <TableCell>{ct.tenant_name}</TableCell>}
                            <TableCell>{ct.customer_name}</TableCell>
                            <TableCell>{formatDate(ct.sale_date)}</TableCell>
                            <TableCell align="right">{formatCurrency(ct.transport_cost)}</TableCell>
                            <TableCell align="right" sx={{ color: 'error.main', fontWeight: 700 }}>
                              {formatCurrency(ct.balance_due)}
                            </TableCell>
                            <TableCell align="center">
                              <StatusChip status={ct.transport_payment_status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </Card>
            </Grid>

            {/* Recent Sales */}
            <Grid item xs={12} lg={7}>
              <Card sx={{ height: '100%' }}>
                <CardContent sx={{ p: 0 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 2 }}>
                    <Typography variant="h6">Recent Sales</Typography>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate('/sales')}>
                      View All
                    </Button>
                  </Stack>
                  {data.recentSales.length === 0 ? (
                    <Box sx={{ px: 2.5, pb: 3 }}>
                      <Alert severity="info">No sales recorded yet.</Alert>
                    </Box>
                  ) : (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Invoice #</TableCell>
                          <TableCell>Customer</TableCell>
                          {showTenantColumn && <TableCell>Yard</TableCell>}
                          <TableCell>Date</TableCell>
                          <TableCell align="right">Amount</TableCell>
                          <TableCell align="center">Status</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {data.recentSales.map((s) => (
                          <TableRow key={s.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate('/sales')}>
                            <TableCell sx={{ fontWeight: 600 }}>{s.invoice_number}</TableCell>
                            <TableCell>{s.customer_name}</TableCell>
                            {showTenantColumn && <TableCell>{s.tenant_name}</TableCell>}
                            <TableCell>{formatDate(s.sale_date)}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 600 }}>
                              {formatCurrency(s.final_amount)}
                            </TableCell>
                            <TableCell align="center">
                              <StatusChip status={s.status === 'CANCELLED' ? 'CANCELLED' : s.payment_status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </Grid>

            {/* Low Stock Alerts */}
            <Grid item xs={12} lg={5}>
              <Card sx={{ height: '100%' }}>
                <CardContent sx={{ p: 0 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 2 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <WarningAmberRoundedIcon color="warning" fontSize="small" />
                      <Typography variant="h6">Low Stock Alerts</Typography>
                    </Stack>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate('/products')}>
                      Manage
                    </Button>
                  </Stack>
                  {data.lowStockProducts.length === 0 ? (
                    <Box sx={{ px: 2.5, pb: 3 }}>
                      <Alert severity="success">All products are well stocked!</Alert>
                    </Box>
                  ) : (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Product</TableCell>
                          <TableCell align="right">In Stock</TableCell>
                          <TableCell align="right">Alert At</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {data.lowStockProducts.map((p, i) => (
                          <TableRow key={`${p.id}-${p.tenant_name || i}`} hover sx={{ cursor: 'pointer' }} onClick={() => navigate('/products')}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>
                                {p.name}
                              </Typography>
                              {showTenantColumn && p.tenant_name && (
                                <Typography variant="caption" color="text.secondary">
                                  {p.tenant_name}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell align="right">
                              <Chip
                                size="small"
                                color={Number(p.stock_qty) <= 0 ? 'error' : 'warning'}
                                label={`${formatQty(p.stock_qty)} ${p.unit}`}
                              />
                            </TableCell>
                            <TableCell align="right">{formatQty(p.low_stock_threshold)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </Grid>

            {/* Recent Purchase Orders */}
            <Grid item xs={12}>
              <Card>
                <CardContent sx={{ p: 0 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 2 }}>
                    <Typography variant="h6">Recent Purchase Orders</Typography>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate('/purchases')}>
                      View All
                    </Button>
                  </Stack>
                  {data.recentPurchases.length === 0 ? (
                    <Box sx={{ px: 2.5, pb: 3 }}>
                      <Alert severity="info">No purchase orders recorded yet.</Alert>
                    </Box>
                  ) : (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>PO #</TableCell>
                          <TableCell>Vendor</TableCell>
                          {showTenantColumn && <TableCell>Yard</TableCell>}
                          <TableCell>Vehicle #</TableCell>
                          <TableCell>Date</TableCell>
                          <TableCell align="right">Total</TableCell>
                          <TableCell align="center">Status</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {data.recentPurchases.map((po) => (
                          <TableRow key={po.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate('/purchases')}>
                            <TableCell sx={{ fontWeight: 600 }}>{po.po_number}</TableCell>
                            <TableCell>{po.vendor_name}</TableCell>
                            {showTenantColumn && <TableCell>{po.tenant_name}</TableCell>}
                            <TableCell>{po.vehicle_number || '—'}</TableCell>
                            <TableCell>{formatDate(po.order_date)}</TableCell>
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
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
}
