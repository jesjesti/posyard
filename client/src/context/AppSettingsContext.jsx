import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const DEFAULT_BUSINESS_NAME = 'Default';
const AppSettingsContext = createContext(null);

export function AppSettingsProvider({ children }) {
  const [businessName, setBusinessName] = useState(DEFAULT_BUSINESS_NAME);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const refreshAppSettings = useCallback(async () => {
    try {
      const { data } = await api.get('/settings/public');
      setBusinessName(data?.business_name || DEFAULT_BUSINESS_NAME);
      setUpdatedAt(data?.updated_at || null);
    } catch {
      // Keep default/previous value if API is unreachable during startup
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshAppSettings();
  }, [refreshAppSettings]);

  const updateBusinessName = useCallback(async (nextName) => {
    const { data } = await api.put('/settings', { business_name: nextName });
    const savedName = data?.settings?.business_name || DEFAULT_BUSINESS_NAME;
    setBusinessName(savedName);
    setUpdatedAt(data?.settings?.updated_at || null);
    return savedName;
  }, []);

  return (
    <AppSettingsContext.Provider
      value={{
        businessName,
        updatedAt,
        loaded,
        refreshAppSettings,
        updateBusinessName,
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings() {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) throw new Error('useAppSettings must be used within AppSettingsProvider');
  return ctx;
}
