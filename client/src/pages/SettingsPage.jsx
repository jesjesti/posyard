import { useState } from 'react';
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
  Typography,
} from '@mui/material';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import SupervisorAccountRoundedIcon from '@mui/icons-material/SupervisorAccountRounded';
import PageHeader from '../components/PageHeader';
import TenantsDialog from '../components/TenantsDialog';
import { useThemeMode } from '../context/ThemeModeContext';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { isDark, toggleMode } = useThemeMode();
  const { isSuperAdmin, yards } = useAuth();
  const [tenantsOpen, setTenantsOpen] = useState(false);

  return (
    <Box>
      <PageHeader
        title="Settings"
        subtitle={
          isSuperAdmin
            ? 'Manage yards & user accounts, appearance, printer defaults, and application preferences.'
            : 'Manage appearance, printer configuration, and future application preferences.'
        }
      />

      <Grid container spacing={2.5}>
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

        {/* Printer Configuration (Placeholder) */}
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <PrintRoundedIcon color="action" />
                  <Typography variant="h6">Printer Settings</Typography>
                </Stack>
                <Chip label="Coming Soon" size="small" variant="outlined" />
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Thermal / A4 printer defaults, paper size, copies count, and receipt header/footer configuration will be added here.
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* General Application Preferences (Placeholder) */}
        <Grid item xs={12}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <TuneRoundedIcon color="action" />
                  <Typography variant="h6">Application Preferences</Typography>
                </Stack>
                <Chip label="Coming Soon" size="small" variant="outlined" />
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Additional yard defaults, gatepass templates, backup options, and notification rules will be configurable here later.
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {isSuperAdmin && <TenantsDialog open={tenantsOpen} onClose={() => setTenantsOpen(false)} />}
    </Box>
  );
}
