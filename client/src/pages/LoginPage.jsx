import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Grid,
  InputAdornment,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import FoundationRoundedIcon from '@mui/icons-material/FoundationRounded';
import EmailRoundedIcon from '@mui/icons-material/EmailRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/client';

export default function LoginPage() {
  const [tab, setTab] = useState(0); // 0 = Sign in, 1 = Create Account
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [regForm, setRegForm] = useState({
    name: '',
    business_name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(loginForm.email, loginForm.password);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(regForm);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', bgcolor: '#F4F6F9' }}>
      <Grid container sx={{ minHeight: '100vh' }}>
        {/* Left brand panel */}
        <Grid
          item
          xs={12}
          md={5}
          sx={{
            display: { xs: 'none', md: 'flex' },
            flexDirection: 'column',
            justifyContent: 'space-between',
            p: 6,
            background: 'linear-gradient(145deg, #142740 0%, #1E3A5F 60%, #274B7A 100%)',
            color: '#FFFFFF',
          }}
        >
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Box
              sx={{
                width: 46,
                height: 46,
                borderRadius: 2.5,
                bgcolor: '#D97706',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FoundationRoundedIcon sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ color: '#FFFFFF', lineHeight: 1.1 }}>
                PosYard
              </Typography>
              <Typography variant="caption" sx={{ color: '#CBD5E1' }}>
                Building Materials POS
              </Typography>
            </Box>
          </Stack>

          <Box sx={{ my: 'auto' }}>
            <Typography variant="h4" sx={{ color: '#FFFFFF', mb: 2, lineHeight: 1.25 }}>
              Simple yard billing, stock & credit management.
            </Typography>
            <Typography variant="body1" sx={{ color: '#CBD5E1', mb: 4 }}>
              Built for building material yards handling wholesale purchases, retail sales, vehicle dispatch, GST invoices, and daily expenses.
            </Typography>
            <Stack spacing={1.75}>
              {[
                'Quick retail billing with GST toggle & PDF invoice printing',
                'Automatic stock updates from Purchase Orders & Sales',
                'Easy vendor payout & customer credit settlement tracking',
                'Daily accounting daybook for food, fuel, donations & wages',
              ].map((text) => (
                <Stack key={text} direction="row" spacing={1.25} alignItems="center">
                  <CheckCircleRoundedIcon sx={{ color: '#F59E0B', fontSize: 20 }} />
                  <Typography variant="body2" sx={{ color: '#E2E8F0' }}>
                    {text}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </Box>

          <Typography variant="caption" sx={{ color: '#94A3B8' }}>
            Secure tenant-isolated accounts protected by HTTP-only JWT cookies.
          </Typography>
        </Grid>

        {/* Right form panel */}
        <Grid
          item
          xs={12}
          md={7}
          sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', p: { xs: 2.5, sm: 5 } }}
        >
          <Paper
            elevation={0}
            sx={{ width: '100%', maxWidth: 460, p: { xs: 3, sm: 4.5 }, border: '1px solid #E2E8F0' }}
          >
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 2, display: { md: 'none' } }}>
              <Box
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: 2,
                  bgcolor: '#D97706',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                }}
              >
                <FoundationRoundedIcon fontSize="small" />
              </Box>
              <Typography variant="h6">PosYard</Typography>
            </Stack>

            <Typography variant="h5" sx={{ mb: 0.5 }}>
              {tab === 0 ? 'Welcome back' : 'Create Yard Account'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              {tab === 0
                ? 'Sign in with your account to manage your yard.'
                : 'Register a new tenant account with separate private data.'}
            </Typography>

            <Tabs
              value={tab}
              onChange={(_, v) => {
                setTab(v);
                setError('');
              }}
              variant="fullWidth"
              sx={{ mb: 3, bgcolor: '#F1F5F9', borderRadius: 2.5, p: 0.5, minHeight: 42 }}
            >
              <Tab label="Sign In" sx={{ minHeight: 36, borderRadius: 2 }} />
              <Tab label="Create Account" sx={{ minHeight: 36, borderRadius: 2 }} />
            </Tabs>

            {error && (
              <Alert severity="error" sx={{ mb: 2.5 }}>
                {error}
              </Alert>
            )}

            {tab === 0 ? (
              <Box component="form" onSubmit={handleLogin}>
                <Stack spacing={2.25}>
                  <TextField
                    label="Email Address"
                    type="email"
                    size="medium"
                    value={loginForm.email}
                    onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                    required
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <EmailRoundedIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                  <TextField
                    label="Password"
                    type="password"
                    size="medium"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    required
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <LockRoundedIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                  <Button type="submit" variant="contained" size="large" fullWidth disabled={submitting} sx={{ mt: 1 }}>
                    {submitting ? 'Signing in...' : 'Sign In'}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={handleRegister}>
                <Stack spacing={2}>
                  <TextField
                    label="Your Full Name *"
                    size="medium"
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    required
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <PersonRoundedIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                  <TextField
                    label="Yard / Shop Name *"
                    size="medium"
                    value={regForm.business_name}
                    onChange={(e) => setRegForm({ ...regForm, business_name: e.target.value })}
                    required
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <StorefrontRoundedIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                  <TextField
                    label="Email Address *"
                    type="email"
                    size="medium"
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    required
                  />
                  <TextField
                    label="Phone Number"
                    size="medium"
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  />
                  <TextField
                    label="Password *"
                    type="password"
                    size="medium"
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    helperText="Minimum 6 characters"
                    required
                  />
                  <Button type="submit" variant="contained" size="large" fullWidth disabled={submitting} sx={{ mt: 1 }}>
                    {submitting ? 'Creating account...' : 'Create Account & Start'}
                  </Button>
                </Stack>
              </Box>
            )}

            <Box sx={{ mt: 3, p: 1.75, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px dashed #CBD5E1' }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Default Super Admin (after MySQL starts): <strong>admin@posyard.local</strong> / <strong>Admin@123</strong>
              </Typography>
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}
