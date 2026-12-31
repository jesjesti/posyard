import { useState } from 'react';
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const emptyForm = {
  name: '',
  business_name: '',
  email: '',
  password: '',
  phone: '',
  gst_number: '',
  address: '',
};

export default function TenantsDialog({ open, onClose }) {
  const { tenants, fetchTenants, setSelectedTenantId } = useAuth();
  const { showSuccess, showError } = useToast();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/auth/tenants', form);
      showSuccess('Tenant user account created successfully.');
      setForm(emptyForm);
      setShowCreate(false);
      await fetchTenants();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h6">Tenant Accounts (Super Admin)</Typography>
          <Typography variant="body2" color="text.secondary">
            Every user account acts as an isolated yard tenant. Click View to inspect their records.
          </Typography>
        </Box>
        <Button
          variant={showCreate ? 'outlined' : 'contained'}
          startIcon={<PersonAddAlt1Icon />}
          onClick={() => setShowCreate((v) => !v)}
        >
          {showCreate ? 'Close Form' : 'New Tenant'}
        </Button>
      </DialogTitle>
      <DialogContent dividers>
        {showCreate && (
          <Paper variant="outlined" sx={{ p: 2.5, mb: 3, bgcolor: '#F8FAFC' }} component="form" onSubmit={handleCreate}>
            <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2 }}>
              Create New Tenant User
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Owner / User Name *"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Yard / Business Name *"
                  value={form.business_name}
                  onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Login Email *"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Password *"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  helperText="Minimum 6 characters"
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="GST Number"
                  value={form.gst_number}
                  onChange={(e) => setForm({ ...form, gst_number: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Grid>
            </Grid>
            <Stack direction="row" justifyContent="flex-end" spacing={1.5} sx={{ mt: 2 }}>
              <Button variant="outlined" color="inherit" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" disabled={saving}>
                {saving ? 'Creating...' : 'Create Account'}
              </Button>
            </Stack>
          </Paper>
        )}

        {tenants.length === 0 ? (
          <Alert severity="info">No tenant accounts found.</Alert>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Business / Yard</TableCell>
                  <TableCell>Owner & Email</TableCell>
                  <TableCell align="center">Products</TableCell>
                  <TableCell align="center">Vendors</TableCell>
                  <TableCell align="center">Customers</TableCell>
                  <TableCell align="center">Sales</TableCell>
                  <TableCell align="right">Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tenants.map((t) => (
                  <TableRow key={t.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography fontWeight={600} variant="body2">
                          {t.business_name}
                        </Typography>
                        {t.is_super_admin && <Chip label="Super Admin" size="small" color="secondary" />}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{t.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {t.email}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">{t.stats?.products ?? 0}</TableCell>
                    <TableCell align="center">{t.stats?.vendors ?? 0}</TableCell>
                    <TableCell align="center">{t.stats?.customers ?? 0}</TableCell>
                    <TableCell align="center">{t.stats?.sales ?? 0}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                          setSelectedTenantId(String(t.id));
                          onClose();
                        }}
                      >
                        Switch View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DialogContent>
      <Divider />
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} variant="contained">
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
}
