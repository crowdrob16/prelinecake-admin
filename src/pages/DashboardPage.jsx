import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveEvent } from '../context/LiveOrdersContext';
import api, { resolveImageUrl, handleImageError, money } from '../api/client';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/dashboard')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  useLiveEvent(() => {
    api.get('/admin/dashboard').then((res) => setData(res.data.data)).catch(() => {});
  });

  if (loading) return <p>Loading dashboard statistics...</p>;
  if (error) return <div className="alert-error">{error}</div>;

  const {
    counts,
    revenue,
    windows,
    revenueChart,
    recentOrders,
    bestSellingProducts,
    recentCustomers,
    customOrders,
    lowStock = [],
    lowStockThreshold,
    upcomingDeliveries = [],
  } = data;

  const actions = [
    { label: 'Orders awaiting confirmation', value: counts.pendingOrders, to: '/orders', tone: counts.pendingOrders ? 'badge-amber' : 'badge-green' },
    { label: 'Custom requests to quote', value: customOrders?.newRequests || 0, to: '/custom-orders', tone: customOrders?.newRequests ? 'badge-amber' : 'badge-green' },
    { label: 'Quotes approved, confirm order', value: customOrders?.approvedAwaitingConfirmation || 0, to: '/custom-orders', tone: customOrders?.approvedAwaitingConfirmation ? 'badge-amber' : 'badge-green' },
    { label: 'Low / out-of-stock items', value: lowStock.length, to: '/products', tone: lowStock.length ? 'badge-red' : 'badge-green' },
  ];
  const maxChartRev = Math.max(1, ...revenueChart.map((d) => d.revenue));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Dashboard Overview</h1>
          <p>What needs attention today, and how the business is performing.</p>
        </div>
      </div>

      <div className="stats-grid">
        {actions.map((a) => (
          <Link key={a.label} to={a.to} className="stat-card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span>{a.label}</span>
            <strong>
              <span className={`badge ${a.tone}`} style={{ fontSize: '1.1rem' }}>{a.value}</span>
            </strong>
            <small>Open →</small>
          </Link>
        ))}
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span>Gross Sales</span>
          <strong>{money(revenue.grossSales)}</strong>
          <small>Discounts: {money(revenue.totalDiscounts)}</small>
        </div>
        <div className="stat-card">
          <span>Net Revenue</span>
          <strong>{money(revenue.netRevenue)}</strong>
          <small>Collected: {money(revenue.collectedPayments)} · Refunds: {money(revenue.refunds)}</small>
        </div>
        <div className="stat-card">
          <span>Total Orders</span>
          <strong>{counts.totalOrders}</strong>
          <small>
            New: {counts.pendingOrders} · Confirmed: {counts.confirmedOrders} · Delivered:{' '}
            {counts.deliveredOrders} · Cancelled: {counts.cancelledOrders}
          </small>
        </div>
        <div className="stat-card">
          <span>Catalog & Customers</span>
          <strong>{counts.totalProducts} products</strong>
          <small>{counts.totalCategories} categories · {counts.totalCustomers} customers</small>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span>Today&apos;s Net Sales</span>
          <strong>{money(windows.daily.netRevenue)}</strong>
          <small>{windows.daily.totalOrders} order(s)</small>
        </div>
        <div className="stat-card">
          <span>Last 7 Days Net Sales</span>
          <strong>{money(windows.weekly.netRevenue)}</strong>
          <small>{windows.weekly.totalOrders} order(s)</small>
        </div>
        <div className="stat-card">
          <span>This Month Net Sales</span>
          <strong>{money(windows.monthly.netRevenue)}</strong>
          <small>{windows.monthly.totalOrders} order(s)</small>
        </div>
        <div className="stat-card">
          <span>Custom Cakes This Month</span>
          <strong>{money(customOrders?.monthly?.revenue)}</strong>
          <small>
            {customOrders?.monthly?.orders || 0} confirmed · {customOrders?.inProduction || 0} in production ·{' '}
            {customOrders?.awaitingCustomer || 0} awaiting customer
          </small>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="page-header" style={{ marginBottom: 10 }}>
            <h2>Upcoming Deliveries (next 3 days)</h2>
          </div>
          {upcomingDeliveries.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>No deliveries scheduled. Set expected delivery dates on orders to see them here.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Reference</th><th>Customer</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {upcomingDeliveries.map((d) => (
                    <tr key={d.ref}>
                      <td>{new Date(d.date).toLocaleDateString()}</td>
                      <td>
                        <Link to={`${d.type === 'custom' ? '/custom-orders' : '/orders'}?search=${encodeURIComponent(d.ref)}`}>
                          <strong>{d.ref}</strong>
                        </Link>
                        {d.type === 'custom' && <small style={{ color: 'var(--muted)' }}> (custom)</small>}
                      </td>
                      <td>{d.customer}</td>
                      <td><span className="badge badge-amber">{d.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="page-header" style={{ marginBottom: 10 }}>
            <h2>Low Stock (≤ {lowStockThreshold})</h2>
            <Link to="/products" className="btn btn-outline btn-sm">Manage stock</Link>
          </div>
          {lowStock.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>All active products are well stocked.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Product</th><th>Size</th><th>Stock</th></tr>
                </thead>
                <tbody>
                  {lowStock.slice(0, 10).map((p) => (
                    <tr key={`${p.productId}-${p.variant}`}>
                      <td>{p.name}</td>
                      <td>{p.variant || '—'}</td>
                      <td><span className={`badge ${p.stock === 0 ? 'badge-red' : 'badge-amber'}`}>{p.stock === 0 ? 'Out' : p.stock}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {lowStock.length > 10 && <small style={{ color: 'var(--muted)' }}>+{lowStock.length - 10} more</small>}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2>14-Day Net Revenue Trend (shop orders)</h2>
        {revenueChart.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No orders recorded in the last 14 days yet.</p>
        ) : (
          <div className="chart-bars">
            {revenueChart.map((point) => (
              <div key={point._id} className="chart-bar-col" title={`${point._id}: ${money(point.revenue)}`}>
                <div
                  className="chart-bar"
                  style={{ height: `${Math.max(6, (point.revenue / maxChartRev) * 120)}px` }}
                />
                <small>{point._id.slice(5)}</small>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="page-header" style={{ marginBottom: 10 }}>
            <h2>Recent Orders</h2>
            <Link to="/orders" className="btn btn-outline btn-sm">
              View all
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>No orders yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((o) => (
                    <tr key={o._id}>
                      <td>
                        <Link to={`/orders?search=${encodeURIComponent(o.orderNumber)}`}><strong>{o.orderNumber}</strong></Link>
                      </td>
                      <td>{o.customerSnapshot?.fullName}</td>
                      <td>{money(o.pricing?.grandTotal)}</td>
                      <td><span className="badge badge-amber">{o.orderStatus}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2>Best-Selling Products</h2>
          {bestSellingProducts.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>No product sales recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Units</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {bestSellingProducts.map((p) => (
                    <tr key={p._id}>
                      <td style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {p.image && <img className="thumb" src={resolveImageUrl(p.image)} alt="" onError={handleImageError} />}
                        <span>{p.name}</span>
                      </td>
                      <td>{p.unitsSold}</td>
                      <td>{money(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3 style={{ marginTop: 20 }}>Recent Customers</h3>
          {recentCustomers.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>No customers yet.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {recentCustomers.map((c) => (
                <li key={c._id} style={{ marginBottom: 4 }}>
                  <strong>{c.fullName}</strong> — {c.totalOrders} order(s) ({money(c.totalSpent)})
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
