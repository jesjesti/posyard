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
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import CreditCardOffRoundedIcon from '@mui/icons-material/CreditCardOffRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import StoreRoundedIcon from '@mui/icons-material/StoreRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, formatQty, todayInput } from '../utils/format';
import PageHeader from '../components/PageHeader';

function KpiCard({ label, value, helper, icon, accent, onClick }) {
  return (
    <Card
      sx={{
        height: '100%',
        transition: 'border-color 0.15s ease, transform 0.15s ease',
        '&:hover': { borderColor: 'primary.main', transform: 'translateY(-2px)' },
      }}
    >
      <CardActionArea onClick={onClick} sx={{ height: '100%', p: 2.25 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1.5}>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="caption"
              color="text.secondary"
              fontWeight={700}
              sx={{ letterSpacing: '0.03em', textTransform: 'uppercase' }}
            >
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
              width: 48,
              height: 48,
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

function CustomTooltip({ active, payload, label, isCurrency = true }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <Paper
      elevation={3}
      sx={{
        p: 1.5,
        border: 1,
        borderColor: 'divider',
        bgcolor: 'background.paper',
        minWidth: 150,
      }}
    >
      {label && (
        <Typography variant="caption" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>
          {label}
        </Typography>
      )}
      {payload.map((entry) => (
        <Stack key={entry.name} direction="row" justifyContent="space-between" spacing={2} alignItems="center">
          <Stack direction="row" spacing={0.75} alignItems="center">
            <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: entry.color }} />
            <Typography variant="caption" color="text.secondary">
              {entry.name}
            </Typography>
          </Stack>
          <Typography variant="caption" fontWeight={700}>
            {isCurrency ? formatCurrency(entry.value) : entry.value}
          </Typography>
        </Stack>
      ))}
    </Paper>
  );
}

