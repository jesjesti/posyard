import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import api, { getErrorMessage } from '../api/client';
import { usePrinter } from '../context/PrinterContext';
import { useToast } from '../context/ToastContext';
import { buildAgentBaseUrl, normalizeAgentHost } from '../utils/printAgent';

function CodeBlock({ children }) {
  return (
    <Box
      component="pre"
      sx={{
        m: 0,
        mt: 1,
        p: 1.5,
        borderRadius: 1.5,
        bgcolor: 'action.hover',
        border: 1,
        borderColor: 'divider',
        fontFamily: 'monospace',
        fontSize: '0.82rem',
        overflowX: 'auto',
      }}
    >
      {children}
    </Box>
  );
}

function StepItem({ number, title, children }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="flex-start">
      <Box
        sx={{
          width: 26,
          height: 26,
          borderRadius: '50%',
          bgcolor: 'primary.main',
          color: '#FFFFFF',
          fontSize: '0.8rem',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          mt: 0.2,
        }}
      >
        {number}
      </Box>
      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
        <Typography variant="subtitle2" fontWeight={700}>
          {title}
        </Typography>
        <Box sx={{ color: 'text.secondary', fontSize: '0.88rem', mt: 0.3 }}>{children}</Box>
      </Box>
    </Stack>
  );
}

