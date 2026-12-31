import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import PictureAsPdfRoundedIcon from '@mui/icons-material/PictureAsPdfRounded';
import { useAuth } from '../context/AuthContext';

function iso(d) {
  return d.toISOString().slice(0, 10);
}

function presetRange(preset) {
  const now = new Date();
  if (preset === 'today') {
    const t = iso(now);
    return { from: t, to: t };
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

/**
 * Reusable popup to choose report filters / date range and open a formatted tabular PDF.
 *
 * Props:
 * - open, onClose
 * - title: dialog heading (e.g. "Print Sales Report")
 * - endpoint: e.g. "/api/reports/sales/pdf"
 * - showDateRange: boolean
 * - initialFilters: object pre-populated when opened
 * - fields: array of { name, label, type?: 'select'|'text', options?: [{ value, label }] }
 */
export default function PrintReportDialog({
  open,
  onClose,
  title = 'Print PDF Report',
  endpoint,
  showDateRange = false,
  initialFilters = {},
  fields = [],
}) {
  const { isSuperAdmin, yards, selectedTenantId } = useAuth();
  const [filters, setFilters] = useState({});

  useEffect(() => {
    if (open) {
      setFilters({
        tenantId: isSuperAdmin ? selectedTenantId : undefined,
        from: '',
        to: '',
        search: '',
        ...initialFilters,
      });
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGenerate = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && !(k === 'tenantId' && v === 'all')) {
        params.set(k, String(v));
      }
    });
    const qs = params.toString();
    const url = qs ? `${endpoint}?${qs}` : endpoint;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleGenerate}>
        <DialogTitle sx={{ fontWeight: 700 }}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <PictureAsPdfRoundedIcon color="secondary" />
            <Box>
              <Typography variant="h6" sx={{ lineHeight: 1.2 }}>
                {title}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Choose filters below to generate a printable tabular PDF
              </Typography>
            </Box>
          </Stack>
        </DialogTitle>

        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 0.5 }}>
            {isSuperAdmin && (
              <Grid item xs={12}>
                <TextField
                  select
                  label="Yard / Scope"
                  value={filters.tenantId || 'all'}
                  onChange={(e) => setFilters({ ...filters, tenantId: e.target.value })}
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

            {showDateRange && (
              <>
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>
                    QUICK DATE RANGE
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {[
                      { id: 'today', label: 'Today' },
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
                        onClick={() => setFilters((prev) => ({ ...prev, ...presetRange(p.id) }))}
                      />
                    ))}
                  </Stack>
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    label="From Date"
                    type="date"
                    value={filters.from || ''}
                    onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="To Date"
                    type="date"
                    value={filters.to || ''}
                    onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
              </>
            )}

            {fields.map((field) => (
              <Grid item xs={12} sm={field.fullWidth ? 12 : 6} key={field.name}>
                {field.type === 'select' ? (
                  <TextField
                    select
                    label={field.label}
                    value={filters[field.name] ?? ''}
                    onChange={(e) => setFilters({ ...filters, [field.name]: e.target.value })}
                  >
                    {field.options.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </TextField>
                ) : (
                  <TextField
                    label={field.label}
                    placeholder={field.placeholder || ''}
                    value={filters[field.name] ?? ''}
                    onChange={(e) => setFilters({ ...filters, [field.name]: e.target.value })}
                  />
                )}
              </Grid>
            ))}

            <Grid item xs={12}>
              <TextField
                label="Search Keyword (Optional)"
                placeholder="Filter rows by name, number, notes..."
                value={filters.search || ''}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" variant="outlined">
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="secondary" startIcon={<PictureAsPdfRoundedIcon />}>
            Generate PDF
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
