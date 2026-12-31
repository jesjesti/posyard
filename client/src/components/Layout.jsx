import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  FormControl,
  IconButton,
  InputLabel,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import DirectionsCarFilledRoundedIcon from '@mui/icons-material/DirectionsCarFilledRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import SupervisorAccountRoundedIcon from '@mui/icons-material/SupervisorAccountRounded';
import FoundationRoundedIcon from '@mui/icons-material/FoundationRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import { Tooltip } from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { useThemeMode } from '../context/ThemeModeContext';
import { useCashCheck } from '../context/CashCheckContext';
import TenantsDialog from './TenantsDialog';
import MorningCashCheckDialog from './MorningCashCheckDialog';

const DRAWER_WIDTH = 256;

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/', icon: <DashboardRoundedIcon /> },
  { label: 'Sales & Billing', path: '/sales', icon: <PointOfSaleRoundedIcon /> },
  { label: 'Products & Stock', path: '/products', icon: <Inventory2RoundedIcon /> },
  { label: 'Purchase Orders', path: '/purchases', icon: <ReceiptLongRoundedIcon /> },
  { label: 'Transport Vehicles', path: '/vehicles', icon: <DirectionsCarFilledRoundedIcon /> },
  { label: 'Vendors', path: '/vendors', icon: <LocalShippingRoundedIcon /> },
  { label: 'Customers', path: '/customers', icon: <PeopleAltRoundedIcon /> },
  { label: 'Accounting', path: '/accounting', icon: <AccountBalanceWalletRoundedIcon /> },
  { label: 'Reports', path: '/reports', icon: <AssessmentRoundedIcon /> },
  { label: 'Settings', path: '/settings', icon: <SettingsRoundedIcon /> },
];

