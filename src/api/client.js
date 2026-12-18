import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const ASSET_URL = import.meta.env.VITE_ASSET_URL || 'http://localhost:5000';
// Live updates come from the same server as the API.
export const SOCKET_URL = new URL(API_URL, window.location.origin).origin;

export const FALLBACK_IMAGE = '/fallback-cake.svg';

export function resolveImageUrl(path) {
  if (!path) return FALLBACK_IMAGE;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${ASSET_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function handleImageError(e) {
  e.currentTarget.onerror = null;
  e.currentTarget.src = FALLBACK_IMAGE;
}

export const money = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sb_admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isLoginCall = error.config?.url?.includes('/admin/auth/login');
    if (error.response?.status === 401 && !isLoginCall) {
      // Session expired or account deactivated: send the user back to sign in.
      localStorage.removeItem('sb_admin_token');
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

export const errorMessage = (err, fallback) =>
  err?.response?.data?.details?.[0]?.message || err?.response?.data?.message || fallback;

// Downloads a server-generated file (e.g. CSV export) using the admin's auth token.
export async function downloadFile(url, params, filename) {
  const res = await api.get(url, { params, responseType: 'blob' });
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}

// Builds and downloads a CSV from rows of plain values.
export function downloadCsv(filename, header, rows) {
  const cell = (v) => {
    const s = v == null ? '' : String(v);
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}

// Mirrors the backend role policy (backend/src/middleware/requireRole.js).
const PERMISSIONS = {
  manageCatalog: ['superadmin', 'admin'],
  manageStaff: ['superadmin'],
};

export function hasPermission(admin, permission) {
  return Boolean(admin && PERMISSIONS[permission]?.includes(admin.role));
}

export default api;
