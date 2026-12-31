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
  IconButton,
  Paper,
  Stack,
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
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import api, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from './ConfirmDialog';

const emptyForm = {
  name: '',
  business_name: '',
  username: '',
  password: '',
  phone: '',
  address: '',
};

export default function TenantsDialog({ open, onClose }) {
  const { tenants, fetchTenants, setSelectedTenantId } = useAuth();
  const { showSuccess, showError } = useToast();
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, tenant: null, loading: false });
  const [resetModal, setResetModal] = useState({ open: false, user: null });
  const [resetForm, setResetForm] = useState({ password: '', confirm: '' });
  const [resetting, setResetting] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (t) => {
    setEditing(t);
    setForm({
      name: t.name || '',
      business_name: t.business_name || '',
      username: t.username || '',
      password: '',
      phone: t.phone || '',
      address: t.address || '',
    });
    setShowForm(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/auth/tenants/${editing.id}`, form);
        showSuccess('Yard account updated.');
      } else {
        await api.post('/auth/tenants', form);
        showSuccess('Yard account created successfully.');
      }
      setForm(emptyForm);
      setEditing(null);
      setShowForm(false);
      await fetchTenants();
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteConfirm((p) => ({ ...p, loading: true }));
    try {
      await api.delete(`/auth/tenants/${deleteConfirm.tenant.id}`);
      showSuccess('Yard account deleted.');
      setDeleteConfirm({ open: false, tenant: null, loading: false });
      await fetchTenants();
    } catch (err) {
      showError(getErrorMessage(err));
      setDeleteConfirm((p) => ({ ...p, loading: false }));
    }
  };

  const openResetPassword = (t) => {
    setResetForm({ password: '', confirm: '' });
    setResetModal({ open: true, user: t });
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (resetForm.password !== resetForm.confirm) {
      showError('Passwords do not match.');
      return;
    }
    setResetting(true);
    try {
      const { data } = await api.post(`/auth/tenants/${resetModal.user.id}/reset-password`, {
        password: resetForm.password,
      });
      showSuccess(data.message || 'Password reset successfully.');
      setResetModal({ open: false, user: null });
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6">Manage Yards (Head Office)</Typography>
            <Typography variant="body2" color="text.secondary">
              Create and manage yard login accounts using simple usernames.
            </Typography>
          </Box>
          <Button
            variant={showForm ? 'outlined' : 'contained'}
            startIcon={<PersonAddAlt1Icon />}
            onClick={() => (showForm ? setShowForm(false) : openCreate())}
          >
            {showForm ? 'Close Form' : 'New Yard'}
          </Button>
        </DialogTitle>
        <DialogContent dividers>
          {showForm && (
            <Paper variant="outlined" sx={{ p: 2.5, mb: 3, bgcolor: 'background.subtle' }} component="form" onSubmit={handleSave}>
              <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2 }}>
                {editing ? `Edit Yard: ${editing.business_name}` : 'Create New Yard Account'}
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Owner / Manager Name *"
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
                    label="Login Username *"
                    value={form.username}
                    disabled={Boolean(editing)}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    helperText="No email required (letters/numbers only)"
                    required
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label={editing ? 'New Password (optional)' : 'Password *'}
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    helperText={editing ? 'Leave blank to keep current password' : 'Minimum 6 characters'}
                    required={!editing}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </Grid>
              </Grid>
              <Stack direction="row" justifyContent="flex-end" spacing={1.5} sx={{ mt: 2 }}>
                <Button variant="outlined" color="inherit" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="contained" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Update Yard' : 'Create Yard'}
                </Button>
              </Stack>
            </Paper>
          )}

          {tenants.length === 0 ? (
            <Alert severity="info">No yard accounts found.</Alert>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Yard / Office</TableCell>
                    <TableCell>Name & Username</TableCell>
                    <TableCell align="center">Purchases</TableCell>
                    <TableCell align="center">Sales</TableCell>
                    <TableCell align="right">Actions</TableCell>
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
                          {t.is_super_admin && <Chip label="Head Office" size="small" color="secondary" />}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{t.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          @{t.username}
                        </Typography>
                      </TableCell>
                      <TableCell align="center">{t.is_super_admin ? '—' : t.stats?.purchases ?? 0}</TableCell>
                      <TableCell align="center">{t.is_super_admin ? '—' : t.stats?.sales ?? 0}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {!t.is_super_admin && (
                          <Button
                            size="small"
                            variant="outlined"
                            sx={{ mr: 0.75 }}
                            onClick={() => {
                              setSelectedTenantId(String(t.id));
                              onClose();
                            }}
                          >
                            View Yard
                          </Button>
                        )}
                        <Tooltip title="Reset Password">
                          <IconButton size="small" color="secondary" onClick={() => openResetPassword(t)}>
                            <KeyRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Edit Account">
                          <IconButton size="small" onClick={() => openEdit(t)}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        {!t.is_super_admin && (
                          <Tooltip title="Delete Yard">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setDeleteConfirm({ open: true, tenant: t, loading: false })}
                            >
                              <DeleteRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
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

      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Yard Account"
        message={`Soft delete yard "${deleteConfirm.tenant?.business_name}"? They will no longer be able to sign in.`}
        confirmLabel="Delete"
        loading={deleteConfirm.loading}
        onClose={() => setDeleteConfirm({ open: false, tenant: null, loading: false })}
        onConfirm={handleDelete}
      />

      <Dialog open={resetModal.open} onClose={() => setResetModal({ open: false, user: null })} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleResetPassword}>
          <DialogTitle sx={{ fontWeight: 700 }}>Reset Password</DialogTitle>
          <DialogContent dividers>
            <Alert severity="info" sx={{ mb: 2 }}>
              Resetting password for <strong>{resetModal.user?.name}</strong> (@{resetModal.user?.username})
            </Alert>
            <Stack spacing={2}>
              <TextField
                label="New Password *"
                type="password"
                value={resetForm.password}
                onChange={(e) => setResetForm({ ...resetForm, password: e.target.value })}
                helperText="Minimum 6 characters"
                autoFocus
                required
              />
              <TextField
                label="Confirm New Password *"
                type="password"
                value={resetForm.confirm}
                onChange={(e) => setResetForm({ ...resetForm, confirm: e.target.value })}
                required
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setResetModal({ open: false, user: null })} color="inherit" variant="outlined">
              Cancel
            </Button>
            <Button type="submit" variant="contained" color="secondary" disabled={resetting}>
              {resetting ? 'Resetting...' : 'Reset Password'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  );
}
