import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import api, { downloadCsv, errorMessage, money } from '../api/client';

export default function ReportsPage() {
  const [period, setPeriod] = useState('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [report, setReport] = useState(null);
  const [couponAnalytics, setCouponAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    if (period === 'custom' && (!startDate || !endDate)) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    Promise.all([
      api.get('/admin/reports/sales', { params: { period, startDate, endDate } }),
      api.get('/admin/coupons/analytics'),
    ])
      .then(([salesRes, couponRes]) => {
        setReport(salesRes.data.data);
        setCouponAnalytics(couponRes.data.data);
      })
      .catch((err) => setError(errorMessage(err, 'Failed to generate report')))
      .finally(() => setLoading(false));
  };

  // Custom ranges load on 'Apply'; presets load immediately.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [period]);

  const rangeLabel = report ? `${new Date(report.range.from).toISOString().slice(0, 10)}_to_${new Date(report.range.to).toISOString().slice(0, 10)}` : '';
  const exportDaily = () =>
    downloadCsv(`daily-sales-${rangeLabel}.csv`, ['Date', 'Orders', 'Gross', 'Discounts', 'Refunds', 'Net'],
      report.dailyBreakdown.map((d) => [d._id, d.orders, d.grossSales, d.discounts, d.refunds, d.netRevenue]));
  const exportProducts = () =>
    downloadCsv(`top-products-${rangeLabel}.csv`, ['Product', 'Units Sold', 'Revenue'],
      report.bestSellingProducts.map((p) => [p.name, p.unitsSold, p.revenue]));
  const exportCoupons = () =>
    downloadCsv('coupon-usage.csv', ['Coupon', 'Code', 'Active', 'Redemptions', 'Discount Given', 'Order Revenue'],
      couponAnalytics.couponUsage.map((c) => [c.name, c.code, c.isActive ? 'yes' : 'no', c.redemptions, c.totalDiscount, c.totalRevenue]));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Sales & Revenue Reports</h1>
          <p>Daily, weekly, monthly, and custom date range financials from shop orders and custom cake orders.</p>
        </div>
      </div>

      <div className="toolbar">
        <select className="select" value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="daily">Today (Daily)</option>
          <option value="weekly">Last 7 Days (Weekly)</option>
          <option value="monthly">This Month (Monthly)</option>
          <option value="custom">Custom Range</option>
        </select>
        {period === 'custom' && (
          <>
            <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            <button className="btn btn-primary" onClick={load}>Apply</button>
          </>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}
      {period === 'custom' && (!startDate || !endDate) && !report && (
        <p style={{ color: 'var(--muted)' }}>Choose a start and end date, then click Apply.</p>
      )}

      {loading ? (
        <p>Generating report...</p>
      ) : report ? (
        <>
          <div className="stats-grid">
            <div className="stat-card"><span>Total Orders</span><strong>{report.summary.totalOrders}</strong></div>
            <div className="stat-card"><span>Completed</span><strong>{report.summary.completedOrders}</strong></div>
            <div className="stat-card"><span>Cancelled</span><strong>{report.summary.cancelledOrders}</strong></div>
            <div className="stat-card"><span>Gross Sales</span><strong>{money(report.summary.grossSales)}</strong></div>
            <div className="stat-card"><span>Discounts</span><strong>{money(report.summary.totalDiscounts)}</strong></div>
            <div className="stat-card"><span>Refunds</span><strong>{money(report.summary.refunds)}</strong></div>
            <div className="stat-card"><span>Net Revenue (Shop)</span><strong>{money(report.summary.netRevenue)}</strong><small>Collected: {money(report.summary.collectedPayments)}</small></div>
            <div className="stat-card"><span>Custom Cake Revenue</span><strong>{money(report.customOrders?.revenue)}</strong><small>{report.customOrders?.orders || 0} confirmed · collected {money(report.customOrders?.collected)}</small></div>
            <div className="stat-card"><span>Total Business Revenue</span><strong>{money(report.combinedNetRevenue)}</strong><small>Shop net + custom cakes</small></div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="page-header" style={{ marginBottom: 10 }}>
                <h2>Daily Breakdown</h2>
                {report.dailyBreakdown.length > 0 && <button className="btn btn-outline btn-sm" onClick={exportDaily}><Download size={14} /> CSV</button>}
              </div>
              {report.dailyBreakdown.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>No orders in selected range.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Orders</th>
                        <th>Gross</th>
                        <th>Discounts</th>
                        <th>Refunds</th>
                        <th>Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.dailyBreakdown.map((d) => (
                        <tr key={d._id}>
                          <td>{d._id}</td>
                          <td>{d.orders}</td>
                          <td>{money(d.grossSales)}</td>
                          <td>{money(d.discounts)}</td>
                          <td>{money(d.refunds)}</td>
                          <td><strong>{money(d.netRevenue)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="page-header" style={{ marginBottom: 10 }}>
                <h2>Top Products in Period</h2>
                {report.bestSellingProducts.length > 0 && <button className="btn btn-outline btn-sm" onClick={exportProducts}><Download size={14} /> CSV</button>}
              </div>
              {report.bestSellingProducts.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>No product sales in selected range.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Units Sold</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.bestSellingProducts.map((p) => (
                        <tr key={p._id}>
                          <td>{p.name}</td>
                          <td>{p.unitsSold}</td>
                          <td>{money(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {couponAnalytics && (
            <div className="card">
              <div className="page-header" style={{ marginBottom: 10 }}>
                <h2>Coupon Usage Report (all time)</h2>
                <button className="btn btn-outline btn-sm" onClick={exportCoupons}><Download size={14} /> CSV</button>
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--muted)', marginBottom: 14 }}>
                Total Coupons: <strong>{couponAnalytics.summary.totalCoupons}</strong> · Active:{' '}
                <strong>{couponAnalytics.summary.activeCoupons}</strong> · Inactive:{' '}
                <strong>{couponAnalytics.summary.inactiveCoupons}</strong> · Total Redemptions:{' '}
                <strong>{couponAnalytics.summary.totalRedemptions}</strong> · Total Discount Given:{' '}
                <strong>{money(couponAnalytics.summary.totalDiscountGiven)}</strong>
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Coupon</th>
                      <th>Code</th>
                      <th>Status</th>
                      <th>Redemptions</th>
                      <th>Discount Given</th>
                      <th>Net Order Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {couponAnalytics.couponUsage.map((c) => (
                      <tr key={c._id}>
                        <td>{c.name}</td>
                        <td><code>{c.code}</code></td>
                        <td>
                          <span className={`badge ${c.isActive ? 'badge-green' : 'badge-gray'}`}>
                            {c.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>{c.redemptions}</td>
                        <td>{money(c.totalDiscount)}</td>
                        <td>{money(c.totalRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
