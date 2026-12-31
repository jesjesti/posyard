import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatQty } from '../utils/format';
import PageHeader from '../components/PageHeader';
import StatusChip from '../components/StatusChip';

function StatCard({ label, value, helper, icon, accent }) {
  return (
    <Card sx={{ height: '100%' }}>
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
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const { user, tenantParams, selectedTenantId, showTenantColumn } = useAuth();
  const { showError } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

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
        subtitle="Quick overview of today's yard sales, purchases, credit balances, and stock alerts."
        extra={
          <Button variant="outlined" startIcon={<ReceiptLongRoundedIcon />} onClick={() => navigate('/purchases')}>
            New Purchase Order
          </Button>
        }
        actionLabel="New Sale Bill"
        actionIcon={<PointOfSaleRoundedIcon />}
        onAction={() => navigate('/sales')}
      />

      {loading || !data ? (
        <Grid container spacing={2.5}>
          {[1, 2, 3, 4].map((i) => (
            <Grid item xs={12} sm={6} lg={3} key={i}>
              <Skeleton variant="rounded" height={124} />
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
                helper={`${data.kpis.salesTodayCount} bill(s) today`}
                icon={<TrendingUpRoundedIcon />}
                accent={{ bg: '#DCFCE7', fg: '#15803D' }}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <StatCard
                label="Customer Credit Due"
                value={formatCurrency(data.kpis.customerReceivable)}
                helper="Pending to collect from customers"
                icon={<PeopleAltRoundedIcon />}
                accent={{ bg: '#FEF3C7', fg: '#B45309' }}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <StatCard
                label="Vendor Balance Due"
                value={formatCurrency(data.kpis.vendorPayable)}
                helper="Pending to pay suppliers"
                icon={<LocalShippingRoundedIcon />}
                accent={{ bg: '#FEE2E2', fg: '#B91C1C' }}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <StatCard
                label="Today's Daybook"
                value={formatCurrency(data.kpis.creditToday - data.kpis.debitToday)}
                helper={`In: ${formatCurrency(data.kpis.creditToday)} | Out: ${formatCurrency(data.kpis.debitToday)}`}
                icon={<AccountBalanceWalletRoundedIcon />}
                accent={{ bg: '#E0F2FE', fg: '#0369A1' }}
              />
            </Grid>
          </Grid>

          <Grid container spacing={2.5}>
            {/* Recent Sales */}
            <Grid item xs={12} lg={7}>
              <Card sx={{ height: '100%' }}>
                <CardContent sx={{ p: 0 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 2 }}>
                    <Typography variant="h6">Recent Sales</Typography>
                    <Button size="small" onClick={() => navigate('/sales')}>
                      View All
                    </Button>
                  </Stack>
                  {data.recentSales.length === 0 ? (
                    <Box sx={{ px: 2.5, pb: 3 }}>
                      <Alert severity="info">No sales recorded yet. Click "New Sale Bill" to create your first invoice.</Alert>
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
                          <TableRow key={s.id} hover>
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
                    <Button size="small" onClick={() => navigate('/products')}>
                      Manage Stock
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
                        {data.lowStockProducts.map((p) => (
                          <TableRow key={p.id} hover>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>
                                {p.name}
                              </Typography>
                              {showTenantColumn && (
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
                    <Button size="small" onClick={() => navigate('/purchases')}>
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
                          <TableRow key={po.id} hover>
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
