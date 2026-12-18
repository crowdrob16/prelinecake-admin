import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api, { errorMessage, resolveImageUrl, handleImageError, money } from '../api/client';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useLiveEvent } from '../context/LiveOrdersContext';
import useDebounced from '../hooks/useDebounced';

const LOW_STOCK = 5;
// Products with variants sell from variant stock; simple products from base stock.
const sellableStock = (p) =>
  p.variants?.length
    ? p.variants.filter((v) => v.isAvailable !== false).reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
    : Number(p.stock) || 0;

const emptyProduct = {
  name: '',
  slug: '',
  shortDescription: '',
  description: '',
  category: '',
  price: 0,
  discountPrice: '',
  stock: 20,
  badge: '',
  images: [],
  variants: [],
  isAvailable: true,
  isFeatured: false,
  isBestSeller: false,
  isNewArrival: false,
  isActive: true,
};

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const { can } = useAdminAuth();
  const canEdit = can('manageCatalog');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [statusFilter, setStatusFilter] = useState('');
  const [modalError, setModalError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [saving, setSaving] = useState(false);

  const latestLoad = useRef(0);

  const loadProducts = ({ quiet = false } = {}) => {
    const request = ++latestLoad.current;
    if (!quiet) setLoading(true);
    api
      .get('/admin/products', { params: { search: debouncedSearch, category: categoryFilter, status: statusFilter, page, limit: 12 } })
      .then((res) => {
        if (request !== latestLoad.current) return;
        setProducts(res.data.data);
        setPagination(res.data.pagination);
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load products'))
      .finally(() => request === latestLoad.current && setLoading(false));
  };

  const loadCategories = () =>
    api.get('/admin/categories').then((res) => {
      setCategories(res.data.data);
      return res.data.data;
    });

  useEffect(() => {
    loadCategories();
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => loadProducts(), [debouncedSearch, categoryFilter, statusFilter, page]);

  // Orders change stock.
  useLiveEvent((update) => {
    if (update.type !== 'custom') loadProducts({ quiet: true });
  });

  const openCreate = async () => {
    const latest = await loadCategories();
    setEditingId(null);
    setForm({ ...emptyProduct, category: latest[0]?._id || '' });
    setModalError('');
    setModalOpen(true);
  };

  const openEdit = async (p) => {
    await loadCategories();
    setEditingId(p._id);
    setForm({
      name: p.name,
      slug: p.slug,
      shortDescription: p.shortDescription || '',
      description: p.description || '',
      category: p.category?._id || p.category || '',
      price: p.price,
      discountPrice: p.discountPrice ?? '',
      stock: p.stock ?? 0,
      // Sent back on save, so orders placed while this form is open keep their stock change.
      originalStock: p.stock ?? 0,
      badge: p.badge || '',
      images: p.images || [],
      variants: (p.variants || []).map((v) => ({ ...v, originalStock: v.stock })),
      isAvailable: p.isAvailable,
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isNewArrival: p.isNewArrival,
      isActive: p.isActive,
    });
    setModalError('');
    setModalOpen(true);
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('images', f));
      const res = await api.post('/admin/upload', fd);
      setForm((prev) => ({ ...prev, images: [...prev.images, ...(res.data.files || [])] }));
    } catch (err) {
      setModalError(errorMessage(err, 'Upload failed'));
    }
  };

  const addVariant = () => {
    setForm((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        { label: '', weight: '', price: prev.price || 0, discountPrice: null, stock: 10, isAvailable: true },
      ],
    }));
  };

  const updateVariant = (idx, key, value) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v, i) => (i === idx ? { ...v, [key]: value } : v)),
    }));
  };

  const removeVariant = (idx) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setModalError('');
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        discountPrice: form.discountPrice === '' ? null : Number(form.discountPrice),
        stock: Number(form.stock),
      };
      if (editingId) {
        await api.put(`/admin/products/${editingId}`, payload);
      } else {
        await api.post('/admin/products', payload);
      }
      setModalOpen(false);
      loadProducts();
    } catch (err) {
      setModalError(errorMessage(err, 'Failed to save product'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete "${p.name}" permanently?\n\nTip: untick "Active" instead to hide it from the shop while keeping it for reports.`)) return;
    try {
      await api.delete(`/admin/products/${p._id}`);
      loadProducts();
    } catch (err) {
      setError(err.response?.data?.message || 'Delete failed');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Products</h1>
          <p>Manage bakery catalog items, pricing, variants, stock, and homepage flags.</p>
        </div>
        {canEdit && (
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Product
          </button>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}

      {categories.length === 0 && (
        <div className="alert-error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <span>No categories found. Please create a category first before adding products.</span>
          <Link to="/categories" className="btn btn-primary btn-sm">
            Go to Category Management →
          </Link>
        </div>
      )}

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search products..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
        <select
          className="select"
          value={categoryFilter}
          onChange={(e) => {
            setPage(1);
            setCategoryFilter(e.target.value);
          }}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="select"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="card">
        {loading ? (
          <p>Loading products...</p>
        ) : products.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No products match your filter.</p>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <img className="thumb" src={resolveImageUrl(p.images?.[0])} alt={p.name} onError={handleImageError} />
                      </td>
                      <td>
                        <strong>{p.name}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                          {p.isFeatured && 'Featured · '}
                          {p.isBestSeller && 'Best Seller · '}
                          {p.isNewArrival && 'New'}
                        </div>
                      </td>
                      <td>{p.category?.name || '—'}</td>
                      <td>
                        {money(p.discountPrice ?? p.price)}
                        {p.discountPrice != null && (
                          <small style={{ textDecoration: 'line-through', marginLeft: 6, color: 'var(--muted)' }}>
                            {money(p.price)}
                          </small>
                        )}
                      </td>
                      <td>
                        {(() => {
                          const qty = sellableStock(p);
                          return (
                            <span className={`badge ${qty === 0 ? 'badge-red' : qty <= LOW_STOCK ? 'badge-amber' : 'badge-green'}`}>
                              {qty}{qty > 0 && qty <= LOW_STOCK ? ' (low)' : ''}
                            </span>
                          );
                        })()}
                        {p.variants?.length > 0 && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 4 }}>
                            {p.variants.map((v) => `${v.label}: ${v.stock}`).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${p.isActive && p.isAvailable && sellableStock(p) > 0 ? 'badge-green' : 'badge-gray'}`}>
                          {!p.isActive ? 'Inactive' : !p.isAvailable || sellableStock(p) === 0 ? 'Out of Stock' : 'Available'}
                        </span>
                      </td>
                      <td>
                        {canEdit ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button className="btn btn-outline btn-sm" onClick={() => openEdit(p)} title="Edit">
                              <Pencil size={14} />
                            </button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleDelete(p)} title="Delete">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ) : (
                          <small style={{ color: 'var(--muted)' }}>View only</small>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagination.pages > 1 && (
              <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
                <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Prev
                </button>
                <span style={{ alignSelf: 'center', fontSize: '0.85rem' }}>
                  Page {page} of {pagination.pages}
                </span>
                <button
                  className="btn btn-outline btn-sm"
                  disabled={page >= pagination.pages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingId ? 'Edit Product' : 'New Product'}</h2>
              <button className="btn btn-outline btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              {modalError && <div className="alert-error">{modalError}</div>}
              {categories.length === 0 && (
                <div className="alert-error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <span>Please create a category first.</span>
                  <Link to="/categories" className="btn btn-primary btn-sm" onClick={() => setModalOpen(false)}>
                    Create Category →
                  </Link>
                </div>
              )}
              <div className="grid-2">
                <div className="form-group">
                  <label>Product Name</label>
                  <input
                    className="input"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Category</label>
                  <select
                    className="select"
                    required
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Short Description</label>
                <input
                  className="input"
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Full Description</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label>Base Price (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Discount Price (₹ optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input"
                    value={form.discountPrice}
                    onChange={(e) => setForm({ ...form, discountPrice: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>{form.variants.length ? 'Base Stock (unused: variants carry their own stock)' : 'Stock'}</label>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Badge (e.g. Bestseller, New)</label>
                  <input
                    className="input"
                    value={form.badge}
                    onChange={(e) => setForm({ ...form, badge: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Product Images</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    className="input"
                    placeholder="Paste image URL..."
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      if (!imageUrlInput.trim()) return;
                      setForm((prev) => ({ ...prev, images: [...prev.images, imageUrlInput.trim()] }));
                      setImageUrlInput('');
                    }}
                  >
                    Add URL
                  </button>
                </div>
                <input type="file" multiple accept="image/*" onChange={handleImageUpload} />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  {form.images.map((img, idx) => (
                    <div key={idx} style={{ position: 'relative' }}>
                      <img className="thumb" src={resolveImageUrl(img)} alt="" onError={handleImageError} />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, images: prev.images.filter((_, i) => i !== idx) }))
                        }
                        style={{
                          position: 'absolute',
                          top: -6,
                          right: -6,
                          borderRadius: '50%',
                          border: 'none',
                          background: '#231915',
                          color: '#fff',
                          width: 18,
                          height: 18,
                          cursor: 'pointer',
                          fontSize: 11,
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <label style={{ margin: 0 }}>Variants (Size / Weight)</label>
                  <button type="button" className="btn btn-outline btn-sm" onClick={addVariant}>
                    + Add Variant
                  </button>
                </div>
                {form.variants.map((v, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr auto', gap: 6, marginBottom: 6 }}>
                    <input
                      className="input"
                      placeholder="Label (e.g. 6 inch)"
                      value={v.label}
                      onChange={(e) => updateVariant(idx, 'label', e.target.value)}
                      required
                    />
                    <input
                      className="input"
                      placeholder="Weight"
                      value={v.weight || ''}
                      onChange={(e) => updateVariant(idx, 'weight', e.target.value)}
                    />
                    <input
                      type="number"
                      className="input"
                      placeholder="Price"
                      value={v.price}
                      onChange={(e) => updateVariant(idx, 'price', Number(e.target.value))}
                      required
                    />
                    <input
                      type="number"
                      className="input"
                      placeholder="Sale price"
                      title="Optional discounted price"
                      value={v.discountPrice ?? ''}
                      onChange={(e) => updateVariant(idx, 'discountPrice', e.target.value === '' ? null : Number(e.target.value))}
                    />
                    <input
                      type="number"
                      className="input"
                      placeholder="Stock"
                      value={v.stock}
                      onChange={(e) => updateVariant(idx, 'stock', Number(e.target.value))}
                    />
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => removeVariant(idx)}>
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
                {[
                  ['isActive', 'Active'],
                  ['isAvailable', 'Available'],
                  ['isFeatured', 'Featured'],
                  ['isBestSeller', 'Best Seller'],
                  ['isNewArrival', 'New Arrival'],
                ].map(([key, label]) => (
                  <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(form[key])}
                      onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
              </div>

              <button className="btn btn-primary" disabled={saving || categories.length === 0}>
                {saving ? 'Saving...' : 'Save Product'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
