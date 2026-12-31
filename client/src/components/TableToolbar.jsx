import { Box, Button, IconButton, InputAdornment, TextField, Tooltip, Typography } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import FilterAltOffRoundedIcon from '@mui/icons-material/FilterAltOffRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';

/**
 * Clean, responsive toolbar attached seamlessly to table Cards.
 * Explicitly resets TextField/FormControl widths inside the toolbar so theme default `fullWidth: true`
 * never breaks inline filter alignment.
 */
export default function TableToolbar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters,
  hasActiveFilters = false,
  onClearFilters,
  onPrint,
  printLabel = 'Print PDF',
  countLabel,
}) {
  return (
    <Box
      sx={{
        px: 2.5,
        py: 2,
        borderBottom: 1,
        borderColor: 'divider',
        bgcolor: 'background.toolbar',
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        {/* Left side: Search + Inline Filters */}
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.25,
            flex: '1 1 auto',
            minWidth: 0,
            '& .MuiFormControl-root': {
              width: { xs: '100%', sm: 'auto' },
              flex: '0 0 auto',
            },
            '& .MuiInputBase-root': {
              height: 40,
              bgcolor: 'background.paper',
            },
          }}
        >
          <TextField
            fullWidth={false}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            size="small"
            sx={{
              width: { xs: '100% !important', sm: '260px !important', md: '290px !important' },
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => onSearchChange('')} edge="end" aria-label="Clear search">
                    <CloseRoundedIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />

          {filters}

          {(hasActiveFilters || search) && onClearFilters && (
            <Tooltip title="Clear search & filters">
              <Button
                size="small"
                color="inherit"
                variant="text"
                startIcon={<FilterAltOffRoundedIcon fontSize="small" />}
                onClick={onClearFilters}
                sx={{ height: 40, px: 1.5, color: 'text.secondary', whiteSpace: 'nowrap' }}
              >
                Reset
              </Button>
            </Tooltip>
          )}
        </Box>

        {/* Right side: Count badge + Print PDF action */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            flexShrink: 0,
            ml: { xs: 0, md: 'auto' },
          }}
        >
          {countLabel && (
            <Typography
              variant="caption"
              color="text.secondary"
              fontWeight={700}
              sx={{
                whiteSpace: 'nowrap',
                px: 1.25,
                py: 0.5,
                borderRadius: 1.5,
                bgcolor: 'background.badge',
              }}
            >
              {countLabel}
            </Typography>
          )}

          {onPrint && (
            <Button
              variant="outlined"
              color="primary"
              startIcon={<PrintRoundedIcon />}
              onClick={onPrint}
              sx={{ height: 40, whiteSpace: 'nowrap', bgcolor: 'background.paper' }}
            >
              {printLabel}
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
}
