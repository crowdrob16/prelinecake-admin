import { createContext, useContext, useEffect, useState } from 'react';
import api, { hasPermission } from '../api/client';

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('sb_admin_token');
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/admin/auth/me')
      .then((res) => setAdmin(res.data.admin))
      .catch(() => {
        localStorage.removeItem('sb_admin_token');
        setAdmin(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/admin/auth/login', { email, password });
    localStorage.setItem('sb_admin_token', res.data.token);
    setAdmin(res.data.admin);
    return res.data.admin;
  };

  const logout = async () => {
    try {
      await api.post('/admin/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('sb_admin_token');
    setAdmin(null);
  };

  return (
    <AdminAuthContext.Provider
      value={{ admin, loading, login, logout, can: (permission) => hasPermission(admin, permission) }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
