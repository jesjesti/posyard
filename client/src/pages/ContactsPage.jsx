import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Paper, Tab, Tabs } from '@mui/material';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import DirectionsCarFilledRoundedIcon from '@mui/icons-material/DirectionsCarFilledRounded';
import CustomersPage from './CustomersPage';
import VendorsPage from './VendorsPage';
import VehiclesPage from './VehiclesPage';

const TABS = [
  { key: 'customers', label: 'Customers', path: '/customers', icon: <PeopleAltRoundedIcon fontSize="small" /> },
  { key: 'vendors', label: 'Vendors', path: '/vendors', icon: <LocalShippingRoundedIcon fontSize="small" /> },
  { key: 'vehicles', label: 'Transport Vehicles', path: '/vehicles', icon: <DirectionsCarFilledRoundedIcon fontSize="small" /> },
];

export default function ContactsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const currentIndex = location.pathname.startsWith('/vendors')
    ? 1
    : location.pathname.startsWith('/vehicles')
    ? 2
    : 0;

  return (
    <Box>
      <Paper variant="outlined" sx={{ mb: 2, overflow: 'hidden' }}>
        <Tabs
          value={currentIndex}
          onChange={(_, idx) => navigate(TABS[idx].path)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ px: 1, bgcolor: 'background.paper' }}
        >
          {TABS.map((t) => (
            <Tab
              key={t.key}
              icon={t.icon}
              iconPosition="start"
              label={t.label}
              sx={{ fontWeight: 700, minHeight: 50 }}
            />
          ))}
        </Tabs>
      </Paper>

      {currentIndex === 0 && <CustomersPage />}
      {currentIndex === 1 && <VendorsPage />}
      {currentIndex === 2 && <VehiclesPage />}
    </Box>
  );
}
