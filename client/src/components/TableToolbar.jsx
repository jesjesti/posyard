import { Box, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';

/**
 * Clean, unified toolbar attached to the top of table Cards so search & filters align seamlessly with table data.
 */
export default function TableToolbar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters,
  countLabel,
}) {
  return (
    <Box
      sx={{
        px: 2.5,
        py: 1.75,
        borderBottom: '1px solid #E2E8F0',
        bgcolor: '#FAFBFD',
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        alignItems: { xs: 'stretch', md: 'center' },
        justifyContent: 'space-between',
        gap: 1.5,
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        sx={{ flexGrow: 1, flexWrap: 'wrap' }}
      >
        <TextField
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          size="small"
          sx={{ minWidth: { sm: 260 }, maxWidth: { md: 360 }, bgcolor: '#FFFFFF' }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
          }}
        />
        {filters}
      </Stack>
      {countLabel && (
        <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ whiteSpace: 'nowrap' }}>
          {countLabel}
        </Typography>
      )}
    </Box>
  );
}
