import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import {
  buildAgentBaseUrl,
  checkAgentHealth,
  DEFAULT_PRINT_CONFIG,
  DEFAULT_PRINTER_SETTINGS,
  fetchAgentPrinters,
  printSaleGatePass,
  testAgentPrinter,
} from '../utils/printAgent';

const PrinterContext = createContext(null);

export function PrinterProvider({ children }) {
  const { user, selectedTenantId, isSuperAdmin } = useAuth();
  const [settings, setSettings] = useState(DEFAULT_PRINTER_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  // 'idle' | 'checking' | 'online' | 'offline'
  const [agentStatus, setAgentStatus] = useState('idle');
  const [agentInfo, setAgentInfo] = useState(null);
  const [agentError, setAgentError] = useState('');
  const [lastChecked, setLastChecked] = useState(null);

  const [guideOpen, setGuideOpen] = useState(false);
  const checkSeqRef = useRef(0);

  const targetTenantParam =
    isSuperAdmin && selectedTenantId && selectedTenantId !== 'all' ? { tenantId: selectedTenantId } : {};

  const checkHealth = useCallback(async (overrideHost, overridePort) => {
    const host = overrideHost ?? settings.agent_host ?? 'localhost';
    const port = overridePort ?? settings.agent_port ?? 8000;
    const seq = ++checkSeqRef.current;

    setAgentStatus('checking');
    setAgentError('');
    try {
      const info = await checkAgentHealth(host, port, 2500);
      if (seq !== checkSeqRef.current) return { ok: true, info };
      setAgentStatus('online');
      setAgentInfo(info);
      setAgentError('');
      setLastChecked(new Date());
      return { ok: true, info };
    } catch (err) {
      if (seq !== checkSeqRef.current) return { ok: false, error: err.message };
      setAgentStatus('offline');
      setAgentInfo(null);
      setAgentError(err.message || 'Print Agent is offline.');
      setLastChecked(new Date());
      return { ok: false, error: err.message || 'Print Agent is offline.' };
    }
  }, [settings.agent_host, settings.agent_port]);

  const reloadSettings = useCallback(async () => {
    if (!user) {
      setSettings(DEFAULT_PRINTER_SETTINGS);
      setSettingsLoaded(false);
      setAgentStatus('idle');
      setAgentInfo(null);
      return null;
    }
    try {
      const { data } = await api.get('/printer/settings', { params: targetTenantParam });
      const loaded = data.settings
        ? {
            ...DEFAULT_PRINTER_SETTINGS,
            ...data.settings,
            print_config: {
              ...DEFAULT_PRINT_CONFIG,
              ...(data.settings.print_config || {}),
            },
          }
        : DEFAULT_PRINTER_SETTINGS;
      setSettings(loaded);
      setSettingsLoaded(true);
      return loaded;
    } catch {
      setSettingsLoaded(true);
      return null;
    }
  }, [user, isSuperAdmin, selectedTenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    reloadSettings();
  }, [reloadSettings]);

  const saveSettings = useCallback(
    async (nextSettings) => {
      const payload = {
        ...nextSettings,
        ...(isSuperAdmin && selectedTenantId && selectedTenantId !== 'all'
          ? { tenant_id: Number(selectedTenantId) }
          : {}),
      };
      const { data } = await api.put('/printer/settings', payload, { params: targetTenantParam });
      const saved = {
        ...DEFAULT_PRINTER_SETTINGS,
        ...data.settings,
        print_config: {
          ...DEFAULT_PRINT_CONFIG,
          ...(data.settings?.print_config || {}),
        },
      };
      setSettings(saved);
      setSettingsLoaded(true);
      return saved;
    },
    [isSuperAdmin, selectedTenantId] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const listPrinters = useCallback(
    async (overrideHost, overridePort) => {
      const host = overrideHost ?? settings.agent_host ?? 'localhost';
      const port = overridePort ?? settings.agent_port ?? 8000;
      return fetchAgentPrinters(host, port);
    },
    [settings.agent_host, settings.agent_port]
  );

  const sendTestPrint = useCallback(
    async (overrideSettings) => {
      const cfgSource = overrideSettings || settings;
      return testAgentPrinter(
        cfgSource.agent_host,
        cfgSource.agent_port,
        cfgSource.printer_name,
        {
          ...(cfgSource.print_config || {}),
          paper_width: cfgSource.paper_width,
        }
      );
    },
    [settings]
  );

  const printGatePass = useCallback(
    async (sale, options = {}) => {
      return printSaleGatePass(sale, settings, options);
    },
    [settings]
  );

  const agentBaseUrl = buildAgentBaseUrl(settings.agent_host, settings.agent_port);

  return (
    <PrinterContext.Provider
      value={{
        settings,
        settingsLoaded,
        agentBaseUrl,
        agentStatus,
        agentInfo,
        agentError,
        lastChecked,
        guideOpen,
        setGuideOpen,
        openAgentGuide: () => setGuideOpen(true),
        reloadSettings,
        saveSettings,
        checkHealth,
        listPrinters,
        sendTestPrint,
        printGatePass,
      }}
    >
      {children}
    </PrinterContext.Provider>
  );
}

export function usePrinter() {
  const ctx = useContext(PrinterContext);
  if (!ctx) throw new Error('usePrinter must be used within PrinterProvider');
  return ctx;
}