export default function PrintAgentGuideDialog({ open, onClose }) {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const { settings, agentStatus, agentInfo, agentError, checkHealth, listPrinters, sendTestPrint, saveSettings } = usePrinter();
  const [tab, setTab] = useState(0); // 0 = Windows, 1 = macOS / Linux
  const [downloading, setDownloading] = useState(false);
  const [draftHost, setDraftHost] = useState(settings?.agent_host || 'localhost');
  const [draftPort, setDraftPort] = useState(settings?.agent_port || 8000);
  const [draftPrinter, setDraftPrinter] = useState(settings?.printer_name || '');
  const [availablePrinters, setAvailablePrinters] = useState([]);
  const [testingPrint, setTestingPrint] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftHost(settings?.agent_host || 'localhost');
      setDraftPort(settings?.agent_port || 8000);
      setDraftPrinter(settings?.printer_name || '');
    }
  }, [open, settings?.agent_host, settings?.agent_port, settings?.printer_name]);

  const draftBaseUrl = buildAgentBaseUrl(draftHost, draftPort);
  const isAddressDirty =
    normalizeAgentHost(draftHost) !== normalizeAgentHost(settings?.agent_host || 'localhost') ||
    Number(draftPort || 8000) !== Number(settings?.agent_port || 8000) ||
    draftPrinter !== (settings?.printer_name || '');

  const printerOptions = [...availablePrinters];
  if (draftPrinter && !printerOptions.includes(draftPrinter)) {
    printerOptions.unshift(draftPrinter);
  }

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const response = await api.get('/printer/agent/download', { responseType: 'blob' });
      const blob = new Blob([response.data], { type: 'application/zip' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'posyard-print-agent.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showSuccess('Print Agent downloaded! Follow the steps below to set it up.');
    } catch (err) {
      showError(getErrorMessage(err, 'Failed to download the print agent package.'));
    } finally {
      setDownloading(false);
    }
  };

  const loadPrintersFromDraft = async (host, port) => {
    try {
      const pRes = await listPrinters(host, port);
      const list = pRes.printers || [];
      setAvailablePrinters(list);
      if (list.length > 0 && !draftPrinter) {
        setDraftPrinter(list[0]);
      }
      return list;
    } catch {
      return [];
    }
  };

  const handleCheck = async () => {
    const result = await checkHealth(draftHost, draftPort);
    if (result.ok) {
      const list = await loadPrintersFromDraft(draftHost, draftPort);
      showSuccess(`Print Agent connected at ${result.info.base_url} (${list.length} printer(s) found)!`);
    } else {
      setAvailablePrinters([]);
      showError(result.error || `Agent is not reachable at ${draftBaseUrl}.`);
    }
  };

  const handleTestPrint = async () => {
    if (!draftPrinter) {
      showError('Please click "Test" to load printers and select one first.');
      return;
    }
    setTestingPrint(true);
    try {
      await sendTestPrint({
        ...settings,
        agent_host: normalizeAgentHost(draftHost),
        agent_port: Number(draftPort || 8000),
        printer_name: draftPrinter,
      });
      showSuccess(`Test print sent to "${draftPrinter}"!`);
    } catch (err) {
      showError(err.message || 'Test print failed.');
    } finally {
      setTestingPrint(false);
    }
  };

  const handleSaveAddress = async () => {
    const cleanHost = normalizeAgentHost(draftHost);
    const cleanPort = Number(draftPort);
    if (!Number.isInteger(cleanPort) || cleanPort < 1 || cleanPort > 65535) {
      showError('Port must be a number between 1 and 65535.');
      return;
    }
    setSavingAddress(true);
    try {
      await saveSettings({
        ...settings,
        agent_host: cleanHost,
        agent_port: cleanPort,
        printer_name: draftPrinter,
      });
      setDraftHost(cleanHost);
      setDraftPort(cleanPort);
      const checkRes = await checkHealth(cleanHost, cleanPort);
      if (checkRes.ok) {
        await loadPrintersFromDraft(cleanHost, cleanPort);
        showSuccess(`Printer settings saved & connected at ${checkRes.info.base_url}!`);
      } else {
        showSuccess(`Agent address saved (${buildAgentBaseUrl(cleanHost, cleanPort)}). Start the agent to connect.`);
      }
    } catch (err) {
      showError(getErrorMessage(err, 'Failed to save agent IP/port.'));
    } finally {
      setSavingAddress(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ pb: 1.5 }}>
        <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between" flexWrap="wrap">
          <Stack direction="row" spacing={1.25} alignItems="center">
            <PrintRoundedIcon color="primary" />
            <Box>
              <Typography variant="h6" fontWeight={700} sx={{ lineHeight: 1.2 }}>
                Thermal Print Agent Setup
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Required on the yard PC connected to your thermal printer
              </Typography>
            </Box>
          </Stack>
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
                ? `Agent Online (${agentInfo?.platform || 'OK'})`
                : agentStatus === 'checking'
                ? 'Checking...'
                : agentStatus === 'offline'
                ? 'Agent Offline'
                : 'Not Checked'
            }
          />
        </Stack>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2.5}>
          {/* Download Banner */}
          <Paper
            variant="outlined"
            sx={{
              p: 2.25,
              bgcolor: 'background.subtle',
              borderColor: 'primary.main',
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              justifyContent="space-between"
              alignItems={{ xs: 'stretch', sm: 'center' }}
            >
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>
                  Step 1: Download PosYard Print Agent (v2.0)
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Browsers cannot send raw commands directly to USB thermal printers. This lightweight local helper bridges PosYard to your printer.
                </Typography>
              </Box>
              <Button
                variant="contained"
                size="large"
                startIcon={<DownloadRoundedIcon />}
                onClick={handleDownload}
                disabled={downloading}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                {downloading ? 'Preparing ZIP...' : 'Download Agent (.zip)'}
              </Button>
            </Stack>
          </Paper>

          {/* OS Tabs */}
          <Box>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
              <Tab label="Windows (Recommended for Yard PC)" />
              <Tab label="macOS / Linux" />
            </Tabs>

            {tab === 0 ? (
              <Stack spacing={2}>
                <StepItem number="1" title="Install Python 3 (one-time)">
                  Download Python 3 from{' '}
                  <a href="https://www.python.org/downloads/" target="_blank" rel="noreferrer">
                    python.org/downloads
                  </a>
                  . <strong>Important:</strong> During installation, tick the checkbox{' '}
                  <strong>"Add Python to PATH"</strong>.
                </StepItem>
                <StepItem number="2" title="Extract the downloaded ZIP">
                  Right-click <strong>posyard-print-agent.zip</strong> → <em>Extract All</em> and save it in a permanent folder such as <code>C:\PosYardAgent</code>.
                </StepItem>
                <StepItem number="3" title="Double-click setup_and_run.bat">
                  The first run automatically creates a virtual environment, installs dependencies (<code>fastapi</code>, <code>uvicorn</code>, <code>pywin32</code>), and starts the service.
                  <br />
                  On future days, simply double-click <strong>run.bat</strong> (you can place a shortcut on the Desktop or in the Windows Startup folder).
                </StepItem>
                <StepItem number="4" title="Note the IP address shown in the window">
                  Keep the black console window open while billing. It displays both:
                  <CodeBlock>{`This PC URL : http://localhost:8000\nNetwork IP  : http://192.168.1.25:8000`}</CodeBlock>
                </StepItem>
                <StepItem number="5" title="Connect PosYard in Settings">
                  Go to <strong>Settings → Thermal Printer</strong>, enter <code>localhost</code> (if on the same PC) or the <strong>Network IP</strong> (if printing from another PC/tablet on the same Wi-Fi), select your printer, and click <strong>Test Print</strong>.
                </StepItem>
              </Stack>
            ) : (
              <Stack spacing={2}>
                <StepItem number="1" title="Verify Python 3 is installed">
                  Open Terminal and check:
                  <CodeBlock>python3 --version</CodeBlock>
                </StepItem>
                <StepItem number="2" title="Extract the downloaded ZIP">
                  Unzip <strong>posyard-print-agent.zip</strong> into a permanent folder (e.g., <code>~/posyard-print-agent</code>).
                </StepItem>
                <StepItem number="3" title="Run the setup script">
                  Inside Terminal, run:
                  <CodeBlock>{`cd ~/posyard-print-agent\nbash setup_and_run.sh`}</CodeBlock>
                  On future days, run <code>bash run.sh</code>.
                </StepItem>
                <StepItem number="4" title="Ensure your printer is added in CUPS">
                  On macOS/Linux, the agent lists and prints via <code>lpstat</code> / <code>lp -o raw</code>. Add your thermal printer in System Settings or CUPS (<code>http://localhost:631</code>).
                </StepItem>
                <StepItem number="5" title="Connect PosYard in Settings">
                  Copy the URL/IP displayed in Terminal, paste it in <strong>Settings → Thermal Printer</strong>, pick your printer, and run <strong>Test Print</strong>.
                </StepItem>
              </Stack>
            )}
          </Box>

          <Divider />

          {/* Live Connection Check & IP Editor */}
          <Paper variant="outlined" sx={{ p: 2.25, bgcolor: 'background.toolbar' }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
              Test &amp; Configure Agent Address
            </Typography>
            <Grid container spacing={1.5} alignItems="flex-start">
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Agent IP / Hostname"
                  placeholder="localhost or 192.168.1.25"
                  value={draftHost}
                  onChange={(e) => setDraftHost(e.target.value)}
                  helperText="Use 'localhost' on the same PC, or LAN IP from another device."
                  sx={{ bgcolor: 'background.paper' }}
                />
              </Grid>
              <Grid item xs={4} sm={2}>
                <TextField
                  label="Port"
                  type="number"
                  inputProps={{ min: 1, max: 65535 }}
                  value={draftPort}
                  onChange={(e) => setDraftPort(e.target.value)}
                  sx={{ bgcolor: 'background.paper' }}
                />
              </Grid>
              <Grid item xs={8} sm={4}>
                <Stack direction="row" spacing={1}>
                  <Button
                    fullWidth
                    variant="outlined"
                    startIcon={<RefreshRoundedIcon />}
                    onClick={handleCheck}
                    disabled={agentStatus === 'checking'}
                    sx={{ height: 42, whiteSpace: 'nowrap' }}
                  >
                    {agentStatus === 'checking' ? 'Testing...' : 'Test'}
                  </Button>
                  <Button
                    fullWidth
                    variant="contained"
                    startIcon={<SaveRoundedIcon />}
                    onClick={handleSaveAddress}
                    disabled={savingAddress || !isAddressDirty}
                    sx={{ height: 42, whiteSpace: 'nowrap' }}
                  >
                    {savingAddress ? 'Saving...' : 'Save'}
                  </Button>
                </Stack>
              </Grid>

              <Grid item xs={12} sm={8}>
                {printerOptions.length > 0 ? (
                  <TextField
                    select
                    label="Thermal Printer"
                    value={draftPrinter}
                    onChange={(e) => setDraftPrinter(e.target.value)}
                    helperText={
                      availablePrinters.length > 0
                        ? `${availablePrinters.length} printer(s) detected on agent.`
                        : 'Saved printer (click Test to refresh live printer list).'
                    }
                    sx={{ bgcolor: 'background.paper' }}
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
                    placeholder="Click Test to load printers automatically"
                    value={draftPrinter}
                    onChange={(e) => setDraftPrinter(e.target.value)}
                    sx={{ bgcolor: 'background.paper' }}
                  />
                )}
              </Grid>
              <Grid item xs={12} sm={4}>
                <Button
                  fullWidth
                  variant="outlined"
                  color="secondary"
                  startIcon={<PrintRoundedIcon />}
                  onClick={handleTestPrint}
                  disabled={testingPrint || !draftPrinter}
                  sx={{ height: 42, whiteSpace: 'nowrap' }}
                >
                  {testingPrint ? 'Printing...' : 'Test Print'}
                </Button>
              </Grid>
            </Grid>

            <Box sx={{ mt: 1.5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.4 }}>
                Target Address: <code>{draftBaseUrl}</code>
                {isAddressDirty && (
                  <Chip label="Unsaved" size="small" color="warning" variant="outlined" sx={{ ml: 1, height: 18, fontSize: '0.68rem' }} />
                )}
              </Typography>
              {agentStatus === 'online' && agentInfo ? (
                <Typography variant="caption" color="success.main" fontWeight={600}>
                  Connected — Agent v{agentInfo.version} on {agentInfo.hostname} ({agentInfo.platform}, {agentInfo.printers_count} printer(s) detected)
                </Typography>
              ) : agentStatus === 'offline' ? (
                <Typography variant="caption" color="error.main">
                  {agentError || 'Not reachable yet. Make sure the agent window is running.'}
                </Typography>
              ) : (
                <Typography variant="caption" color="text.secondary">
                  Enter the IP where the agent is running and click &quot;Test&quot;.
                </Typography>
              )}
            </Box>
          </Paper>

          <Alert severity="info">
            <strong>Printing from another PC or tablet on the same Wi-Fi?</strong> Use the printer PC&apos;s Network IP (e.g., <code>192.168.1.25</code>) in Settings and allow TCP port <strong>8000</strong> through Windows Defender Firewall.
          </Alert>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
        <Button onClick={onClose} color="inherit" variant="outlined">
          Close
        </Button>
        <Button
          variant="contained"
          startIcon={<SettingsRoundedIcon />}
          onClick={() => {
            onClose();
            navigate('/settings');
          }}
        >
          Open Printer Settings
        </Button>
      </DialogActions>
    </Dialog>
  );
}
