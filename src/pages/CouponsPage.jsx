import { useEffect, useState } from 'react';
import { History, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import api, { money } from '../api/client';
import { useAdminAuth } from '../context/AdminAuthContext';

const todayStr = () => new Date().toISOString().slice(0, 10);
const nextMonthStr = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
};

const emptyCoupon = {
  name: '',
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: 10,
  minOrderAmount: 0,
  maxDiscountAmount: '',
  applicableTo: 'all',
  applicableCategories: [],
  applicableProducts: [],
  startDate: todayStr(),
  expiryDate: nextMonthStr(),
  totalUsageLimit: '',
  perCustomerLimit: 1,
  isActive: true,
  isPublic: true,
};

export default function CouponsPage() {
  const { can } = useAdminAuth();
  const canEdit = can('manageCatalog');
  const [coupons, setCoupons] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyCoupon);
  const [saving, setSaving] = useState(false);
  const [historyData, setHistoryData] = useState(null);

  const load = () => {
    setLoading(true);
    Promise.all([api.get('/admin/coupons'), api.get('/admin/coupons/analytics')])
      .then(([couponsRes, analyticsRes]) => {
        setCoupons(couponsRes.data.data);
        setAnalytics(analyticsRes.data.data);
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load coupons'))
      .finally(() => setLoading(false));
  };

  const loadOptions = () => {
    Promise.all([
      api.get('/admin/categories'),
      api.get('/admin/products', { params: { limit: 100 } }),
    ]).then(([catRes, prodRes]) => {
      setCategories(catRes.data.data || []);
      setProducts(prodRes.data.data || []);
    });
  };

  useEffect(() => {
    load();
    loadOptions();
  }, []);

  const openCreate = () => {
    loadOptions();
    setEditingId(null);
    setForm(emptyCoupon);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (c) => {
    loadOptions();
    setEditingId(c._id);
    const derivedScope =
      c.applicableTo ||
      (c.applicableProducts?.length > 0
        ? 'products'
        : c.applicableCategories?.length > 0
          ? 'categories'
          : 'all');

    setForm({
      name: c.name || c.code,
      code: c.code,
      description: c.description || '',
      discountType: c.discountType,
      discountValue: c.discountValue,
      minOrderAmount: c.minOrderAmount || 0,
      maxDiscountAmount: c.maxDiscountAmount ?? '',
      applicableTo: derivedScope,
      applicableCategories: (c.applicableCategories || []).map((x) => x._id || x),
      applicableProducts: (c.applicableProducts || []).map((x) => x._id || x),
      startDate: c.startDate.slice(0, 10),
      expiryDate: c.expiryDate.slice(0, 10),
      totalUsageLimit: c.totalUsageLimit ?? '',
      perCustomerLimit: c.perCustomerLimit ?? 1,
      isActive: c.isActive,
      isPublic: c.isPublic !== false,
    });
    setError('');
    setModalOpen(true);
  };

  const toggleSelection = (field, id) => {
    setForm((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        discountValue: Number(form.discountValue),
        minOrderAmount: Number(form.minOrderAmount || 0),
        maxDiscountAmount: form.maxDiscountAmount === '' ? null : Number(form.maxDiscountAmount),
        totalUsageLimit: form.totalUsageLimit === '' ? null : Number(form.totalUsageLimit),
        perCustomerLimit: form.perCustomerLimit === '' ? null : Number(form.perCustomerLimit),
      };
      if (editingId) {
        await api.put(`/admin/coupons/${editingId}`, payload);
      } else {
        await api.post('/admin/coupons', payload);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save coupon');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (c) => {
    setError('');
    try {
      await api.patch(`/admin/coupons/${c._id}/toggle`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update coupon status');
    }
  };

  const openHistory = async (c) => {
    setError('');
    try {
      const res = await api.get(`/admin/coupons/${c._id}/history`);
      setHistoryData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load coupon history');
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Delete coupon "${c.code}"?`)) return;
    setError('');
    try {
      await api.delete(`/admin/coupons/${c._id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete coupon');
    }
  };

  const summary = analytics?.summary;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Coupons</h1>
          <p>Create dynamic percentage or fixed coupons with category/product conditions and usage limits.</p>
        </div>
        {canEdit && (
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> New Coupon
          </button>
        )}
      </div>

      {summary && (
        <div className="stats-grid">
          <div className="stat-card"><span>Total Coupons</span><strong>{summary.totalCoupons}</strong></div>
          <div className="stat-card"><span>Active</span><strong>{summary.activeCoupons}</strong></div>
          <div className="stat-card"><span>Inactive</span><strong>{summary.inactiveCoupons}</strong></div>
          <div className="stat-card"><span>Total Redemptions</span><strong>{summary.totalRedemptions}</strong></div>
          <div className="stat-card"><span>Total Discount Given</span><strong>{money(summary.totalDiscountGiven)}</strong></div>
        </div>
      )}

      {error && <div className="alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <p>Loading coupons...</p>
        ) : coupons.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No coupons created yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name &amp; Code</th>
                  <th>Discount</th>
                  <th>Applies To</th>
                  <th>Min Order</th>
                  <th>Usage</th>
                  <th>Validity</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <strong>{c.name || c.code}</strong>
                      <div><code>{c.code}</code></div>
                      {c.isPublic === false && <small style={{ color: 'var(--muted)' }}>Hidden from website list</small>}
                    </td>
                    <td>
                      {c.discountType === 'percentage' ? `${c.discountValue}%` : money(c.discountValue)}
                      {c.maxDiscountAmount != null && (
                        <div><small style={{ color: 'var(--muted)' }}>Max {money(c.maxDiscountAmount)}</small></div>
                      )}
                    </td>
                    <td>
                      {c.applicableTo === 'categories'
                        ? `${c.applicableCategories?.length || 0} Category(s)`
                        : c.applicableTo === 'products'
                          ? `${c.applicableProducts?.length || 0} Product(s)`
                          : 'All Products'}
                    </td>
                    <td>{money(c.minOrderAmount || 0)}</td>
                    <td>
                      {c.usedCount} / {c.totalUsageLimit ?? '∞'}
                      <div><small style={{ color: 'var(--muted)' }}>{c.perCustomerLimit ?? '∞'}/customer</small></div>
                    </td>
                    <td>
                      <small>
                        {new Date(c.startDate).toLocaleDateString()} – {new Date(c.expiryDate).toLocaleDateString()}
                      </small>
                    </td>
                    <td>
                      <span className={`badge ${c.isActive ? 'badge-green' : 'badge-gray'}`}>
                        {c.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {canEdit && <button
                          className="btn btn-outline btn-sm"
                          title={c.isActive ? 'Deactivate' : 'Activate'}
                          onClick={() => handleToggle(c)}
                        >
                          <Power size={14} />
                        </button>}
                        <button className="btn btn-outline btn-sm" title="Usage History" onClick={() => openHistory(c)}>
                          <History size={14} />
                        </button>
                        {canEdit && (
                          <>
                            <button className="btn btn-outline btn-sm" title="Edit" onClick={() => openEdit(c)}>
                              <Pencil size={14} />
                            </button>
                            <button className="btn btn-danger btn-sm" title="Delete" onClick={() => handleDelete(c)}>
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-panel" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingId ? 'Edit Coupon' : 'Create Coupon'}</h2>
              <button className="btn btn-outline btn-sm" onClick={() => setModalOpen(false)}>Close</button>
            </div>
            <form onSubmit={handleSubmit}>
              {error && <div className="alert-error">{error}</div>}
              <div className="grid-2">
                <div className="form-group">
                  <label>Coupon Name *</label>
                  <input
                    className="input"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Festive 20% Off"
                  />
                </div>
                <div className="form-group">
                  <label>Coupon Code *</label>
                  <input
                    className="input"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="FESTIVE20"
                  />
                </div>
                <div className="form-group">
                  <label>Discount Type</label>
                  <select
                    className="select"
                    value={form.discountType}
                    onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>{form.discountType === 'percentage' ? 'Discount Percentage (%)' : 'Discount Amount (₹)'}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={form.discountType === 'percentage' ? 100 : undefined}
                    className="input"
                    required
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Minimum Order Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input"
                    value={form.minOrderAmount}
                    onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Maximum Discount Amount (₹ optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input"
                    value={form.maxDiscountAmount}
                    onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Start Date *</label>
                  <input
                    type="date"
                    className="input"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Expiry Date *</label>
                  <input
                    type="date"
                    className="input"
                    required
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Total Usage Limit (optional)</label>
                  <input
                    type="number"
                    min="1"
                    className="input"
                    value={form.totalUsageLimit}
                    onChange={(e) => setForm({ ...form, totalUsageLimit: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Per Customer Usage Limit</label>
                  <input
                    type="number"
                    min="1"
                    className="input"
                    value={form.perCustomerLimit}
                    onChange={(e) => setForm({ ...form, perCustomerLimit: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Applicable To</label>
                <select
                  className="select"
                  value={form.applicableTo}
                  onChange={(e) => setForm({ ...form, applicableTo: e.target.value })}
                >
                  <option value="all">All Products</option>
                  <option value="categories">Selected Categories</option>
                  <option value="products">Selected Products</option>
                </select>
              </div>

              {form.applicableTo === 'categories' && (
                <div className="form-group">
                  <label>Select Categories ({form.applicableCategories.length} selected)</label>
                  <div style={{ maxHeight: 150, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: 10, display: 'grid', gap: 6 }}>
                    {categories.map((cat) => (
                      <label key={cat._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400, margin: 0 }}>
                        <input
                          type="checkbox"
                          checked={form.applicableCategories.includes(cat._id)}
                          onChange={() => toggleSelection('applicableCategories', cat._id)}
                        />
                        {cat.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {form.applicableTo === 'products' && (
                <div className="form-group">
                  <label>Select Products ({form.applicableProducts.length} selected)</label>
                  <div style={{ maxHeight: 170, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: 10, display: 'grid', gap: 6 }}>
                    {products.map((prod) => (
                      <label key={prod._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400, margin: 0 }}>
                        <input
                          type="checkbox"
                          checked={form.applicableProducts.includes(prod._id)}
                          onChange={() => toggleSelection('applicableProducts', prod._id)}
                        />
                        {prod.name} ({money(prod.discountPrice ?? prod.price)})
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="form-group">
                <label>Description</label>
                <input
                  className="input"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Active
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                <input
                  type="checkbox"
                  checked={form.isPublic}
                  onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                />
                Show in the coupon list on the website (untick for private codes)
              </label>
              <button className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Coupon'}
              </button>
            </form>
          </div>
        </div>
      )}

      {historyData && (
        <div className="modal-backdrop" onClick={() => setHistoryData(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Redemption History — {historyData.coupon.code}</h2>
              <button className="btn btn-outline btn-sm" onClick={() => setHistoryData(null)}>Close</button>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              Total Redemptions: <strong>{historyData.coupon.usedCount}</strong>
              {historyData.coupon.totalUsageLimit ? ` / ${historyData.coupon.totalUsageLimit}` : ''}
            </p>
            {historyData.orders.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>No orders have redeemed this coupon yet.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Customer</th>
                      <th>Discount</th>
                      <th>Order Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyData.orders.map((o) => (
                      <tr key={o._id}>
                        <td><strong>{o.orderNumber}</strong></td>
                        <td>{o.customerSnapshot?.fullName}</td>
                        <td>{money(o.pricing?.discountAmount)}</td>
                        <td><span className="badge badge-amber">{o.orderStatus}</span></td>
                        <td>{new Date(o.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
