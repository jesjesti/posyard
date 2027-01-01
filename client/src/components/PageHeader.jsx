import { Button, Stack } from '@mui/material';

/**
 * Compact action bar shown at the top-right of each screen.
 * Page titles now live cleanly in the top App Bar for a less cluttered UI.
 */
export default function PageHeader({ actionLabel, actionIcon, onAction, extra }) {
  if (!extra && !(actionLabel && onAction)) {
    return null;
  }

  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      justifyContent="flex-end"
      alignItems={{ xs: 'stretch', sm: 'center' }}
      spacing={1.25}
      sx={{ mb: 2, flexWrap: 'wrap' }}
    >
      {extra}
      {actionLabel && onAction && (
        <Button
          variant="contained"
          size="large"
          startIcon={actionIcon}
          onClick={onAction}
          sx={{ whiteSpace: 'nowrap', width: { xs: '100%', sm: 'auto' } }}
        >
          {actionLabel}
        </Button>
      )}
    </Stack>
  );
}
