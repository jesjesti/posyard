import { Box, Button, Stack, Typography } from '@mui/material';

export default function PageHeader({ title, subtitle, actionLabel, actionIcon, onAction, extra }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      justifyContent="space-between"
      alignItems={{ xs: 'stretch', sm: 'center' }}
      spacing={2}
      sx={{ mb: 3 }}
    >
      <Box>
        <Typography variant="h5" color="text.primary">
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.25}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        sx={{ width: { xs: '100%', sm: 'auto' }, flexWrap: 'wrap' }}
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
    </Stack>
  );
}
