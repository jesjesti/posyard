import { useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Divider,
  IconButton,
  InputAdornment,
  Popover,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import FilterListRoundedIcon from '@mui/icons-material/FilterListRounded';
import FilterAltOffRoundedIcon from '@mui/icons-material/FilterAltOffRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';

/**
 * Clean, single-row toolbar attached to table Cards.
 * - Left: Compact Search + single "Filters" button opening a neat Popover.
 * - Right: Count badge, compact Download PDF button, and primary screen actions.
 */
export default function TableToolbar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters,
  hasActiveFilters = false,
  filterCount,
  onClearFilters,
  onPrint,
  printLabel = 'Download',
  countLabel,
  actions,
}) {
  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);

  const badgeCount =
    typeof filterCount === 'number' ? filterCount : hasActiveFilters ? 1 : 0;

  return (
    <Box
      sx={{
        px: { xs: 1.5, sm: 2 },
        py: 1.5,
        borderBottom: 1,
        borderColor: 'divider',
        bgcolor: 'background.toolbar',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1.25,
      }}
    >
      {/* Left side: Search + Filter Popover Trigger */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          flex: '1 1 240px',
          minWidth: 0,
        }}
      >
        <TextField
          fullWidth={false}
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          size="small"
          sx={{
            flex: { xs: '1 1 auto', sm: '0 1 270px' },
            minWidth: { xs: 0, sm: 200 },
            maxWidth: 320,
            '& .MuiInputBase-root': {
              height: 38,
              bgcolor: 'background.paper',
            },
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  onClick={() => onSearchChange('')}
                  edge="end"
                  aria-label="Clear search"
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          }}
        />

        {filters && (
          <>
            <Tooltip title="Filters">
              <Badge
                color="primary"
                badgeContent={typeof filterCount === 'number' ? badgeCount : undefined}
                variant={typeof filterCount === 'number' ? 'standard' : 'dot'}
                invisible={badgeCount === 0}
              >
                <Button
                  size="small"
                  variant={hasActiveFilters ? 'contained' : 'outlined'}
                  color={hasActiveFilters ? 'primary' : 'inherit'}
                  onClick={(e) => setAnchorEl(e.currentTarget)}
                  startIcon={<FilterListRoundedIcon fontSize="small" />}
                  sx={{
                    height: 38,
                    px: { xs: 1.25, sm: 1.75 },
                    minWidth: 0,
                    whiteSpace: 'nowrap',
                    borderRadius: '10px',
                    borderColor: hasActiveFilters ? 'primary.main' : 'divider',
                    bgcolor: hasActiveFilters ? 'primary.main' : 'background.paper',
                  }}
                >
                  <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                    Filter
                  </Box>
                </Button>
              </Badge>
            </Tooltip>

            <Popover
              open={open}
              anchorEl={anchorEl}
              onClose={() => setAnchorEl(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
              transformOrigin={{ vertical: 'top', horizontal: 'left' }}
              slotProps={{
                paper: {
                  sx: {
                    mt: 1,
                    width: 320,
                    maxWidth: 'calc(100vw - 24px)',
                    p: 2,
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2.5,
                  },
                },
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  Filters
                </Typography>
                {onClearFilters && (
                  <Button
                    size="small"
                    color="inherit"
                    startIcon={<FilterAltOffRoundedIcon fontSize="small" />}
                    onClick={() => {
                      onClearFilters();
                    }}
                    sx={{ py: 0.25, px: 1, color: 'text.secondary' }}
                  >
                    Reset
                  </Button>
                )}
              </Stack>
              <Divider sx={{ mb: 1.75 }} />
              <Stack
                spacing={1.75}
                sx={{
                  '& .MuiFormControl-root': {
                    width: '100% !important',
                    minWidth: '0 !important',
                  },
                }}
              >
                {filters}
              </Stack>
              <Divider sx={{ my: 1.75 }} />
              <Stack direction="row" justifyContent="flex-end">
                <Button size="small" variant="contained" onClick={() => setAnchorEl(null)}>
                  Done
                </Button>
              </Stack>
            </Popover>
          </>
        )}

        {(hasActiveFilters || search) && onClearFilters && (
          <Tooltip title="Reset search & filters">
            <IconButton
              size="small"
              onClick={onClearFilters}
              aria-label="Reset filters"
              sx={{
                height: 38,
                width: 38,
                border: 1,
                borderColor: 'divider',
                borderRadius: '10px',
                bgcolor: 'background.paper',
                flexShrink: 0,
              }}
            >
              <FilterAltOffRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      {/* Right side: Count + Print + Primary Actions */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: { xs: 'flex-start', sm: 'flex-end' },
          gap: 1,
          flexShrink: 0,
          ml: { xs: 0, sm: 'auto' },
        }}
      >
        {countLabel && (
          <Typography
            variant="caption"
            color="text.secondary"
            fontWeight={700}
            sx={{
              whiteSpace: 'nowrap',
              px: 1.15,
              py: 0.5,
              borderRadius: 1.5,
              bgcolor: 'background.badge',
              display: { xs: 'none', lg: 'inline-flex' },
            }}
          >
            {countLabel}
          </Typography>
        )}

        {onPrint && (
          <Tooltip title="Download PDF Report">
            <Button
              size="small"
              variant="outlined"
              color="primary"
              startIcon={<DownloadRoundedIcon fontSize="small" />}
              onClick={onPrint}
              sx={{
                height: 38,
                px: { xs: 1.25, sm: 1.75 },
                minWidth: 0,
                whiteSpace: 'nowrap',
                borderRadius: '10px',
                bgcolor: 'background.paper',
              }}
            >
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {printLabel}
              </Box>
            </Button>
          </Tooltip>
        )}

        {actions}
      </Box>
    </Box>
  );
}
