import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { setUnauthorizedHandler } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState([]);
  const [selectedTenantId, setSelectedTenantId] = useState('all');

  const fetchTenants = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/tenants');
      setTenants(data.tenants || []);
    } catch {
      setTenants([]);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      if (data.user?.is_super_admin) {
        await fetchTenants();
      } else {
        setTenants([]);
        setSelectedTenantId('all');
      }
    } catch {
      setUser(null);
      setTenants([]);
    } finally {
      setLoading(false);
    }
  }, [fetchTenants]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    refreshMe();
  }, [refreshMe]);

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password });
    setUser(data.user);
    setSelectedTenantId('all');
    if (data.user?.is_super_admin) {
      await fetchTenants();
    }
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      setTenants([]);
      setSelectedTenantId('all');
    }
  };

  // Only regular yard users (excludes Head Office / super admins)
  const yards = tenants.filter((t) => !t.is_super_admin);

  const tenantParams = user?.is_super_admin && selectedTenantId !== 'all' ? { tenantId: selectedTenantId } : {};

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        tenants,
        yards,
        selectedTenantId,
        setSelectedTenantId,
        tenantParams,
        fetchTenants,
        login,
        logout,
        refreshMe,
        isSuperAdmin: Boolean(user?.is_super_admin),
        showTenantColumn: Boolean(user?.is_super_admin && selectedTenantId === 'all'),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
