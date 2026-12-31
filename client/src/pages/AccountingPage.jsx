import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  MenuItem,
  Paper,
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
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ACCOUNTING_CATEGORIES,
  formatCurrency,
  formatDate,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  todayInput,
} from '../utils/format';
import PageHeader from '../components/PageHeader';
import TableToolbar from '../components/TableToolbar';
import PrintReportDialog from '../components/PrintReportDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusChip from '../components/StatusChip';

const emptyEntry = {
  entry_date: todayInput(),
  entry_type: 'DEBIT',
  category: 'Food & Tea',
  other_category_details: '',
  title: '',
  amount: '',
  payment_mode: 'CASH',
  party_name: '',
  reference_no: '',
  notes: '',
};

export default function AccountingPage() {
  const { tenantParams, selectedTenantId, showTenantColumn, isSuperAdmin, yards } = useAuth();
  const { showSuccess, showError } = useToast();

  const [entries, setEntries] = useState([]);
  const [summary, setSummary] = useState({ total_debit: 0, total_credit: 0, net_balance: 0 });
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState({ open: false, editing: null });
  const [form, setForm] = useState(emptyEntry);
  const [saving, setSaving] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, entry: null, loading: false });
  const [printOpen, setPrintOpen] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/accounting', {
        params: {
          ...tenantParams,
          search: search || undefined,
          type: typeFilter || undefined,
          category: categoryFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
        },
      });
      setEntries(data.entries || []);
      setSummary(data.summary || { total_debit: 0, total_credit: 0, net_balance: 0 });
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId, search, typeFilter, categoryFilter, fromDate, toDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(loadEntries, 200);
    return () => clearTimeout(timer);
  }, [loadEntries]);

  const openAdd = () => {
    setForm({
      ...emptyEntry,
      tenant_id: isSuperAdmin && selectedTenantId !== 'all' ? selectedTenantId : '',
    });
    setModal({ open: true, editing: null });
  };

  const openEdit = (entry) => {
    setForm({
      entry_date: String(entry.entry_date).slice(0, 10),
      entry_type: entry.entry_type,
      category: entry.category,
      other_category_details: entry.other_category_details || '',
      title: entry.title,
      amount: String(entry.amount),
      payment_mode: entry.payment_mode,
      party_name: entry.party_name || '',
      reference_no: entry.reference_no || '',
      notes: entry.notes || '',
    });
    setModal({ open: true, editing: entry });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (modal.editing) {
        await api.put(`/accounting/${modal.editing.id}`, form);
        showSuccess('Transaction updated.');
      } else {
        await api.post('/accounting', form);
        showSuccess('Transaction saved.');
      }
      setModal({ open: false, editing: null });
      loadEntries();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/accounting/${deleteConfirm.entry.id}`);
      showSuccess('Transaction deleted.');
      setDeleteConfirm({ open: false, entry: null, loading: false });
      loadEntries();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  return (
    <Box>
      <PageHeader
        title="Accounting / Daybook"
        subtitle="Track day-to-day yard expenses and extra income like food, donations, fuel, wages, utilities, or other custom items."
        actionLabel="Add Entry"
        actionIcon={<AddRoundedIcon />}
        onAction={openAdd}
      />

      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL CREDIT (MONEY IN)
            </Typography>
            <Typography variant="h6" color="success.main">
              {formatCurrency(summary.total_credit)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL DEBIT (EXPENSES OUT)
            </Typography>
            <Typography variant="h6" color="error.main">
              {formatCurrency(summary.total_debit)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              NET BALANCE
            </Typography>
            <Typography variant="h6" color={summary.net_balance >= 0 ? 'primary.main' : 'error.main'}>
              {formatCurrency(summary.net_balance)}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Card>
        <TableToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search description, category, or person..."
          hasActiveFilters={Boolean(typeFilter || categoryFilter || fromDate || toDate)}
          onClearFilters={() => {
            setSearch('');
            setTypeFilter('');
            setCategoryFilter('');
            setFromDate('');
            setToDate('');
          }}
          onPrint={() => setPrintOpen(true)}
          countLabel={`${entries.length} entry(ies)`}
          filters={
            <>
              <TextField
                select
                fullWidth={false}
                size="small"
                label="Type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                sx={{ width: { xs: '100% !important', sm: '140px !important' } }}
              >
                <MenuItem value="">All</MenuItem>
                <MenuItem value="DEBIT">Debit (Out)</MenuItem>
                <MenuItem value="CREDIT">Credit (In)</MenuItem>
              </TextField>
              <TextField
                select
                fullWidth={false}
                size="small"
                label="Category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                sx={{ width: { xs: '100% !important', sm: '170px !important' } }}
              >
                <MenuItem value="">All Categories</MenuItem>
                {ACCOUNTING_CATEGORIES.map((c) => (
                  <MenuItem key={c} value={c}>
                    {c}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                fullWidth={false}
                label="From"
                type="date"
                size="small"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ width: { xs: '100% !important', sm: '155px !important' } }}
              />
              <TextField
                fullWidth={false}
                label="To"
                type="date"
                size="small"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ width: { xs: '100% !important', sm: '155px !important' } }}
              />
            </>
          }
        />
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                {showTenantColumn && <TableCell>Yard / Office</TableCell>}
                <TableCell>Type</TableCell>
                <TableCell>Category</TableCell>
                <TableCell>Description</TableCell>
                <TableCell>Paid To / From</TableCell>
                <TableCell>Mode</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!loading && entries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showTenantColumn ? 9 : 8} align="center" sx={{ py: 5 }}>
                    <Typography color="text.secondary">
                      No daybook entries found. Click "Add Entry" to record daily transactions.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                entries.map((entry) => (
                  <TableRow key={entry.id} hover>
                    <TableCell>{formatDate(entry.entry_date)}</TableCell>
                    {showTenantColumn && <TableCell>{entry.tenant_name}</TableCell>}
                    <TableCell>
                      <StatusChip status={entry.entry_type === 'CREDIT' ? 'CREDIT_ENTRY' : 'DEBIT'} />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{entry.category}</Typography>
                      {entry.category === 'Other' && entry.other_category_details && (
                        <Typography variant="caption" color="text.secondary">
                          {entry.other_category_details}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {entry.title}
                      </Typography>
                      {entry.notes && (
                        <Typography variant="caption" color="text.secondary">
                          {entry.notes}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{entry.party_name || '—'}</TableCell>
                    <TableCell>{PAYMENT_MODE_LABELS[entry.payment_mode] || entry.payment_mode}</TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        fontWeight: 700,
                        color: entry.entry_type === 'CREDIT' ? 'success.main' : 'error.main',
                      }}
                    >
                      {entry.entry_type === 'CREDIT' ? '+' : '-'} {formatCurrency(entry.amount)}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Edit Entry">
                        <IconButton size="small" onClick={() => openEdit(entry)}>
                          <EditRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete Entry">
                        <IconButton size="small" color="error" onClick={() => setDeleteConfirm({ open: true, entry, loading: false })}>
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

      {/* Add / Edit Entry Popup */}
      <Dialog open={modal.open} onClose={() => setModal({ open: false, editing: null })} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{modal.editing ? 'Edit Daybook Entry' : 'Add Daybook Entry'}</DialogTitle>
          <DialogContent dividers>
            <Grid container spacing={2} sx={{ pt: 0.5 }}>
              {isSuperAdmin && !modal.editing && (
                <Grid item xs={12}>
                  <TextField
                    select
                    label="Recorded For"
                    value={form.tenant_id || ''}
                    onChange={(e) => setForm({ ...form, tenant_id: e.target.value })}
                  >
                    <MenuItem value="">Head Office</MenuItem>
                    {yards.map((y) => (
                      <MenuItem key={y.id} value={String(y.id)}>
                        {y.business_name}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              )}
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Transaction Type *"
                  value={form.entry_type}
                  onChange={(e) => setForm({ ...form, entry_type: e.target.value })}
                >
                  <MenuItem value="DEBIT">Debit — Money Paid Out (Expense)</MenuItem>
                  <MenuItem value="CREDIT">Credit — Money Received In</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Date *"
                  type="date"
                  value={form.entry_date}
                  onChange={(e) => setForm({ ...form, entry_date: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Category *"
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value,
                      other_category_details: e.target.value === 'Other' ? form.other_category_details : '',
                    })
                  }
                >
                  {ACCOUNTING_CATEGORIES.map((cat) => (
                    <MenuItem key={cat} value={cat}>
                      {cat}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Amount (₹) *"
                  type="number"
                  inputProps={{ step: '0.01', min: '0.01' }}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </Grid>
              {form.category === 'Other' && (
                <Grid item xs={12}>
                  <TextField
                    label="Specify Other Category Details *"
                    placeholder="e.g., Security uniform, Gate repair, Legal fee..."
                    value={form.other_category_details}
                    onChange={(e) => setForm({ ...form, other_category_details: e.target.value })}
                    required
                  />
                </Grid>
              )}
              <Grid item xs={12}>
                <TextField
                  label="Description *"
                  placeholder="e.g., Staff lunch, Local festival donation, Diesel for tipper..."
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Payment Mode"
                  value={form.payment_mode}
                  onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                >
                  {PAYMENT_MODES.map((m) => (
                    <MenuItem key={m} value={m}>
                      {PAYMENT_MODE_LABELS[m]}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Paid To / Received From"
                  value={form.party_name}
                  onChange={(e) => setForm({ ...form, party_name: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Bill / Reference #"
                  value={form.reference_no}
                  onChange={(e) => setForm({ ...form, reference_no: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setModal({ open: false, editing: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Saving...' : 'Save Entry'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Entry"
        message={`Soft delete "${deleteConfirm.entry?.title}" (${formatCurrency(deleteConfirm.entry?.amount)})?`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, entry: null, loading: false })}
        onConfirm={handleDelete}
      />

      <PrintReportDialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Print Accounting / Daybook Report"
        endpoint="/api/reports/accounting/pdf"
        showDateRange
        initialFilters={{
          search,
          type: typeFilter,
          category: categoryFilter,
          paymentMode: '',
          partyName: '',
          from: fromDate,
          to: toDate,
        }}
        fields={[
          {
            name: 'type',
            label: 'Entry Type',
            type: 'select',
            options: [
              { value: '', label: 'All Entries' },
              { value: 'DEBIT', label: 'Debit (Money Out)' },
              { value: 'CREDIT', label: 'Credit (Money In)' },
            ],
          },
          {
            name: 'category',
            label: 'Category',
            type: 'select',
            options: [
              { value: '', label: 'All Categories' },
              ...ACCOUNTING_CATEGORIES.map((c) => ({ value: c, label: c })),
            ],
          },
          {
            name: 'paymentMode',
            label: 'Payment Mode',
            type: 'select',
            options: [
              { value: '', label: 'All Modes' },
              ...PAYMENT_MODES.map((m) => ({ value: m, label: PAYMENT_MODE_LABELS[m] })),
            ],
          },
          {
            name: 'partyName',
            label: 'Paid To / Received From',
            placeholder: 'Filter by person or shop name',
          },
        ]}
      />
    </Box>
  );
}
