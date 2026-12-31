import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';

const CashCheckContext = createContext(null);

export function CashCheckProvider({ children }) {
  const { user, isSuperAdmin } = useAuth();
  const [status, setStatus] = useState({
    loaded: false,
    required: false,
    is_closed: false,
    expected_cash: 0,
    existingCheck: null,
    daySummary: null,
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTab, setDialogTab] = useState(0); // 0=Opening, 1=Close Day

  const refreshStatus = useCallback(async () => {
    if (!user || isSuperAdmin) {
      setStatus({ loaded: true, required: false, is_closed: false, expected_cash: 0, existingCheck: null, daySummary: null });
      return;
    }
    try {
      const { data } = await api.get('/accounting/daily-cash-check/status');
      setStatus({
        loaded: true,
        required: Boolean(data.required),
        is_closed: Boolean(data.is_closed),
        expected_cash: Number(data.expected_cash || 0),
        existingCheck: data.existingCheck || null,
        daySummary: data.daySummary || null,
      });
    } catch {
      setStatus((prev) => ({ ...prev, loaded: true }));
    }
  }, [user, isSuperAdmin]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const openCashDialog = useCallback(
    (tab = null) => {
      refreshStatus();
      if (tab === 0 || tab === 1) {
        setDialogTab(tab);
      } else {
        setDialogTab(status.required ? 0 : 1);
      }
      setDialogOpen(true);
    },
    [refreshStatus, status.required]
  );

  const closeCashDialog = useCallback(() => setDialogOpen(false), []);

  return (
    <CashCheckContext.Provider
      value={{
        cashCheckLoaded: status.loaded,
        cashCheckPending: Boolean(!isSuperAdmin && status.loaded && status.required),
        cashDayClosed: Boolean(!isSuperAdmin && status.loaded && status.is_closed),
        expectedCash: status.expected_cash,
        existingCashCheck: status.existingCheck,
        daySummary: status.daySummary,
        dialogOpen,
        dialogTab,
        setDialogTab,
        openCashDialog,
        closeCashDialog,
        refreshCashStatus: refreshStatus,
      }}
    >
      {children}
    </CashCheckContext.Provider>
  );
}

export function useCashCheck() {
  const ctx = useContext(CashCheckContext);
  if (!ctx) throw new Error('useCashCheck must be used within CashCheckProvider');
  return ctx;
}
