import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCashCheck } from '../context/CashCheckContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, todayInput } from '../utils/format';

function SummaryRow({ label, value, color = 'text.primary', bold = false }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ py: 0.35 }}>
      <Typography variant="body2" color={bold ? 'text.primary' : 'text.secondary'} fontWeight={bold ? 700 : 400}>
        {label}
      </Typography>
      <Typography variant="body2" color={color} fontWeight={bold ? 700 : 600}>
        {value}
      </Typography>
    </Stack>
  );
}

/**
 * Unified Cash Drawer dialog (accessible anytime from the top bar):
 * - Tab 0: Morning Opening Cash (add or edit anytime)
 * - Tab 1: Close Cash Drawer (shows full day's sales, credit, payouts, transport balance, cash in hand)
 */
export default function MorningCashCheckDialog() {
  const { isSuperAdmin } = useAuth();
  const {
    dialogOpen,
    dialogTab,
    setDialogTab,
    closeCashDialog,
    expectedCash,
    existingCashCheck,
    daySummary,
    refreshCashStatus,
  } = useCashCheck();
  const { showSuccess, showError } = useToast();

  const [openCounted, setOpenCounted] = useState('');
  const [openNotes, setOpenNotes] = useState('');

  const [closeCounted, setCloseCounted] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (dialogOpen) {
      if (existingCashCheck) {
        setOpenCounted(String(Number(existingCashCheck.counted_cash).toFixed(2)));
        setOpenNotes(existingCashCheck.notes || '');
      } else {
        setOpenCounted(expectedCash >= 0 ? expectedCash.toFixed(2) : '0.00');
        setOpenNotes('');
      }

      if (existingCashCheck?.is_closed && existingCashCheck.closing_counted_cash !== null) {
        setCloseCounted(String(Number(existingCashCheck.closing_counted_cash).toFixed(2)));
        setCloseNotes(existingCashCheck.closing_notes || '');
      } else if (daySummary) {
        const expClose = Number(daySummary.expected_closing_cash || 0);
        setCloseCounted(expClose >= 0 ? expClose.toFixed(2) : '0.00');
        setCloseNotes('');
      }
    }
  }, [dialogOpen, expectedCash, existingCashCheck, daySummary]);

  if (isSuperAdmin) return null;

  const openNum = openCounted === '' ? NaN : Number(openCounted);
  const openDiff = Number.isFinite(openNum) ? openNum - expectedCash : 0;
  const hasOpenDiff = Number.isFinite(openNum) && Math.abs(openDiff) >= 0.01;

  const expectedClosing = Number(daySummary?.expected_closing_cash || 0);
  const closeNum = closeCounted === '' ? NaN : Number(closeCounted);
  const closeDiff = Number.isFinite(closeNum) ? closeNum - expectedClosing : 0;
  const hasCloseDiff = Number.isFinite(closeNum) && Math.abs(closeDiff) >= 0.01;

  const handleSaveOpening = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/accounting/daily-cash-check', {
        counted_cash: openCounted,
        notes: openNotes || null,
      });
      showSuccess(existingCashCheck ? "Opening cash updated." : "Today's opening cash marked!");
      await refreshCashStatus();
      closeCashDialog();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClosing = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/accounting/daily-cash-check/close', {
        counted_cash: closeCounted,
        notes: closeNotes || null,
      });
      showSuccess("Day closed and closing cash saved!");
      await refreshCashStatus();
      closeCashDialog();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openTodayPdf = () => {
    const today = todayInput();
    window.open(`/api/reports/daybook/pdf?from=${today}&to=${today}&paymentMode=CASH`, '_blank', 'noopener,noreferrer');
  };

  return (
    <Dialog open={dialogOpen} onClose={saving ? undefined : closeCashDialog} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 0 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <AccountBalanceWalletRoundedIcon color="primary" />
            <Box>
              <Typography variant="h6" sx={{ lineHeight: 1.2 }}>
                Cash Drawer (Petty Cash)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Cash in hand only • Bank/UPI is tracked centrally
              </Typography>
            </Box>
          </Stack>
          {existingCashCheck?.is_closed ? (
            <Chip label="Day Closed ✓" color="success" size="small" />
          ) : existingCashCheck ? (
            <Chip label="Open" color="primary" size="small" variant="outlined" />
          ) : (
            <Chip label="Not Marked" color="warning" size="small" />
          )}
        </Stack>

        <Tabs value={dialogTab} onChange={(_, v) => setDialogTab(v)} sx={{ mt: 1.5 }}>
          <Tab label="Morning Opening" />
          <Tab label="Close Day (End of Day)" />
        </Tabs>
      </DialogTitle>

      {dialogTab === 0 ? (
        <Box component="form" onSubmit={handleSaveOpening}>
          <DialogContent dividers>
            <Paper variant="outlined" sx={{ p: 2, mb: 2.5, textAlign: 'center', bgcolor: 'background.subtle' }}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                EXPECTED OPENING CASH (FROM YESTERDAY)
              </Typography>
              <Typography variant="h5" color="primary.main" sx={{ mt: 0.5 }}>
                {formatCurrency(expectedCash)}
              </Typography>
            </Paper>

            <Stack spacing={2}>
              <TextField
                label="Actual Opening Cash in Drawer (₹) *"
                type="number"
                inputProps={{ step: '0.01', min: '0' }}
                value={openCounted}
                onChange={(e) => setOpenCounted(e.target.value)}
                helperText="Change only if your actual morning count differs"
                autoFocus
                required
              />

              {hasOpenDiff ? (
                <Alert severity={openDiff < 0 ? 'warning' : 'info'}>
                  Difference:{' '}
                  <strong>
                    {openDiff > 0 ? '+' : ''}
                    {formatCurrency(openDiff)}
                  </strong>{' '}
                  ({openDiff < 0 ? 'Shortage' : 'Extra cash'})
                </Alert>
              ) : (
                Number.isFinite(openNum) && (
                  <Alert icon={<CheckCircleRoundedIcon fontSize="inherit" />} severity="success">
                    Matches expected drawer cash!
                  </Alert>
                )
              )}

              <TextField
                label={hasOpenDiff ? 'Reason for difference *' : 'Note (Optional)'}
                placeholder={hasOpenDiff ? 'e.g., Paid morning expense, rounding...' : 'Optional remark'}
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
                required={hasOpenDiff}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={closeCashDialog} color="inherit" variant="outlined" disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : existingCashCheck ? 'Update Opening Cash' : 'Save Opening Cash'}
            </Button>
          </DialogActions>
        </Box>
      ) : (
        <Box component="form" onSubmit={handleSaveClosing}>
          <DialogContent dividers>
            {daySummary && (
              <Stack spacing={2} sx={{ mb: 2.5 }}>
                <Grid container spacing={1.5}>
                  <Grid item xs={12} sm={6}>
                    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.subtle', height: '100%' }}>
                      <Typography variant="caption" fontWeight={700} color="primary.main" sx={{ display: 'block', mb: 0.75 }}>
                        TODAY’S SALES & CREDIT
                      </Typography>
                      <SummaryRow label="Total Sales" value={formatCurrency(daySummary.total_sales)} bold />
                      <SummaryRow label="Cash Received (Sales)" value={formatCurrency(daySummary.cash_sales)} color="success.main" />
                      <SummaryRow label="Bank / UPI (Sales)" value={formatCurrency(daySummary.bank_sales)} />
                      <SummaryRow label="Unpaid Credit Sales" value={formatCurrency(daySummary.credit_sales)} color="error.main" />
                    </Paper>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'background.subtle', height: '100%' }}>
                      <Typography variant="caption" fontWeight={700} color="secondary.main" sx={{ display: 'block', mb: 0.75 }}>
                        SETTLEMENTS & TRANSPORT
                      </Typography>
                      <SummaryRow label="Customer Cash Paid" value={formatCurrency(daySummary.settlements_cash)} color="success.main" />
                      <SummaryRow label="Customer Bank/UPI" value={formatCurrency(daySummary.settlements_bank)} />
                      <SummaryRow label="Transport Cost Today" value={formatCurrency(daySummary.transport_cost)} />
                      <SummaryRow label="Transport Pending" value={formatCurrency(daySummary.transport_due)} color="warning.main" />
                    </Paper>
                  </Grid>
                </Grid>

                <Paper variant="outlined" sx={{ p: 1.75 }}>
                  <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                    TODAY’S CASH DRAWER CALCULATION
                  </Typography>
                  <SummaryRow label="Morning Opening Cash" value={formatCurrency(daySummary.opening_cash)} />
                  <SummaryRow label="+ Cash Received (Sales + Settlements + Income)" value={formatCurrency(daySummary.total_cash_in)} color="success.main" />
                  <SummaryRow label="- Vendor Cash Payouts" value={`- ${formatCurrency(daySummary.vendor_paid_cash)}`} color="error.main" />
                  <SummaryRow label="- Vehicle Cash Payouts" value={`- ${formatCurrency(daySummary.vehicle_paid_cash)}`} color="error.main" />
                  <SummaryRow label="- Staff Cash Payouts" value={`- ${formatCurrency(daySummary.staff_paid_cash || 0)}`} color="error.main" />
                  <SummaryRow label="- Daily Cash Expenses" value={`- ${formatCurrency(daySummary.expenses_cash)}`} color="error.main" />
                  <Divider sx={{ my: 1 }} />
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="subtitle2" fontWeight={700}>
                      Expected Cash in Hand
                    </Typography>
                    <Typography variant="h6" color="primary.main" fontWeight={700}>
                      {formatCurrency(expectedClosing)}
                    </Typography>
                  </Stack>
                </Paper>
              </Stack>
            )}

            <Stack spacing={2}>
              <TextField
                label="Actual Closing Cash Counted (₹) *"
                type="number"
                inputProps={{ step: '0.01', min: '0' }}
                value={closeCounted}
                onChange={(e) => setCloseCounted(e.target.value)}
                required
              />

              {hasCloseDiff ? (
                <Alert severity={closeDiff < 0 ? 'warning' : 'info'}>
                  Closing difference:{' '}
                  <strong>
                    {closeDiff > 0 ? '+' : ''}
                    {formatCurrency(closeDiff)}
                  </strong>{' '}
                  ({closeDiff < 0 ? 'Cash Shortage' : 'Extra Cash'})
                </Alert>
              ) : (
                Number.isFinite(closeNum) && (
                  <Alert icon={<CheckCircleRoundedIcon fontSize="inherit" />} severity="success">
                    Closing cash matches expected drawer balance!
                  </Alert>
                )
              )}

              <TextField
                label={hasCloseDiff ? 'Reason for difference *' : 'Closing Note (Optional)'}
                placeholder={hasCloseDiff ? 'e.g., Missing voucher, loose change...' : 'Optional end-of-day note'}
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                required={hasCloseDiff}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
            <Button size="small" variant="outlined" startIcon={<PrintRoundedIcon />} onClick={openTodayPdf}>
              Print Cash PDF
            </Button>
            <Stack direction="row" spacing={1}>
              <Button onClick={closeCashDialog} color="inherit" variant="outlined" disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" color="success" disabled={saving}>
                {saving ? 'Saving...' : existingCashCheck?.is_closed ? 'Update Closing Cash' : 'Close Day & Save Cash'}
              </Button>
            </Stack>
          </DialogActions>
        </Box>
      )}
    </Dialog>
  );
}
