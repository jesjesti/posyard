import { useEffect, useState } from 'react';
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
  Menu,
  MenuItem,
  Select,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import FoundationRoundedIcon from '@mui/icons-material/FoundationRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import { useAuth } from '../context/AuthContext';
import { useAppSettings } from '../context/AppSettingsContext';
import { useThemeMode } from '../context/ThemeModeContext';
import { useCashCheck } from '../context/CashCheckContext';
import { usePrinter } from '../context/PrinterContext';
import MorningCashCheckDialog from './MorningCashCheckDialog';
import PrintAgentGuideDialog from './PrintAgentGuideDialog';

const DRAWER_WIDTH = 256;

const NAV_GROUPS = [
  {
    items: [
      { label: 'Dashboard', path: '/', icon: <DashboardRoundedIcon /> },
    ],
  },
  {
    label: 'Daily Work',
    items: [
      { label: 'Sales', path: '/sales', icon: <PointOfSaleRoundedIcon /> },
      { label: 'Purchases', path: '/purchases', icon: <ReceiptLongRoundedIcon /> },
      { label: 'Products & Stock', path: '/products', icon: <Inventory2RoundedIcon /> },
      {
        label: 'Parties & Vehicles',
        path: '/customers',
        matchPaths: ['/customers', '/vendors', '/vehicles', '/contacts'],
        icon: <GroupsRoundedIcon />,
      },
      { label: 'Staff', path: '/staff', icon: <BadgeRoundedIcon /> },
    ],
  },
  {
    label: 'Accounts',
    items: [
      { label: 'Accounting', path: '/accounting', icon: <AccountBalanceWalletRoundedIcon /> },
      { label: 'Reports', path: '/reports', icon: <AssessmentRoundedIcon /> },
    ],
  },
];

function getActivePageTitle(pathname) {
  if (pathname === '/') return 'Dashboard';
  if (pathname.startsWith('/sales')) return 'Sales & Billing';
  if (pathname.startsWith('/purchases')) return 'Purchase Orders';
  if (pathname.startsWith('/products')) return 'Products & Stock';
  if (pathname.startsWith('/customers')) return 'Customers';
  if (pathname.startsWith('/vendors')) return 'Vendors & Suppliers';
  if (pathname.startsWith('/vehicles')) return 'Transport Vehicles';
  if (pathname.startsWith('/contacts')) return 'Parties & Vehicles';
  if (pathname.startsWith('/staff')) return 'Staff Management';
  if (pathname.startsWith('/accounting')) return 'Accounting & Cash Book';
  if (pathname.startsWith('/reports')) return 'Reports Center';
  if (pathname.startsWith('/settings')) return 'Settings';
  if (pathname.startsWith('/help')) return 'Help & User Guide';
  return 'PosYard';
}