export default function Layout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [tenantsOpen, setTenantsOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, isSuperAdmin, yards, selectedTenantId, setSelectedTenantId } = useAuth();
  const { isDark, toggleMode } = useThemeMode();
  const { cashCheckPending, cashDayClosed, openCashDialog } = useCashCheck();

  const handleNav = (path) => {
    navigate(path);
    if (isMobile) setMobileOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', bgcolor: '#142740', color: '#FFFFFF' }}>
      <Box sx={{ px: 2.5, py: 2.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: 2.5,
            bgcolor: '#D97706',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FFFFFF',
            flexShrink: 0,
          }}
        >
          <FoundationRoundedIcon />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" sx={{ lineHeight: 1.1, fontSize: '1.15rem', color: '#FFFFFF' }}>
            PosYard
          </Typography>
          <Typography variant="caption" sx={{ color: '#94A3B8' }} noWrap>
            Building Materials POS
          </Typography>
        </Box>
      </Box>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)' }} />

      <List sx={{ px: 1.5, py: 2, flexGrow: 1 }}>
        {NAV_ITEMS.map((item) => {
          const active = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);
          return (
            <ListItemButton
              key={item.path}
              onClick={() => handleNav(item.path)}
              selected={active}
              sx={{
                mb: 0.75,
                borderRadius: 2.5,
                py: 1.2,
                px: 1.75,
                color: active ? '#FFFFFF' : '#CBD5E1',
                bgcolor: active ? 'rgba(217, 119, 6, 0.22)' : 'transparent',
                '&.Mui-selected': {
                  bgcolor: 'rgba(217, 119, 6, 0.25)',
                  borderLeft: '3px solid #F59E0B',
                  '&:hover': { bgcolor: 'rgba(217, 119, 6, 0.32)' },
                },
                '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' },
              }}
            >
              <ListItemIcon sx={{ minWidth: 40, color: active ? '#FBBF24' : '#94A3B8' }}>{item.icon}</ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontWeight: active ? 700 : 500, fontSize: '0.92rem' }}
              />
            </ListItemButton>
          );
        })}

        {isSuperAdmin && (
          <>
            <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)', my: 1.5 }} />
            <ListItemButton
              onClick={() => {
                setTenantsOpen(true);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                borderRadius: 2.5,
                py: 1.2,
                px: 1.75,
                color: '#FDE68A',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
              }}
            >
              <ListItemIcon sx={{ minWidth: 40, color: '#FBBF24' }}>
                <SupervisorAccountRoundedIcon />
              </ListItemIcon>
              <ListItemText primary="Manage Yards" primaryTypographyProps={{ fontWeight: 600, fontSize: '0.92rem' }} />
            </ListItemButton>
          </>
        )}
      </List>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)' }} />
      <Box sx={{ p: 2 }}>
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Avatar sx={{ bgcolor: '#2F5585', width: 38, height: 38, fontWeight: 700, fontSize: '0.95rem' }}>
            {(user?.name || 'U')[0].toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography variant="body2" fontWeight={600} noWrap sx={{ color: '#FFFFFF' }}>
              {user?.name}
            </Typography>
            <Typography variant="caption" noWrap sx={{ color: '#94A3B8', display: 'block' }}>
              @{user?.username}
            </Typography>
          </Box>
        </Stack>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
        }}
      >
        <Toolbar sx={{ justifyContent: 'space-between', gap: 1, minHeight: { xs: 56, sm: 64 } }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0, flex: '1 1 auto' }}>
            {isMobile && (
              <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Open menu">
                <MenuIcon />
              </IconButton>
            )}
            <Typography variant="subtitle1" fontWeight={700} color="text.primary" noWrap sx={{ minWidth: 0 }}>
              {user?.business_name}
            </Typography>
            {isSuperAdmin && (
              <Chip label="Head Office" color="secondary" size="small" sx={{ display: { xs: 'none', sm: 'inline-flex' } }} />
            )}
          </Stack>

          <Stack direction="row" alignItems="center" spacing={1} sx={{ flexShrink: 0 }}>
            {!isSuperAdmin && (
              isMobile ? (
                <Tooltip title={cashDayClosed ? 'Cash Drawer Closed ✓ (Edit)' : cashCheckPending ? 'Open Cash Drawer (Mark Petty Cash)' : 'Cash Drawer (Close Day)'}>
                  <IconButton
                    onClick={() => openCashDialog()}
                    color={cashDayClosed ? 'success' : cashCheckPending ? 'warning' : 'primary'}
                    aria-label="Cash Drawer"
                    sx={{
                      border: 1,
                      borderColor: cashDayClosed ? 'success.main' : cashCheckPending ? 'warning.main' : 'primary.main',
                      borderRadius: '10px',
                      width: 38,
                      height: 38,
                    }}
                  >
                    <AccountBalanceWalletRoundedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              ) : (
                <Button
                  size="small"
                  variant={cashCheckPending ? 'contained' : 'outlined'}
                  color={cashDayClosed ? 'success' : cashCheckPending ? 'warning' : 'primary'}
                  startIcon={<AccountBalanceWalletRoundedIcon />}
                  onClick={() => openCashDialog()}
                  sx={{ fontWeight: 700, whiteSpace: 'nowrap', height: 38, borderRadius: '10px' }}
                >
                  {cashDayClosed ? 'Cash Drawer Closed ✓' : cashCheckPending ? 'Cash Drawer (!)' : 'Cash Drawer'}
                </Button>
              )
            )}

            {isSuperAdmin && !isMobile && (
              <FormControl size="small" sx={{ minWidth: 220 }}>
                <InputLabel id="tenant-filter-label">Viewing Yard</InputLabel>
                <Select
                  labelId="tenant-filter-label"
                  label="Viewing Yard"
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                >
                  <MenuItem value="all">All Yards (Consolidated)</MenuItem>
                  {yards.map((t) => (
                    <MenuItem key={t.id} value={String(t.id)}>
                      {t.business_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <Tooltip title="Help & User Guide (English / മലയാളം)">
              {isMobile ? (
                <IconButton
                  onClick={() => navigate('/help')}
                  color="primary"
                  aria-label="Help Guide"
                  sx={{
                    border: 1,
                    borderColor: 'primary.main',
                    borderRadius: '10px',
                    width: 38,
                    height: 38,
                  }}
                >
                  <HelpOutlineRoundedIcon fontSize="small" />
                </IconButton>
              ) : (
                <Button
                  size="small"
                  variant={location.pathname === '/help' ? 'contained' : 'outlined'}
                  color="primary"
                  startIcon={<HelpOutlineRoundedIcon />}
                  onClick={() => navigate('/help')}
                  sx={{ fontWeight: 700, whiteSpace: 'nowrap', height: 38, borderRadius: '10px' }}
                >
                  Help
                </Button>
              )}
            </Tooltip>

            <Tooltip title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
              {isMobile ? (
                <IconButton
                  onClick={toggleMode}
                  color={isDark ? 'warning' : 'primary'}
                  aria-label="Toggle theme"
                  sx={{
                    border: 1,
                    borderColor: isDark ? 'warning.main' : 'primary.main',
                    borderRadius: '10px',
                    width: 38,
                    height: 38,
                  }}
                >
                  {isDark ? <LightModeRoundedIcon fontSize="small" /> : <DarkModeRoundedIcon fontSize="small" />}
                </IconButton>
              ) : (
                <Button
                  size="small"
                  variant="outlined"
                  color={isDark ? 'warning' : 'primary'}
                  startIcon={isDark ? <LightModeRoundedIcon /> : <DarkModeRoundedIcon />}
                  onClick={toggleMode}
                  sx={{
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    height: 38,
                    borderRadius: '10px',
                  }}
                >
                  {isDark ? 'Light' : 'Dark'}
                </Button>
              )}
            </Tooltip>

            {isMobile ? (
              <Tooltip title="Logout">
                <IconButton
                  onClick={handleLogout}
                  color="error"
                  aria-label="Logout"
                  sx={{
                    border: 1,
                    borderColor: 'error.main',
                    borderRadius: '10px',
                    width: 38,
                    height: 38,
                  }}
                >
                  <LogoutRoundedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            ) : (
              <Button
                size="small"
                variant="outlined"
                color="error"
                startIcon={<LogoutRoundedIcon />}
                onClick={handleLogout}
                sx={{ fontWeight: 700, whiteSpace: 'nowrap', height: 38, borderRadius: '10px' }}
              >
                Logout
              </Button>
            )}
          </Stack>
        </Toolbar>

        {isSuperAdmin && isMobile && (
          <Box sx={{ px: 2, pb: 1.25 }}>
            <FormControl size="small" fullWidth>
              <InputLabel id="mobile-tenant-filter-label">Viewing Yard</InputLabel>
              <Select
                labelId="mobile-tenant-filter-label"
                label="Viewing Yard"
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
              >
                <MenuItem value="all">All Yards (Consolidated)</MenuItem>
                {yards.map((t) => (
                  <MenuItem key={t.id} value={String(t.id)}>
                    {t.business_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        )}
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={isMobile ? 'temporary' : 'permanent'}
          open={isMobile ? mobileOpen : true}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: DRAWER_WIDTH,
              border: 'none',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          pt: isSuperAdmin && isMobile ? 16 : { xs: 9.5, sm: 10 },
          pb: 5,
          px: { xs: 1.5, sm: 3, lg: 4 },
        }}
      >
        <Outlet />
      </Box>

      {isSuperAdmin && <TenantsDialog open={tenantsOpen} onClose={() => setTenantsOpen(false)} />}
      {!isSuperAdmin && <MorningCashCheckDialog />}
    </Box>
  );
}
