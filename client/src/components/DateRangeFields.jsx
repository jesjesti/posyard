import { Box, Button, Stack, TextField } from '@mui/material';
import { todayInput } from '../utils/format';

/**
 * Compact From/To date range filter with one-click Today and All buttons.
 * Adapts cleanly inside both TableToolbar Filter Popovers and dialog headers.
 */
export default function DateRangeFields({ from, to, onChange }) {
  const today = todayInput();
  const isToday = from === today && to === today;
  const isAll = !from && !to;

  return (
    <Stack spacing={1.25} sx={{ width: '100%' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
        <TextField
          fullWidth
          label="From"
          type="date"
          size="small"
          value={from}
          onChange={(e) => onChange(e.target.value, to)}
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          fullWidth
          label="To"
          type="date"
          size="small"
          value={to}
          onChange={(e) => onChange(from, e.target.value)}
          InputLabelProps={{ shrink: true }}
        />
      </Box>
      <Stack direction="row" spacing={1}>
        <Button
          size="small"
          fullWidth
          variant={isToday ? 'contained' : 'outlined'}
          color={isToday ? 'primary' : 'inherit'}
          onClick={() => onChange(today, today)}
          sx={{ height: 34, minWidth: 0, whiteSpace: 'nowrap' }}
        >
          Today
        </Button>
        <Button
          size="small"
          fullWidth
          variant={isAll ? 'contained' : 'outlined'}
          color={isAll ? 'primary' : 'inherit'}
          onClick={() => onChange('', '')}
          sx={{ height: 34, minWidth: 0, whiteSpace: 'nowrap' }}
        >
          All Dates
        </Button>
      </Stack>
    </Stack>
  );
}