export default function Layout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuAnchor, setUserMenuAnchor] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, isSuperAdmin, yards, selectedTenantId, setSelectedTenantId } = useAuth();
  const { businessName } = useAppSettings();
  const { isDark, toggleMode } = useThemeMode();
  const { cashCheckPending, cashDayClosed, openCashDialog } = useCashCheck();
  const { guideOpen, setGuideOpen, openAgentGuide } = usePrinter();

  const activeTitle = getActivePageTitle(location.pathname);

  useEffect(() => {
    document.title = `${activeTitle} — ${businessName || 'PosYard'}`;
  }, [activeTitle, businessName]);

  const handleNav = (path) => {
    navigate(path);
    if (isMobile) setMobileOpen(false);
  };

  const handleLogout = async () => {
    setUserMenuAnchor(null);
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

      <List sx={{ px: 1.5, py: 1.5, flexGrow: 1, overflowY: 'auto' }}>
        {NAV_GROUPS.map((group, gIdx) => (
          <Box key={group.label || `group-${gIdx}`} sx={{ mb: gIdx < NAV_GROUPS.length - 1 ? 1.75 : 0 }}>
            {group.label && (
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  px: 1.75,
                  pb: 0.6,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#64748B',
                }}
              >
                {group.label}
              </Typography>
            )}
            {group.items.map((item) => {
              const active = item.matchPaths
                ? item.matchPaths.some((p) => location.pathname.startsWith(p))
                : item.path === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.path);
              return (
                <ListItemButton
                  key={item.path}
                  onClick={() => handleNav(item.path)}
                  selected={active}
                  sx={{
                    mb: 0.5,
                    borderRadius: 2.5,
                    py: 1.1,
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
                  <ListItemIcon sx={{ minWidth: 38, color: active ? '#FBBF24' : '#94A3B8' }}>{item.icon}</ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{ fontWeight: active ? 700 : 500, fontSize: '0.92rem' }}
                  />
                </ListItemButton>
              );
            })}
          </Box>
        ))}
      </List>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)' }} />
      <Box sx={{ px: 2, py: 2 }}>
        <Tooltip title={businessName || 'Default'} placement="right">
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: 2,
                bgcolor: 'rgba(217, 119, 6, 0.2)',
                border: '1px solid rgba(251, 191, 36, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FBBF24',
                flexShrink: 0,
              }}
            >
              <StorefrontRoundedIcon fontSize="small" />
            </Box>
            <Typography variant="body2" fontWeight={700} noWrap sx={{ color: '#FFFFFF', flexGrow: 1 }}>
              {businessName || 'Default'}
            </Typography>
          </Stack>
        </Tooltip>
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
            <Typography
              variant="h6"
              fontWeight={700}
              color="text.primary"
              noWrap
              sx={{ minWidth: 0, fontSize: { xs: '1.05rem', sm: '1.2rem' } }}
            >
              {activeTitle}
            </Typography>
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
              <FormControl size="small" sx={{ minWidth: 215 }}>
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

            <Tooltip title="Account, Help, Theme & Logout">
              {isMobile ? (
                <IconButton
                  onClick={(e) => setUserMenuAnchor(e.currentTarget)}
                  aria-label="User menu"
                  sx={{
                    p: 0,
                    width: 38,
                    height: 38,
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: '10px',
                  }}
                >
                  <Avatar
                    sx={{
                      width: 30,
                      height: 30,
                      bgcolor: isSuperAdmin ? 'secondary.main' : 'primary.main',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                    }}
                  >
                    {(user?.business_name || user?.username || 'Y')[0].toUpperCase()}
                  </Avatar>
                </IconButton>
              ) : (
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={(e) => setUserMenuAnchor(e.currentTarget)}
                  endIcon={<KeyboardArrowDownRoundedIcon fontSize="small" />}
                  sx={{
                    height: 38,
                    px: 1.25,
                    borderRadius: '10px',
                    borderColor: 'divider',
                    color: 'text.primary',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Avatar
                    sx={{
                      width: 24,
                      height: 24,
                      mr: 1,
                      bgcolor: isSuperAdmin ? 'secondary.main' : 'primary.main',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    {(user?.business_name || user?.username || 'Y')[0].toUpperCase()}
                  </Avatar>
                  <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 150 }}>
                    {user?.business_name || user?.username || 'Account'}
                  </Typography>
                </Button>
              )}
            </Tooltip>

            <Menu
              anchorEl={userMenuAnchor}
              open={Boolean(userMenuAnchor)}
              onClose={() => setUserMenuAnchor(null)}
              transformOrigin={{ horizontal: 'right', vertical: 'top' }}
              anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
              slotProps={{
                paper: {
                  sx: {
                    mt: 1,
                    minWidth: 240,
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2.5,
                  },
                },
              }}
            >
              <Box sx={{ px: 2, py: 1.5 }}>
                <Typography variant="subtitle2" fontWeight={700} noWrap>
                  {user?.business_name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }} noWrap>
                  @{user?.username}
                </Typography>
                <Chip
                  size="small"
                  color={isSuperAdmin ? 'secondary' : 'primary'}
                  variant="outlined"
                  label={isSuperAdmin ? `${user?.business_name || 'Head Office'} • Admin` : user?.business_name}
                />
              </Box>
              <Divider />
              <MenuItem
                selected={location.pathname.startsWith('/settings')}
                onClick={() => {
                  setUserMenuAnchor(null);
                  navigate('/settings');
                }}
                sx={{ py: 1.1 }}
              >
                <ListItemIcon>
                  <SettingsRoundedIcon fontSize="small" color="primary" />
                </ListItemIcon>
                <ListItemText
                  primary="Settings"
                  secondary={isSuperAdmin ? 'Yards, Accounts & Preferences' : 'Printer & Preferences'}
                  primaryTypographyProps={{ fontSize: '0.9rem', fontWeight: 600 }}
                  secondaryTypographyProps={{ fontSize: '0.72rem' }}
                />
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setUserMenuAnchor(null);
                  openAgentGuide();
                }}
                sx={{ py: 1.1 }}
              >
                <ListItemIcon>
                  <DownloadRoundedIcon fontSize="small" color="secondary" />
                </ListItemIcon>
                <ListItemText
                  primary="Download Print Agent"
                  secondary="Thermal printer setup guide"
                  primaryTypographyProps={{ fontSize: '0.9rem', fontWeight: 600 }}
                  secondaryTypographyProps={{ fontSize: '0.72rem' }}
                />
              </MenuItem>
              <MenuItem
                selected={location.pathname === '/help'}
                onClick={() => {
                  setUserMenuAnchor(null);
                  navigate('/help');
                }}
                sx={{ py: 1.1 }}
              >
                <ListItemIcon>
                  <HelpOutlineRoundedIcon fontSize="small" color="primary" />
                </ListItemIcon>
                <ListItemText
                  primary="Help & User Guide"
                  secondary="English / മലയാളം"
                  primaryTypographyProps={{ fontSize: '0.9rem', fontWeight: 600 }}
                  secondaryTypographyProps={{ fontSize: '0.72rem' }}
                />
              </MenuItem>
              <MenuItem
                onClick={() => {
                  toggleMode();
                  setUserMenuAnchor(null);
                }}
                sx={{ py: 1.1 }}
              >
                <ListItemIcon>
                  {isDark ? (
                    <LightModeRoundedIcon fontSize="small" color="warning" />
                  ) : (
                    <DarkModeRoundedIcon fontSize="small" color="primary" />
                  )}
                </ListItemIcon>
                <ListItemText
                  primary={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  primaryTypographyProps={{ fontSize: '0.9rem', fontWeight: 600 }}
                />
              </MenuItem>
              <Divider />
              <MenuItem onClick={handleLogout} sx={{ py: 1.1, color: 'error.main' }}>
                <ListItemIcon>
                  <LogoutRoundedIcon fontSize="small" color="error" />
                </ListItemIcon>
                <ListItemText
                  primary="Logout"
                  primaryTypographyProps={{ fontSize: '0.9rem', fontWeight: 700 }}
                />
              </MenuItem>
            </Menu>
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

      {!isSuperAdmin && <MorningCashCheckDialog />}
      <PrintAgentGuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </Box>
  );
}
