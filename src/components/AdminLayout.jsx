import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderTree,
  CakeSlice,
  ShoppingBag,
  Users,
  TicketPercent,
  BarChart3,
  FileText,
  Sparkles,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useLiveOrders } from '../context/LiveOrdersContext';
import ChangePasswordModal from './ChangePasswordModal';
import LiveAlerts from './LiveAlerts';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'Orders', icon: ShoppingBag, alertType: 'order' },
  { to: '/custom-orders', label: 'Custom Orders', icon: Sparkles, alertType: 'custom' },
  { to: '/products', label: 'Products', icon: CakeSlice },
  { to: '/categories', label: 'Categories', icon: FolderTree },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/coupons', label: 'Coupons', icon: TicketPercent },
  { to: '/reports', label: 'Sales Reports', icon: BarChart3 },
  { to: '/content', label: 'Website Content', icon: FileText },
  { to: '/staff', label: 'Staff & Roles', icon: ShieldCheck, permission: 'manageStaff' },
];

const ROLE_LABELS = { superadmin: 'Super Admin', admin: 'Admin', manager: 'Manager' };

export default function AdminLayout() {
  const { admin, logout, can } = useAdminAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const { alerts } = useLiveOrders();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const unreadCount = (type) => alerts.filter((a) => a.unread && a.type === type).length;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div>
            <strong>pralinecakes</strong>
            <span>Admin Console</span>
          </div>
          <button
            className="mobile-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.filter((item) => !item.permission || can(item.permission)).map(({ to, label, icon: Icon, end, alertType }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{label}</span>
              {alertType && unreadCount(alertType) > 0 && (
                <span className="nav-count">{unreadCount(alertType)}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="admin-user-chip">
            <div className="avatar">{admin?.name?.[0] || 'A'}</div>
            <div>
              <strong>{admin?.name}</strong>
              <small>{admin?.email}</small>
              <small>{ROLE_LABELS[admin?.role] || admin?.role}</small>
            </div>
          </div>
          <button className="logout-btn" onClick={() => setPasswordOpen(true)}>
            <KeyRound size={16} />
            <span>Change password</span>
          </button>
          <button className="logout-btn" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <button
            className="mobile-menu-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <LiveAlerts />
          <div className="topbar-meta">
            <span className="env-badge">{ROLE_LABELS[admin?.role] || 'Staff'}</span>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
        {passwordOpen && <ChangePasswordModal onClose={() => setPasswordOpen(false)} />}
      </div>
    </div>
  );
}
