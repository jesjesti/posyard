import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { useAuth } from '../context/AuthContext';
import { usePrinter } from '../context/PrinterContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../api/client';
import {
  buildAgentBaseUrl,
  buildGatePassPreview,
  DEFAULT_PRINT_CONFIG,
} from '../utils/printAgent';

export default function PrinterSettingsCard() {
  const { isSuperAdmin } = useAuth();
  const {
    settings,
    settingsLoaded,
    agentStatus,
    agentInfo,
    agentError,
    checkHealth,
    listPrinters,
    sendTestPrint,
    saveSettings,
    openAgentGuide,
  } = usePrinter();
  const { showSuccess, showError } = useToast();

  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState(settings);
  const [printers, setPrinters] = useState([]);
  const [printersError, setPrintersError] = useState('');
  const [loadingPrinters, setLoadingPrinters] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewCopy, setPreviewCopy] = useState(0);

  // Sync draft when settings load or yard selection changes
  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const updateConfig = (patch) => {
    setDraft((prev) => ({
      ...prev,
      print_config: {
        ...DEFAULT_PRINT_CONFIG,
        ...(prev.print_config || {}),
        ...patch,
      },
    }));
  };

  const handleCheckAndFetch = async () => {
    setLoadingPrinters(true);
    setPrintersError('');
    try {
      const res = await checkHealth(draft.agent_host, draft.agent_port);
      if (!res.ok) {
        setPrinters([]);
        showError(res.error || 'Agent is not reachable.');
        return;
      }
      const pRes = await listPrinters(draft.agent_host, draft.agent_port);
      setPrinters(pRes.printers || []);
      if (pRes.error) {
        setPrintersError(pRes.error);
      } else if ((pRes.printers || []).length === 0) {
        setPrintersError('Agent is online, but no printers were found on that machine.');
      } else if (!draft.printer_name && pRes.printers.length > 0) {
        setDraft((prev) => ({ ...prev, printer_name: pRes.printers[0] }));
      }
      showSuccess(`Connected to Print Agent at ${res.info.base_url} (${(pRes.printers || []).length} printer(s) found).`);
    } catch (err) {
      setPrintersError(err.message);
      showError(err.message || 'Failed to fetch printers from agent.');
    } finally {
      setLoadingPrinters(false);
    }
  };

  const handleTestPrint = async () => {
    if (!draft.printer_name) {
      showError('Please select a printer first.');
      return;
    }
    setTesting(true);
    try {
      await sendTestPrint(draft);
      showSuccess(`Test print sent to "${draft.printer_name}"!`);
    } catch (err) {
      showError(err.message || 'Test print failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await saveSettings(draft);
      setDraft(saved);
      showSuccess('Thermal printer settings saved!');
    } catch (err) {
      showError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const pc = { ...DEFAULT_PRINT_CONFIG, ...(draft.print_config || {}) };
  const preview = useMemo(() => buildGatePassPreview(draft, previewCopy), [draft, previewCopy]);
  const liveAgentUrl = buildAgentBaseUrl(draft.agent_host, draft.agent_port);

  // Ensure saved printer name always appears in dropdown even if agent is offline
  const printerOptions = useMemo(() => {
    const list = [...printers];
    if (draft.printer_name && !list.includes(draft.printer_name)) {
      list.unshift(draft.printer_name);
    }
    return list;
  }, [printers, draft.printer_name]);

  return (
    <Card>
      <CardContent sx={{ p: 3, '&:last-child': { pb: expanded ? 3 : 2.5 } }}>
        {/* Collapsible Header */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={1.5}
          sx={{ cursor: 'pointer', userSelect: 'none' }}
          onClick={() => setExpanded((v) => !v)}
        >
          <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" sx={{ minWidth: 0, flexGrow: 1 }}>
            <PrintRoundedIcon color="primary" />
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                <Typography variant="h6">Thermal Printer & Gate Pass</Typography>
                <Chip
                  size="small"
                  icon={
                    agentStatus === 'online' ? (
                      <CheckCircleRoundedIcon />
                    ) : agentStatus === 'offline' ? (
                      <ErrorOutlineRoundedIcon />
                    ) : undefined
                  }
                  color={agentStatus === 'online' ? 'success' : agentStatus === 'offline' ? 'error' : 'default'}
                  label={
                    agentStatus === 'online'
                      ? 'Agent Connected'
                      : agentStatus === 'checking'
                      ? 'Checking...'
                      : agentStatus === 'offline'
                      ? 'Agent Offline'
                      : 'Not Checked'
                  }
                />
                {draft.printer_name && (
                  <Chip size="small" variant="outlined" label={draft.printer_name} />
                )}
              </Stack>
              <Typography variant="caption" color="text.secondary">
                Yard-specific settings for <strong>{draft.tenant_name || 'this yard'}</strong>
                {isSuperAdmin ? ' (switch Viewing Yard at top right to configure another yard)' : ''}
                {' '}— {liveAgentUrl}
              </Typography>
            </Box>
          </Stack>

          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            flexWrap="wrap"
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip title={draft.printer_name ? `Send test print to ${draft.printer_name}` : 'Select a printer first'}>
              <span>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<PrintRoundedIcon />}
                  onClick={handleTestPrint}
                  disabled={testing || !draft.printer_name}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  {testing ? 'Printing...' : 'Test Print'}
                </Button>
              </span>
            </Tooltip>
            <Button
              variant="outlined"
              size="small"
              startIcon={<DownloadRoundedIcon />}
              onClick={openAgentGuide}
              sx={{ whiteSpace: 'nowrap' }}
            >
              Setup Guide
            </Button>
            {expanded && (
              <Button
                variant="contained"
                size="small"
                startIcon={<SaveRoundedIcon />}
                onClick={handleSave}
                disabled={saving || !settingsLoaded}
                sx={{ whiteSpace: 'nowrap' }}
              >
                {saving ? 'Saving...' : 'Save Settings'}
              </Button>
            )}
            <IconButton
              size="small"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? 'Collapse printer settings' : 'Expand printer settings'}
              sx={{
                border: 1,
                borderColor: 'divider',
                transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
              }}
            >
              <ExpandMoreRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Stack>

        <Collapse in={expanded} unmountOnExit={false}>
        <Divider sx={{ my: 2.5 }} />

        <Grid container spacing={3}>
          {/* Left Column: Connection + Printer + Gate Pass Options */}
          <Grid item xs={12} lg={7}>
            <Stack spacing={3}>
              {/* 1. Local Print Agent Connection */}
              <Paper variant="outlined" sx={{ p: 2.25, bgcolor: 'background.toolbar' }}>
                <Typography variant="subtitle2" fontWeight={700} color="text.secondary" sx={{ mb: 1.5 }}>
                  1. PRINT AGENT CONNECTION
                </Typography>
                <Grid container spacing={2} alignItems="flex-start">
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Agent IP Address / Hostname"
                      placeholder="localhost or 192.168.1.25"
                      value={draft.agent_host}
                      onChange={(e) => setDraft({ ...draft, agent_host: e.target.value })}
                      helperText="Use 'localhost' on the printer PC, or LAN IP from another device."
                      sx={{ bgcolor: 'background.paper' }}
                    />
                  </Grid>
                  <Grid item xs={5} sm={2.5}>
                    <TextField
                      label="Port"
                      type="number"
                      inputProps={{ min: 1, max: 65535 }}
                      value={draft.agent_port}
                      onChange={(e) => setDraft({ ...draft, agent_port: e.target.value })}
                      sx={{ bgcolor: 'background.paper' }}
                    />
                  </Grid>
                  <Grid item xs={7} sm={3.5}>
                    <Button
                      fullWidth
                      variant="contained"
                      color="secondary"
                      startIcon={<RefreshRoundedIcon />}
                      onClick={handleCheckAndFetch}
                      disabled={loadingPrinters}
                      sx={{ height: 42, whiteSpace: 'nowrap' }}
                    >
                      {loadingPrinters ? 'Checking...' : 'Check & Load'}
                    </Button>
                  </Grid>
                </Grid>

                <Box sx={{ mt: 1.5 }}>
                  {agentStatus === 'online' && agentInfo ? (
                    <Alert severity="success" sx={{ py: 0.5 }}>
                      Connected to <strong>{liveAgentUrl}</strong> — Agent v{agentInfo.version} on{' '}
                      <strong>{agentInfo.hostname}</strong> ({agentInfo.platform}, {agentInfo.printers_count} printer(s) detected).
                    </Alert>
                  ) : agentStatus === 'offline' ? (
                    <Alert
                      severity="warning"
                      sx={{ py: 0.5 }}
                      action={
                        <Button size="small" color="inherit" onClick={openAgentGuide} sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          Setup Guide
                        </Button>
                      }
                    >
                      {agentError || `Agent is offline at ${liveAgentUrl}.`}
                    </Alert>
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      Agent URL: <code>{liveAgentUrl}</code> — Click <strong>Check &amp; Load</strong> to verify connection and list available printers.
                    </Typography>
                  )}
                </Box>
              </Paper>

              {/* 2. Printer Selection & Behavior */}
              <Paper variant="outlined" sx={{ p: 2.25 }}>
                <Typography variant="subtitle2" fontWeight={700} color="text.secondary" sx={{ mb: 1.5 }}>
                  2. PRINTER SELECTION &amp; TEST
                </Typography>

                <Grid container spacing={2} alignItems="flex-start">
                  <Grid item xs={12} sm={7}>
                    {printerOptions.length > 0 ? (
                      <TextField
                        select
                        label="Selected Thermal Printer"
                        value={draft.printer_name}
                        onChange={(e) => setDraft({ ...draft, printer_name: e.target.value })}
                        helperText={
                          printers.length > 0
                            ? `${printers.length} printer(s) loaded from agent.`
                            : 'Saved printer name (click Check & Load to refresh live list).'
                        }
                      >
                        <MenuItem value="">— Select Printer —</MenuItem>
                        {printerOptions.map((name) => (
                          <MenuItem key={name} value={name}>
                            {name}
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : (
                      <TextField
                        label="Thermal Printer Name"
                        placeholder="e.g., Everycom-58-Series"
                        value={draft.printer_name}
                        onChange={(e) => setDraft({ ...draft, printer_name: e.target.value })}
                        helperText="Click 'Check & Load' above to pick from installed printers automatically."
                      />
                    )}
                  </Grid>

                  <Grid item xs={12} sm={5}>
                    <Stack direction="row" spacing={1}>
                      <Button
                        fullWidth
                        variant="outlined"
                        startIcon={<PrintRoundedIcon />}
                        onClick={handleTestPrint}
                        disabled={testing || !draft.printer_name}
                        sx={{ height: 42, whiteSpace: 'nowrap' }}
                      >
                        {testing ? 'Printing...' : 'Test Print'}
                      </Button>
                    </Stack>
                  </Grid>

                  {printersError && (
                    <Grid item xs={12}>
                      <Alert severity="info" sx={{ py: 0.5 }}>
                        {printersError}
                      </Alert>
                    </Grid>
                  )}

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>
                      PAPER WIDTH
                    </Typography>
                    <ToggleButtonGroup
                      fullWidth
                      size="small"
                      exclusive
                      color="primary"
                      value={draft.paper_width}
                      onChange={(_, val) => {
                        if (val) setDraft({ ...draft, paper_width: val });
                      }}
                    >
                      <ToggleButton value="58mm">58mm (32 chars)</ToggleButton>
                      <ToggleButton value="80mm">80mm (48 chars)</ToggleButton>
                    </ToggleButtonGroup>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>
                      GATE PASS COPIES PER SALE
                    </Typography>
                    <ToggleButtonGroup
                      fullWidth
                      size="small"
                      exclusive
                      color="primary"
                      value={pc.copies_count}
                      onChange={(_, val) => {
                        if (val) updateConfig({ copies_count: val });
                      }}
                    >
                      <ToggleButton value={2}>2 Copies (Operator + Customer)</ToggleButton>
                      <ToggleButton value={1}>1 Copy</ToggleButton>
                    </ToggleButtonGroup>
                  </Grid>

                  <Grid item xs={12}>
                    <Divider sx={{ my: 0.5 }} />
                    <Stack spacing={0.5}>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={Boolean(draft.auto_print_on_sale)}
                            onChange={(e) => setDraft({ ...draft, auto_print_on_sale: e.target.checked })}
                          />
                        }
                        label={
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              Auto-print Operator Copy on new sale
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Customer Copy is optional and printed manually from the invoice. You can still uncheck printing for backdated/office-only entries.
                            </Typography>
                          </Box>
                        }
                      />
                      <FormControlLabel
                        control={
                          <Switch
                            checked={Boolean(draft.require_agent_for_sales)}
                            onChange={(e) => setDraft({ ...draft, require_agent_for_sales: e.target.checked })}
                          />
                        }
                        label={
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              Check agent status when entering Sales screen
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Shows a helpful alert banner if the print agent is offline before billing starts.
                            </Typography>
                          </Box>
                        }
                      />
                    </Stack>
                  </Grid>
                </Grid>
              </Paper>

              {/* 3. Human-Friendly Gate Pass Content Configuration */}
              <Paper variant="outlined" sx={{ p: 2.25 }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                  <ReceiptLongRoundedIcon fontSize="small" color="primary" />
                  <Typography variant="subtitle2" fontWeight={700} color="text.secondary">
                    3. GATE PASS CONTENT (RECEIPT LAYOUT)
                  </Typography>
                </Stack>

                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Yard / Business Name (Header)"
                      value={pc.business_name}
                      onChange={(e) => updateConfig({ business_name: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Pass Title"
                      placeholder="GATE PASS [NOT INVOICE]"
                      value={pc.pass_title}
                      onChange={(e) => updateConfig({ pass_title: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={8}>
                    <TextField
                      label="Address / Subtitle"
                      placeholder="e.g., Kaniyaram, Mananthavady"
                      value={pc.subtitle}
                      onChange={(e) => updateConfig({ subtitle: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField
                      label="Phone (Optional)"
                      value={pc.phone}
                      onChange={(e) => updateConfig({ phone: e.target.value })}
                    />
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Copy 1 Label (Operator / Loading)"
                      value={pc.copy_1_label}
                      onChange={(e) => updateConfig({ copy_1_label: e.target.value })}
                    />
                  </Grid>
                  {pc.copies_count >= 2 && (
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="Copy 2 Label (Customer Copy)"
                        value={pc.copy_2_label}
                        onChange={(e) => updateConfig({ copy_2_label: e.target.value })}
                      />
                    </Grid>
                  )}

                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>
                      FIELDS TO SHOW ON GATE PASS
                    </Typography>
                    <Grid container spacing={0.5}>
                      {[
                        ['show_date', 'Date'],
                        ['show_time', 'Time'],
                        ['show_invoice', 'Invoice #'],
                        ['show_vehicle', 'Vehicle #'],
                        ['show_driver', 'Driver Name'],
                        ['show_customer', 'Customer Name'],
                        ['show_unit', 'Item Unit (Foot/Ton/Bag)'],
                        ['show_notes', 'Sale Notes / Remarks'],
                      ].map(([key, label]) => (
                        <Grid item xs={6} sm={4} key={key}>
                          <FormControlLabel
                            control={
                              <Switch
                                size="small"
                                checked={Boolean(pc[key])}
                                onChange={(e) => updateConfig({ [key]: e.target.checked })}
                              />
                            }
                            label={<Typography variant="body2">{label}</Typography>}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Footer Message Line 1 (Operator Copy only)"
                      value={pc.footer_line_1}
                      onChange={(e) => updateConfig({ footer_line_1: e.target.value })}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Footer Message Line 2"
                      value={pc.footer_line_2}
                      onChange={(e) => updateConfig({ footer_line_2: e.target.value })}
                    />
                  </Grid>

                  <Grid item xs={6} sm={4}>
                    <TextField
                      label="Feed Lines Before Cut"
                      type="number"
                      inputProps={{ min: 1, max: 8 }}
                      value={pc.feed_lines}
                      onChange={(e) => updateConfig({ feed_lines: Number(e.target.value) })}
                    />
                  </Grid>
                  <Grid item xs={6} sm={8} sx={{ display: 'flex', alignItems: 'center' }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={Boolean(pc.cut_paper)}
                          onChange={(e) => updateConfig({ cut_paper: e.target.checked })}
                        />
                      }
                      label={<Typography variant="body2" fontWeight={600}>Auto-cut paper after each copy</Typography>}
                    />
                  </Grid>
                </Grid>
              </Paper>
            </Stack>
          </Grid>

          {/* Right Column: Live Thermal Receipt Preview */}
          <Grid item xs={12} lg={5}>
            <Paper
              variant="outlined"
              sx={{
                p: 2.25,
                bgcolor: 'background.subtle',
                position: { lg: 'sticky' },
                top: 84,
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="subtitle2" fontWeight={700} color="text.secondary">
                  LIVE RECEIPT PREVIEW
                </Typography>
                <Chip size="small" label={`${draft.paper_width} (${preview.width} cols)`} variant="outlined" />
              </Stack>

              {pc.copies_count >= 2 && (
                <Tabs
                  value={previewCopy}
                  onChange={(_, v) => setPreviewCopy(v)}
                  variant="fullWidth"
                  sx={{ mb: 1.5, minHeight: 36, '& .MuiTab-root': { minHeight: 36, py: 0.5, fontSize: '0.78rem' } }}
                >
                  <Tab label="Copy 1: Operator" />
                  <Tab label="Copy 2: Customer" />
                </Tabs>
              )}

              <Box
                sx={{
                  overflowX: 'auto',
                  display: 'flex',
                  justifyContent: 'center',
                  py: 1,
                }}
              >
                <Paper
                  elevation={3}
                  sx={{
                    bgcolor: '#FFFFFF',
                    color: '#111827',
                    px: 2,
                    py: 2.5,
                    width: 'fit-content',
                    minWidth: draft.paper_width === '80mm' ? 320 : 250,
                    fontFamily: '"Courier New", Courier, monospace',
                    fontSize: draft.paper_width === '80mm' ? '11px' : '12px',
                    lineHeight: 1.38,
                    borderRadius: 0.5,
                    borderTop: '4px dashed #CBD5E1',
                    borderBottom: '4px dashed #CBD5E1',
                  }}
                >
                  {preview.lines.map((line, idx) => (
                    <Box
                      key={idx}
                      sx={{
                        textAlign: line.align || 'left',
                        fontWeight: line.bold ? 700 : 400,
                        fontSize: line.large ? '1.35em' : '1em',
                        whiteSpace: 'pre',
                        ...(line.badge
                          ? {
                              color: '#111827',
                              py: 0.35,
                              my: 0.5,
                              display: 'block',
                              width: '100%',
                              textAlign: 'center',
                              letterSpacing: '0.02em',
                            }
                          : {}),
                      }}
                    >
                      {line.text}
                    </Box>
                  ))}
                  {pc.cut_paper && (
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        textAlign: 'center',
                        mt: 2,
                        color: '#94A3B8',
                        fontFamily: 'monospace',
                        letterSpacing: 1,
                      }}
                    >
                      ✂ — — auto cut — — ✂
                    </Typography>
                  )}
                </Paper>
              </Box>

              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 1.5 }}>
                Sample preview — actual sales will use real invoice, vehicle, driver &amp; item details.
              </Typography>
            </Paper>
          </Grid>
        </Grid>

        <Divider sx={{ my: 2.5 }} />
        <Stack direction="row" justifyContent="flex-end" spacing={1.5}>
          <Button
            variant="outlined"
            startIcon={<PrintRoundedIcon />}
            onClick={handleTestPrint}
            disabled={testing || !draft.printer_name}
          >
            {testing ? 'Printing...' : 'Test Print'}
          </Button>
          <Button
            variant="contained"
            size="large"
            startIcon={<SaveRoundedIcon />}
            onClick={handleSave}
            disabled={saving || !settingsLoaded}
          >
            {saving ? 'Saving...' : 'Save Printer Settings'}
          </Button>
        </Stack>
        </Collapse>
      </CardContent>
    </Card>
  );
}