export default function DashboardPage() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { user, tenantParams, selectedTenantId, isSuperAdmin, setSelectedTenantId } = useAuth();
  const { showError } = useToast();
  const navigate = useNavigate();

  const [selectedDate, setSelectedDate] = useState(todayInput());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/summary', {
        params: { ...tenantParams, date: selectedDate },
      });
      setData(res.data);
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const colors = {
    sales: isDark ? '#60A5FA' : '#1E3A5F',
    received: isDark ? '#4ADE80' : '#15803D',
    settled: isDark ? '#38BDF8' : '#0284C7',
    credit: isDark ? '#F87171' : '#DC2626',
    lowStock: isDark ? '#FBBF24' : '#D97706',
    grid: isDark ? '#24324A' : '#E2E8F0',
    axis: isDark ? '#94A3B8' : '#64748B',
  };

  const isToday = selectedDate === todayInput();
  const dayLabel = isToday ? "Today's" : formatDate(selectedDate);
  const showAllYardsCharts = isSuperAdmin && selectedTenantId === 'all' && data?.byTenantToday?.length > 0;

  const paymentSplitData = data
    ? [
        { name: 'Paid on Bills', value: Number(data.kpis.upfrontPaidToday || 0), color: colors.received },
        { name: 'Credit Settlements', value: Number(data.kpis.settlementsToday || 0), color: colors.settled },
        { name: 'Pending Credit', value: Number(data.kpis.creditToday || 0), color: colors.credit },
      ].filter((x) => x.value > 0)
    : [];

  const maxProductRev = data?.salesByProductToday?.length
    ? Math.max(...data.salesByProductToday.map((p) => Number(p.total_revenue)), 1)
    : 1;

  const trendData = (data?.last7Days || []).map((d) => ({
    date: formatDate(d.date).slice(0, 6),
    Sales: d.total_sales,
    Paid: d.total_paid,
    Credit: d.total_credit,
  }));

  return (
    <Box>
      <PageHeader
        title={`Hello, ${user?.business_name || 'Yard'}`}
        subtitle={
          showAllYardsCharts
            ? `${isToday ? "Today's" : formatDate(selectedDate)} overview across all yards.`
            : `${isToday ? "Today's" : formatDate(selectedDate)} sales, payments, credit, and stock pulse.`
        }
        extra={
          <TextField
            fullWidth={false}
            type="date"
            size="small"
            label="Dashboard Date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || todayInput())}
            InputLabelProps={{ shrink: true }}
            sx={{ width: { xs: '100%', sm: 165 }, bgcolor: 'background.paper' }}
          />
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
          <Grid container spacing={2.5}>
            <Grid item xs={12} lg={8}><Skeleton variant="rounded" height={310} /></Grid>
            <Grid item xs={12} lg={4}><Skeleton variant="rounded" height={310} /></Grid>
          </Grid>
        </Stack>
      ) : (
        <Stack spacing={3}>
          {/* Row 1: 4 Today KPI Cards */}
          <Grid container spacing={2.5}>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label={`${dayLabel} Total Sales`}
                value={formatCurrency(data.kpis.salesTodayAmount)}
                helper={`${data.kpis.salesTodayCount} bill(s) • Est. Profit ${formatCurrency(data.kpis.profitToday)}`}
                icon={<TrendingUpRoundedIcon />}
                accent={{ bg: isDark ? 'rgba(96, 165, 250, 0.16)' : '#DBEAFE', fg: colors.sales }}
                onClick={() => navigate('/sales')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label={`${dayLabel} Payment Received`}
                value={formatCurrency(data.kpis.totalReceivedToday)}
                helper={`Bills: ${formatCurrency(data.kpis.upfrontPaidToday)} • Settled: ${formatCurrency(data.kpis.settlementsToday)}`}
                icon={<PaymentsRoundedIcon />}
                accent={{ bg: 'success.light', fg: 'success.main' }}
                onClick={() => navigate('/customers')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label={`${dayLabel} Credit Amount`}
                value={formatCurrency(data.kpis.creditToday)}
                helper={`Total pending overall: ${formatCurrency(data.kpis.totalCreditOverall)}`}
                icon={<CreditCardOffRoundedIcon />}
                accent={{ bg: 'error.light', fg: 'error.main' }}
                onClick={() => navigate('/sales')}
              />
            </Grid>
            <Grid item xs={12} sm={6} lg={3}>
              <KpiCard
                label="Low Stock Items"
                value={String(data.kpis.lowStockCount)}
                helper={data.kpis.lowStockCount > 0 ? 'Tap to restock products' : 'All products healthy'}
                icon={<WarningAmberRoundedIcon />}
                accent={{ bg: 'warning.light', fg: 'warning.main' }}
                onClick={() => navigate('/products')}
              />
            </Grid>
          </Grid>

          {/* Row 2 (Super Admin All Yards): Tenant Breakdown Charts */}
          {showAllYardsCharts && (
            <Grid container spacing={2.5}>
              <Grid item xs={12} lg={8}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <StoreRoundedIcon color="primary" fontSize="small" />
                        <Box>
                          <Typography variant="h6" sx={{ lineHeight: 1.2 }}>
                            {dayLabel} Performance by Yard
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Sales, total payments received, and credit per yard (click a bar to filter)
                          </Typography>
                        </Box>
                      </Stack>
                    </Stack>
                    <Box sx={{ width: '100%', height: 290 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={data.byTenantToday}
                          margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                          onClick={(state) => {
                            const tid = state?.activePayload?.[0]?.payload?.tenant_id;
                            if (tid) setSelectedTenantId(String(tid));
                          }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                          <XAxis dataKey="yard_name" tick={{ fill: colors.axis, fontSize: 12 }} axisLine={{ stroke: colors.grid }} />
                          <YAxis tick={{ fill: colors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
                          <RechartsTooltip content={<CustomTooltip />} />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar dataKey="total_sales" name="Sales" fill={colors.sales} radius={[6, 6, 0, 0]} cursor="pointer" />
                          <Bar dataKey="total_received" name="Received" fill={colors.received} radius={[6, 6, 0, 0]} cursor="pointer" />
                          <Bar dataKey="credit_amount" name="Credit" fill={colors.credit} radius={[6, 6, 0, 0]} cursor="pointer" />
                        </BarChart>
                      </ResponsiveContainer>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} lg={4}>
                <Card sx={{ height: '100%' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="h6" sx={{ mb: 0.25 }}>
                      Low Stock by Yard
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                      Products currently at or below alert level
                    </Typography>
                    <Box sx={{ width: '100%', height: 290 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.byTenantToday} layout="vertical" margin={{ top: 4, right: 20, left: 4, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} horizontal={false} />
                          <XAxis type="number" allowDecimals={false} tick={{ fill: colors.axis, fontSize: 12 }} axisLine={{ stroke: colors.grid }} />
                          <YAxis type="category" dataKey="yard_name" width={100} tick={{ fill: colors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
                          <RechartsTooltip content={<CustomTooltip isCurrency={false} />} />
                          <Bar dataKey="low_stock_count" name="Low Stock Items" fill={colors.lowStock} radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          )}

          {/* Row 3: Today's Sales by Product Chart + Cash vs Credit Donut */}
          <Grid container spacing={2.5}>
            <Grid item xs={12} lg={7}>
              <Card sx={{ height: '100%' }}>
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                    <Box>
                      <Typography variant="h6">{dayLabel} Sales by Product</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Hover bars to see revenue & estimated profit
                      </Typography>
                    </Box>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate('/sales')}>
                      Sales
                    </Button>
                  </Stack>
                  {data.salesByProductToday.length === 0 ? (
                    <Box sx={{ py: 7 }}>
                      <Alert severity="info">No product sales recorded for {isToday ? 'today' : formatDate(selectedDate)} yet.</Alert>
                    </Box>
                  ) : (
                    <Box sx={{ width: '100%', height: 270 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.salesByProductToday} margin={{ top: 8, right: 12, left: 0, bottom: 18 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                          <XAxis
                            dataKey="product_name"
                            tick={{ fill: colors.axis, fontSize: 11 }}
                            interval={0}
                            angle={-15}
                            textAnchor="end"
                            axisLine={{ stroke: colors.grid }}
                          />
                          <YAxis tick={{ fill: colors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
                          <RechartsTooltip content={<CustomTooltip />} />
                          <Bar dataKey="total_revenue" name="Revenue" fill={colors.sales} radius={[6, 6, 0, 0]} />
                          <Bar dataKey="total_profit" name="Est. Profit" fill={colors.received} radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} lg={5}>
              <Card sx={{ height: '100%' }}>
                <CardContent sx={{ p: 2.5 }}>
                  <Typography variant="h6">{dayLabel} Payment Split</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                    Received on bills vs settlements vs credit
                  </Typography>
                  {paymentSplitData.length === 0 ? (
                    <Box sx={{ py: 7 }}>
                      <Alert severity="info">No collections or credit recorded for this date.</Alert>
                    </Box>
                  ) : (
                    <Box sx={{ width: '100%', height: 270 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={paymentSplitData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="46%"
                            innerRadius={58}
                            outerRadius={90}
                            paddingAngle={3}
                          >
                            {paymentSplitData.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <RechartsTooltip content={<CustomTooltip />} />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Row 4: Visual Lists (Products Sold Today + Low Stock Meters) — No Tables */}
          <Grid container spacing={2.5}>
            <Grid item xs={12} lg={6}>
              <Card sx={{ height: '100%' }}>
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
                    <Inventory2RoundedIcon color="primary" fontSize="small" />
                    <Typography variant="h6">Products Sold ({data.salesByProductToday.length})</Typography>
                  </Stack>
                  {data.salesByProductToday.length === 0 ? (
                    <Alert severity="info">Nothing sold yet on {isToday ? 'today' : formatDate(selectedDate)}.</Alert>
                  ) : (
                    <Stack spacing={1.75}>
                      {data.salesByProductToday.map((p) => {
                        const pct = Math.min(100, (Number(p.total_revenue) / maxProductRev) * 100);
                        return (
                          <Box
                            key={p.product_id}
                            onClick={() => navigate('/sales')}
                            sx={{ cursor: 'pointer', p: 1, borderRadius: 2, '&:hover': { bgcolor: 'background.subtle' } }}
                          >
                            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                              <Box>
                                <Typography variant="body2" fontWeight={700}>
                                  {p.product_name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {formatQty(p.total_qty)} {p.unit} • {p.bill_count} bill(s)
                                </Typography>
                              </Box>
                              <Stack alignItems="flex-end">
                                <Typography variant="body2" fontWeight={700} color="primary.main">
                                  {formatCurrency(p.total_revenue)}
                                </Typography>
                                <Typography variant="caption" color="success.main" fontWeight={600}>
                                  +{formatCurrency(p.total_profit)} profit
                                </Typography>
                              </Stack>
                            </Stack>
                            <LinearProgress
                              variant="determinate"
                              value={pct}
                              sx={{ height: 7, borderRadius: 4, bgcolor: 'background.badge' }}
                            />
                          </Box>
                        );
                      })}
                    </Stack>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} lg={6}>
              <Card sx={{ height: '100%' }}>
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <WarningAmberRoundedIcon color="warning" fontSize="small" />
                      <Typography variant="h6">Low Stock Alerts ({data.lowStockProducts.length})</Typography>
                    </Stack>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate('/products')}>
                      Restock
                    </Button>
                  </Stack>
                  {data.lowStockProducts.length === 0 ? (
                    <Alert severity="success">Every product is safely stocked!</Alert>
                  ) : (
                    <Stack spacing={1.75}>
                      {data.lowStockProducts.map((p, i) => {
                        const threshold = Math.max(Number(p.low_stock_threshold || 1), 1);
                        const pct = Math.min(100, Math.max(0, (Number(p.stock_qty) / threshold) * 100));
                        const isOut = Number(p.stock_qty) <= 0;
                        return (
                          <Box
                            key={`${p.id}-${p.tenant_name || i}`}
                            onClick={() => navigate('/products')}
                            sx={{ cursor: 'pointer', p: 1, borderRadius: 2, '&:hover': { bgcolor: 'background.subtle' } }}
                          >
                            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                              <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                                <Typography variant="body2" fontWeight={700} noWrap>
                                  {p.name}
                                </Typography>
                                {p.tenant_name && selectedTenantId === 'all' && (
                                  <Chip size="small" label={p.tenant_name} variant="outlined" />
                                )}
                              </Stack>
                              <Chip
                                size="small"
                                color={isOut ? 'error' : 'warning'}
                                label={`${formatQty(p.stock_qty)} / ${formatQty(p.low_stock_threshold)} ${p.unit}`}
                              />
                            </Stack>
                            <LinearProgress
                              variant="determinate"
                              value={pct}
                              color={isOut ? 'error' : 'warning'}
                              sx={{ height: 7, borderRadius: 4, bgcolor: 'background.badge' }}
                            />
                          </Box>
                        );
                      })}
                    </Stack>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Row 5: 7-Day Sales Trend Area Chart */}
          {trendData.length > 0 && (
            <Card>
              <CardContent sx={{ p: 2.5 }}>
                <Typography variant="h6" sx={{ mb: 0.25 }}>
                  Last 7 Days Trend
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                  Daily sales vs paid vs credit
                </Typography>
                <Box sx={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
                      <XAxis dataKey="date" tick={{ fill: colors.axis, fontSize: 12 }} axisLine={{ stroke: colors.grid }} />
                      <YAxis tick={{ fill: colors.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
                      <RechartsTooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area type="monotone" dataKey="Sales" stroke={colors.sales} fill={colors.sales} fillOpacity={0.16} strokeWidth={2.5} />
                      <Area type="monotone" dataKey="Paid" stroke={colors.received} fill={colors.received} fillOpacity={0.12} strokeWidth={2} />
                      <Area type="monotone" dataKey="Credit" stroke={colors.credit} fill={colors.credit} fillOpacity={0.1} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          )}
        </Stack>
      )}
    </Box>
  );
}
