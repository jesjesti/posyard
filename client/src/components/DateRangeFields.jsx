import { Button, Stack, TextField } from '@mui/material';
import { todayInput } from '../utils/format';

/**
 * Compact inline From/To date range filter with one-click Today and All buttons.
 * Designed specifically for TableToolbar so sizing stays uniform and never breaks layout.
 */
export default function DateRangeFields({ from, to, onChange }) {
  const today = todayInput();
  const isToday = from === today && to === today;
  const isAll = !from && !to;

  return (
    <>
      <TextField
        fullWidth={false}
        label="From"
        type="date"
        size="small"
        value={from}
        onChange={(e) => onChange(e.target.value, to)}
        InputLabelProps={{ shrink: true }}
        sx={{ width: { xs: '100% !important', sm: '148px !important' } }}
      />
      <TextField
        fullWidth={false}
        label="To"
        type="date"
        size="small"
        value={to}
        onChange={(e) => onChange(from, e.target.value)}
        InputLabelProps={{ shrink: true }}
        sx={{ width: { xs: '100% !important', sm: '148px !important' } }}
      />
      <Stack direction="row" spacing={0.5} sx={{ flex: '0 0 auto' }}>
        <Button
          size="small"
          variant={isToday ? 'contained' : 'outlined'}
          color={isToday ? 'primary' : 'inherit'}
          onClick={() => onChange(today, today)}
          sx={{ height: 40, px: 1.5, minWidth: 0, whiteSpace: 'nowrap' }}
        >
          Today
        </Button>
        <Button
          size="small"
          variant={isAll ? 'contained' : 'outlined'}
          color={isAll ? 'primary' : 'inherit'}
          onClick={() => onChange('', '')}
          sx={{ height: 40, px: 1.5, minWidth: 0, whiteSpace: 'nowrap' }}
        >
          All
        </Button>
      </Stack>
    </>
  );
}
