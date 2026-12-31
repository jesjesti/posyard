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
import CreditCardOffRoundedIcon from '@mui/icons-material/CreditCardOffRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatQty } from '../utils/format';
import PageHeader from '../components/PageHeader';
import StatusChip from '../components/StatusChip';

function KpiCard({ label, value, helper, icon, accent, onClick }) {
  return (
    <Card
      sx={{
        height: '100%',
        transition: 'border-color 0.15s ease, transform 0.15s ease',
        '&:hover': {
          borderColor: 'primary.main',
          transform: 'translateY(-1px)',
        },
      }}
    >
      <CardActionArea onClick={onClick} sx={{ height: '100%', p: 2.25 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1.5}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ letterSpacing: '0.03em', textTransform: 'uppercase' }}>
              {label}
            </Typography>
            <Typography variant="h5" sx={{ mt: 0.5, fontWeight: 700, color: 'text.primary' }} noWrap>
              {value}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ mt: 0.25, display: 'block' }}>
              {helper}
            </Typography>
          </Box>
          <Box
            sx={{
              width: 46,
              height: 46,
              borderRadius: 3,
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
      </CardActionArea>
    </Card>
  );
}

export default function DashboardPage() {
  const { user, tenantParams, selectedTenantId, showTenantColumn } = useAuth();
  const { showError } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [creditTab, setCreditTab] = useState(0);
  const [activityTab, setActivityTab] = useState(0);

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

  const creditSales = (data?.creditSales || []).slice(0, 6);
  const creditTransport = (data?.creditTransport || []).slice(0, 6);
  const lowStock = (data?.lowStockProducts || []).slice(0, 6);

  return (
    <Box>
      <PageHeader
        title={`Hello, ${user?.name || 'User'}`}
        subtitle="Today's summary at a glance. Click any card or row to open that section."
        extra={
          <Button variant="outlined" startIcon={<ReceiptLongRoundedIcon />} onClick={() => navigate('/purchases')}>
            New Purchase
          </Button>
        }
        actionLabel="New Sale Bill"
        actionIcon={<PointOfSaleRoundedIcon />}
        onAction={() => navigate('/sales')}
      />

      {loading || !data ? (
        <Stack spacing={3}>
          <Grid container spacing={2.5}>
            {[1, 2, 3, 4].map((i) => (
              <Grid item xs={12} sm={6} lg={3} key={i}>
                <Skeleton variant="rounded" height={108} />
              </Grid>
            ))}
          </Grid>
          <Skeleton variant="rounded" height={280} />
        </Stack>
      ) : (
        <Stack spacing={3}>
          {/* Row 1: 4 Clean Clickable KPI Cards */}
          <Grid container spacing={2.5}>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label="Today's Sales"
                value={formatCurrency(data.kpis.salesTodayAmount)}
                helper={`${data.kpis.salesTodayCount} bill(s) • Profit: ${formatCurrency(data.kpis.profitToday || 0)}`}
                icon={<TrendingUpRoundedIcon />}
                accent={{ bg: 'success.light', fg: 'success.main' }}
                onClick={() => navigate('/sales')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label="Customer Credit"
                value={formatCurrency(data.kpis.customerReceivable)}
                helper={`${data.kpis.creditSalesCount || 0} open credit bill(s)`}
                icon={<PeopleAltRoundedIcon />}
                accent={{ bg: 'warning.light', fg: 'warning.main' }}
                onClick={() => navigate('/customers')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label="Vendor Payable"
                value={formatCurrency(data.kpis.vendorPayable)}
                helper="Pending supplier payouts"
                icon={<LocalShippingRoundedIcon />}
                accent={{ bg: 'error.light', fg: 'error.main' }}
                onClick={() => navigate('/vendors')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label="Vehicle Freight Due"
                value={formatCurrency(data.kpis.transportPayable)}
                helper={`${data.kpis.creditTransportCount || 0} unpaid trip(s)`}
                icon={<DirectionsCarFilledRoundedIcon />}
                accent={{
                  bg: (theme) => (theme.palette.mode === 'dark' ? 'rgba(56, 189, 248, 0.16)' : '#E0F2FE'),
                  fg: 'info.main',
                }}
                onClick={() => navigate('/vehicles')}
              />
            </Grid>
          </Grid>

          {/* Row 2: Attention Needed (Pending Credits + Low Stock) */}
          <Grid container spacing={2.5} alignItems="stretch">
            <Grid item xs={12} lg={8}>
              <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <Box sx={{ px: 2.5, pt: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <CreditCardOffRoundedIcon color="error" fontSize="small" />
                    <Typography variant="h6">Pending Credits</Typography>
                  </Stack>
                  <Button
                    size="small"
                    endIcon={<ArrowForwardRoundedIcon />}
                    onClick={() => navigate(creditTab === 0 ? '/customers' : '/vehicles')}
                  >
                    {creditTab === 0 ? 'Settle Customers' : 'Pay Vehicles'}
                  </Button>
                </Box>

                <Tabs
                  value={creditTab}
                  onChange={(_, v) => setCreditTab(v)}
                  sx={{ px: 2.5, mt: 0.5, borderBottom: 1, borderColor: 'divider' }}
                >
                  <Tab label={`Customer Bills (${data.creditSales?.length || 0})`} />
                  <Tab label={`Freight Trips (${data.creditTransport?.length || 0})`} />
                </Tabs>

                {creditTab === 0 ? (
                  creditSales.length === 0 ? (
                    <Box sx={{ p: 3 }}>
                      <Alert severity="success">All customer bills are settled.</Alert>
                    </Box>
                  ) : (
                    <TableContainer>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Customer</TableCell>
                            <TableCell>Invoice #</TableCell>
                            {showTenantColumn && <TableCell>Yard</TableCell>}
                            <TableCell>Date</TableCell>
                            <TableCell align="right">Due</TableCell>
                            <TableCell align="center">Status</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {creditSales.map((cs) => (
                            <TableRow key={cs.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate('/sales')}>
                              <TableCell sx={{ fontWeight: 600 }}>{cs.customer_name}</TableCell>
                              <TableCell>{cs.invoice_number}</TableCell>
                              {showTenantColumn && <TableCell>{cs.tenant_name}</TableCell>}
                              <TableCell>{formatDate(cs.sale_date)}</TableCell>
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
                ) : creditTransport.length === 0 ? (
                  <Box sx={{ p: 3 }}>
                    <Alert severity="success">All vehicle freight trips are paid.</Alert>
                  </Box>
                ) : (
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Vehicle</TableCell>
                          <TableCell>Customer</TableCell>
                          {showTenantColumn && <TableCell>Yard</TableCell>}
                          <TableCell>Date</TableCell>
                          <TableCell align="right">Due</TableCell>
                          <TableCell align="center">Status</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {creditTransport.map((ct) => (
                          <TableRow key={ct.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate('/vehicles')}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>{ct.vehicle_number}</Typography>
                              {ct.driver_name && <Typography variant="caption" color="text.secondary">{ct.driver_name}</Typography>}
                            </TableCell>
                            <TableCell>{ct.customer_name}</TableCell>
                            {showTenantColumn && <TableCell>{ct.tenant_name}</TableCell>}
                            <TableCell>{formatDate(ct.sale_date)}</TableCell>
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

            <Grid item xs={12} lg={4}>
              <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <CardContent sx={{ p: 0, flexGrow: 1 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 2, borderBottom: 1, borderColor: 'divider' }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <WarningAmberRoundedIcon color="warning" fontSize="small" />
                      <Typography variant="h6">Low Stock</Typography>
                    </Stack>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate('/products')}>
                      Manage
                    </Button>
                  </Stack>
                  {lowStock.length === 0 ? (
                    <Box sx={{ p: 3 }}>
                      <Alert severity="success">All items are well stocked.</Alert>
                    </Box>
                  ) : (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Product</TableCell>
                          <TableCell align="right">In Stock</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {lowStock.map((p, i) => (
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
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Row 3: Combined Recent Activity (Sales / Purchases tabs) */}
          <Card>
            <Box sx={{ px: 2.5, pt: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
              <Typography variant="h6">Recent Activity</Typography>
              <Button
                size="small"
                endIcon={<ArrowForwardRoundedIcon />}
                onClick={() => navigate(activityTab === 0 ? '/sales' : '/purchases')}
              >
                {activityTab === 0 ? 'All Sales' : 'All Purchases'}
              </Button>
            </Box>
            <Tabs
              value={activityTab}
              onChange={(_, v) => setActivityTab(v)}
              sx={{ px: 2.5, mt: 0.5, borderBottom: 1, borderColor: 'divider' }}
            >
              <Tab label="Recent Sales" />
              <Tab label="Recent Purchases" />
            </Tabs>

            {activityTab === 0 ? (
              data.recentSales.length === 0 ? (
                <Box sx={{ p: 3 }}>
                  <Alert severity="info">No sales recorded yet.</Alert>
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
                </TableContainer>
              )
            ) : data.recentPurchases.length === 0 ? (
              <Box sx={{ p: 3 }}>
                <Alert severity="info">No purchase orders recorded yet.</Alert>
              </Box>
            ) : (
              <TableContainer>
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
              </TableContainer>
            )}
          </Card>
        </Stack>
      )}
    </Box>
  );
}
