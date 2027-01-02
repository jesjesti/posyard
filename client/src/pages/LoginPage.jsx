import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import FoundationRoundedIcon from '@mui/icons-material/FoundationRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { useAuth } from '../context/AuthContext';
import { useAppSettings } from '../context/AppSettingsContext';
import { useThemeMode } from '../context/ThemeModeContext';
import { getErrorMessage } from '../api/client';

export default function LoginPage() {
  const [form, setForm] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login } = useAuth();
  const { businessName } = useAppSettings();
  const { isDark, toggleMode } = useThemeMode();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = `Sign In — ${businessName || 'PosYard'}`;
  }, [businessName]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(form.username, form.password);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid username or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      sx={{
        position: 'relative',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2.5,
        overflow: 'hidden',
        bgcolor: isDark ? '#09101D' : '#EEF2F6',
        backgroundImage: isDark
          ? 'radial-gradient(circle at 18% 18%, rgba(59, 130, 246, 0.16) 0%, transparent 42%), radial-gradient(circle at 82% 85%, rgba(217, 119, 6, 0.14) 0%, transparent 40%), linear-gradient(rgba(148,163,184,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.04) 1px, transparent 1px)'
          : 'radial-gradient(circle at 18% 18%, rgba(30, 58, 95, 0.10) 0%, transparent 45%), radial-gradient(circle at 82% 85%, rgba(217, 119, 6, 0.10) 0%, transparent 42%), linear-gradient(rgba(15,23,42,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.03) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 36px 36px, 36px 36px',
      }}
    >
      {/* Top-right subtle theme toggle */}
      <Box sx={{ position: 'absolute', top: 20, right: 20 }}>
        <Tooltip title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
          <IconButton
            onClick={toggleMode}
            sx={{
              bgcolor: 'background.paper',
              border: 1,
              borderColor: 'divider',
              width: 40,
              height: 40,
            }}
          >
            {isDark ? <LightModeRoundedIcon sx={{ color: '#FBBF24' }} fontSize="small" /> : <DarkModeRoundedIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Box>

      {/* Main Login Card */}
      <Paper
        elevation={0}
        sx={{
          width: '100%',
          maxWidth: 430,
          overflow: 'hidden',
          border: 1,
          borderColor: 'divider',
          borderRadius: 4,
          boxShadow: isDark
            ? '0 24px 60px rgba(0, 0, 0, 0.55)'
            : '0 20px 50px rgba(15, 23, 42, 0.10)',
        }}
      >
        {/* Crisp top brand accent strip */}
        <Box
          sx={{
            height: 5,
            background: 'linear-gradient(90deg, #1E3A5F 0%, #2F5585 55%, #D97706 100%)',
          }}
        />

        <Box sx={{ p: { xs: 3.5, sm: 4.5 } }}>
          {/* Brand Header */}
          <Stack direction="row" spacing={1.75} alignItems="center" sx={{ mb: 3 }}>
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: 3,
                background: 'linear-gradient(135deg, #D97706 0%, #B45309 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                boxShadow: '0 8px 20px rgba(217, 119, 6, 0.30)',
                flexShrink: 0,
              }}
            >
              <FoundationRoundedIcon sx={{ fontSize: 28 }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h5" sx={{ lineHeight: 1.1, letterSpacing: '-0.025em' }} noWrap>
                {businessName || 'Default'}
              </Typography>
              <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ letterSpacing: '0.02em' }}>
                PosYard • Building Materials Management
              </Typography>
            </Box>
          </Stack>

          <Divider sx={{ mb: 3 }} />

          <Box sx={{ mb: 2.75 }}>
            <Typography variant="h6" sx={{ fontSize: '1.1rem', mb: 0.4 }}>
              Sign in to continue
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Enter your assigned username and password.
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2.5 }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleLogin}>
            <Stack spacing={2.25}>
              <TextField
                label="Username"
                size="medium"
                autoFocus
                autoComplete="username"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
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
                label="Password"
                type={showPassword ? 'text' : 'password'}
                size="medium"
                autoComplete="current-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockRoundedIcon color="action" fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        edge="end"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={submitting}
                endIcon={!submitting ? <ArrowForwardRoundedIcon /> : undefined}
                sx={{ mt: 0.75, py: 1.45, fontSize: '0.96rem' }}
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </Button>
            </Stack>
          </Box>
        </Box>
      </Paper>

      <Typography variant="caption" color="text.secondary" sx={{ mt: 3, opacity: 0.8 }}>
        {businessName || 'Default'} • Secure Yard Access
      </Typography>
    </Box>
  );
}
