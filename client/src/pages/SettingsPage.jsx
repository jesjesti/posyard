import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControlLabel,
  Grid,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import SupervisorAccountRoundedIcon from '@mui/icons-material/SupervisorAccountRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import PageHeader from '../components/PageHeader';
import TenantsDialog from '../components/TenantsDialog';
import PrinterSettingsCard from '../components/PrinterSettingsCard';
import { useThemeMode } from '../context/ThemeModeContext';
import { useAuth } from '../context/AuthContext';
import { useAppSettings } from '../context/AppSettingsContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../api/client';

export default function SettingsPage() {
  const { isDark, toggleMode } = useThemeMode();
  const { isSuperAdmin, yards } = useAuth();
  const { businessName, updateBusinessName } = useAppSettings();
  const { showSuccess, showError } = useToast();
  const [tenantsOpen, setTenantsOpen] = useState(false);
  const [draftBusinessName, setDraftBusinessName] = useState(businessName || 'Default');
  const [savingBusinessName, setSavingBusinessName] = useState(false);

  useEffect(() => {
    setDraftBusinessName(businessName || 'Default');
  }, [businessName]);

  const handleSaveBusinessName = async (e) => {
    e.preventDefault();
    const trimmed = String(draftBusinessName || '').trim();
    if (!trimmed) {
      showError('Business name cannot be empty.');
      return;
    }
    setSavingBusinessName(true);
    try {
      await updateBusinessName(trimmed);
      showSuccess('Business name updated across all yards and logins.');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSavingBusinessName(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Settings"
        subtitle={
          isSuperAdmin
            ? 'Manage yards & user accounts, thermal printer setup, appearance, and application preferences.'
            : 'Configure thermal printer agent, gate pass layout, appearance, and application preferences.'
        }
      />

      <Grid container spacing={2.5}>
        {/* Global Business Name (All Tenants & Logins) */}
        <Grid item xs={12}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'stretch', md: 'center' }}
                spacing={2}
                component={isSuperAdmin ? 'form' : 'div'}
                onSubmit={isSuperAdmin ? handleSaveBusinessName : undefined}
              >
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" sx={{ mb: 0.75 }}>
                    <StorefrontRoundedIcon color="primary" />
                    <Typography variant="h6">Business Name</Typography>
                    <Chip
                      label={isSuperAdmin ? 'Applies to All Yards & Logins' : 'Managed by Head Office'}
                      color={isSuperAdmin ? 'primary' : 'default'}
                      size="small"
                      variant="outlined"
                    />
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    Shown across the entire application (bottom-left sidebar, login screen, and browser title) for every yard and user login.
                  </Typography>
                </Box>

                {isSuperAdmin ? (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ minWidth: { md: 390 } }}>
                    <TextField
                      label="Business Name"
                      value={draftBusinessName}
                      onChange={(e) => setDraftBusinessName(e.target.value)}
                      inputProps={{ maxLength: 150 }}
                      required
                      fullWidth
                    />
                    <Button
                      type="submit"
                      variant="contained"
                      startIcon={<SaveRoundedIcon />}
                      disabled={
                        savingBusinessName ||
                        !draftBusinessName.trim() ||
                        draftBusinessName.trim() === (businessName || 'Default')
                      }
                      sx={{ height: 42, whiteSpace: 'nowrap', flexShrink: 0 }}
                    >
                      {savingBusinessName ? 'Saving...' : 'Save'}
                    </Button>
                  </Stack>
                ) : (
                  <Box
                    sx={{
                      px: 2,
                      py: 1.25,
                      borderRadius: 2,
                      border: 1,
                      borderColor: 'divider',
                      bgcolor: 'background.subtle',
                      minWidth: { md: 240 },
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.1 }}>
                      Current Business Name
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={700} noWrap>
                      {businessName || 'Default'}
                    </Typography>
                  </Box>
                )}
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        {/* Manage Yards (Super Admin only) */}
        {isSuperAdmin && (
          <Grid item xs={12}>
            <Card sx={{ borderColor: 'secondary.main', borderWidth: 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  justifyContent="space-between"
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                  spacing={2}
                >
                  <Box>
                    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 0.75 }}>
                      <SupervisorAccountRoundedIcon color="secondary" />
                      <Typography variant="h6">Manage Yards & User Accounts</Typography>
                      <Chip label="Head Office Only" color="secondary" size="small" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Create new yard login accounts, edit yard details, reset passwords for any user, or deactivate yards. Currently{' '}
                      <strong>{yards.length}</strong> active yard account(s).
                    </Typography>
                  </Box>
                  <Button
                    variant="contained"
                    color="secondary"
                    size="large"
                    startIcon={<SupervisorAccountRoundedIcon />}
                    onClick={() => setTenantsOpen(true)}
                    sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                  >
                    Manage Yards
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* Thermal Printer & Gate Pass Settings */}
        <Grid item xs={12}>
          <PrinterSettingsCard />
        </Grid>

        {/* Appearance */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1.5 }}>
                <DarkModeRoundedIcon color="primary" />
                <Typography variant="h6">Appearance</Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Switch between light and dark mode. Your preference is saved automatically on this device.
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <FormControlLabel
                control={<Switch checked={isDark} onChange={toggleMode} color="secondary" />}
                label={
                  <Typography fontWeight={600}>
                    {isDark ? 'Dark Mode Enabled' : 'Light Mode (Default)'}
                  </Typography>
                }
              />
            </CardContent>
          </Card>
        </Grid>

        {/* General Application Preferences (Placeholder) */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <TuneRoundedIcon color="action" />
                  <Typography variant="h6">Application Preferences</Typography>
                </Stack>
                <Chip label="Coming Soon" size="small" variant="outlined" />
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Additional yard defaults, backup options, and notification rules will be configurable here later.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {isSuperAdmin && <TenantsDialog open={tenantsOpen} onClose={() => setTenantsOpen(false)} />}
    </Box>
  );
}
