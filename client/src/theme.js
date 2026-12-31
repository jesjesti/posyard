import { createTheme } from '@mui/material/styles';

export function createAppTheme(mode = 'light') {
  const isDark = mode === 'dark';

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? '#60A5FA' : '#1E3A5F',
        light: isDark ? '#93C5FD' : '#2F5585',
        dark: isDark ? '#3B82F6' : '#142740',
        contrastText: isDark ? '#0B1220' : '#FFFFFF',
      },
      secondary: {
        main: isDark ? '#F59E0B' : '#D97706',
        light: '#FBBF24',
        dark: '#B45309',
        contrastText: '#FFFFFF',
      },
      success: {
        main: isDark ? '#4ADE80' : '#15803D',
        light: isDark ? 'rgba(74, 222, 128, 0.16)' : '#DCFCE7',
      },
      warning: {
        main: isDark ? '#FBBF24' : '#B45309',
        light: isDark ? 'rgba(251, 191, 36, 0.16)' : '#FEF3C7',
      },
      error: {
        main: isDark ? '#F87171' : '#B91C1C',
        light: isDark ? 'rgba(248, 113, 113, 0.16)' : '#FEE2E2',
      },
      info: {
        main: isDark ? '#38BDF8' : '#0369A1',
      },
      background: {
        default: isDark ? '#0B1220' : '#F4F6F9',
        paper: isDark ? '#111A2C' : '#FFFFFF',
        subtle: isDark ? '#162238' : '#F8FAFC',
        toolbar: isDark ? '#142034' : '#FAFBFD',
        badge: isDark ? '#1E2D47' : '#EEF2F6',
        highlightPanel: isDark ? '#0E1729' : '#142740',
      },
      text: {
        primary: isDark ? '#F1F5F9' : '#0F172A',
        secondary: isDark ? '#94A3B8' : '#475569',
      },
      divider: isDark ? '#24324A' : '#E2E8F0',
    },
    typography: {
      fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
      h4: {
        fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
        fontWeight: 700,
        letterSpacing: '-0.02em',
      },
      h5: {
        fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
        fontWeight: 700,
        letterSpacing: '-0.015em',
      },
      h6: {
        fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
        fontWeight: 700,
      },
      button: {
        textTransform: 'none',
        fontWeight: 600,
      },
    },
    shape: {
      borderRadius: 12,
    },
    components: {
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            backgroundColor: isDark ? '#111A2C' : '#FFFFFF',
            color: isDark ? '#F1F5F9' : '#0F172A',
            borderBottom: `1px solid ${isDark ? '#24324A' : '#E2E8F0'}`,
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 10,
            paddingInline: 18,
            paddingBlock: 8,
          },
          sizeLarge: {
            paddingInline: 24,
            paddingBlock: 11,
            fontSize: '0.95rem',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
          rounded: {
            borderRadius: 14,
          },
        },
      },
      MuiCard: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            border: `1px solid ${isDark ? '#24324A' : '#E2E8F0'}`,
            borderRadius: 14,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 16,
            border: isDark ? '1px solid #24324A' : 'none',
            '@media (max-width:600px)': {
              margin: 12,
              width: 'calc(100% - 24px)',
              maxHeight: 'calc(100% - 24px)',
              borderRadius: 14,
            },
          },
        },
      },
      MuiTableContainer: {
        styleOverrides: {
          root: {
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            backgroundColor: isDark ? '#162238' : '#F8FAFC',
            color: isDark ? '#CBD5E1' : '#334155',
            fontWeight: 700,
            fontSize: '0.78rem',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            borderBottom: `1px solid ${isDark ? '#24324A' : '#E2E8F0'}`,
            whiteSpace: 'nowrap',
          },
          body: {
            fontSize: '0.9rem',
            borderBottom: `1px solid ${isDark ? '#1D2B42' : '#F1F5F9'}`,
            paddingBlock: 12,
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            '&.MuiTableRow-hover:hover': {
              backgroundColor: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.03)',
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? '#0E1729' : '#FFFFFF',
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: isDark ? '#2C3D59' : '#CBD5E1',
            },
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          size: 'small',
          fullWidth: true,
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 600,
            borderRadius: 8,
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
            borderColor: isDark ? '#2C3D59' : '#CBD5E1',
            '&.Mui-selected': {
              backgroundColor: isDark ? 'rgba(96, 165, 250, 0.2)' : 'rgba(30, 58, 95, 0.1)',
              color: isDark ? '#93C5FD' : '#1E3A5F',
              '&:hover': {
                backgroundColor: isDark ? 'rgba(96, 165, 250, 0.28)' : 'rgba(30, 58, 95, 0.16)',
              },
            },
          },
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: {
            borderColor: isDark ? '#24324A' : '#E2E8F0',
          },
        },
      },
    },
  });
}

export default createAppTheme('light');
