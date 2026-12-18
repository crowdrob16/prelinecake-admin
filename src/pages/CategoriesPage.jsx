import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api, { resolveImageUrl, handleImageError } from '../api/client';
import { useAdminAuth } from '../context/AdminAuthContext';

const emptyForm = {
  name: '',
  slug: '',
  description: '',
  image: '',
  displayOrder: 0,
  isActive: true,
};

export default function CategoriesPage() {
  const { can } = useAdminAuth();
  const canEdit = can('manageCatalog');
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    api
      .get('/admin/categories')
      .then((res) => setCategories(res.data.data))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load categories'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditingId(cat._id);
    setForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description || '',
      image: cat.image || '',
      displayOrder: cat.displayOrder || 0,
      isActive: Boolean(cat.isActive),
    });
    setError('');
    setModalOpen(true);
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('images', file);
      const res = await api.post('/admin/upload', fd);
      if (res.data.files?.[0]) {
        setForm((prev) => ({ ...prev, image: res.data.files[0] }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await api.put(`/admin/categories/${editingId}`, form);
      } else {
        await api.post('/admin/categories', form);
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setError('');
    try {
      await api.delete(`/admin/categories/${cat._id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete category');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Categories</h1>
          <p>Manage dynamic bakery categories, slugs, images, and visibility.</p>
        </div>
        {canEdit && (
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Category
          </button>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <p>Loading categories...</p>
        ) : categories.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No categories found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Name</th>
                  <th>Slug</th>
                  <th>Products</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat._id}>
                    <td>
                      <img className="thumb" src={resolveImageUrl(cat.image)} alt={cat.name} onError={handleImageError} />
                    </td>
                    <td>
                      <strong>{cat.name}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{cat.description}</div>
                    </td>
                    <td><code>{cat.slug}</code></td>
                    <td>{cat.productCount || 0}</td>
                    <td>
                      <span className={`badge ${cat.isActive ? 'badge-green' : 'badge-gray'}`}>
                        {cat.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {canEdit ? <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-outline btn-sm" onClick={() => openEdit(cat)}>
                          <Pencil size={14} />
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(cat)}>
                          <Trash2 size={14} />
                        </button>
                      </div> : <small style={{ color: 'var(--muted)' }}>View only</small>}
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
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingId ? 'Edit Category' : 'New Category'}</h2>
              <button className="btn btn-outline btn-sm" onClick={() => setModalOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              {error && <div className="alert-error">{error}</div>}
              <div className="form-group">
                <label>Category Name</label>
                <input
                  className="input"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Slug (auto-generated if blank)</label>
                <input
                  className="input"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Image URL or Upload</label>
                <input
                  className="input"
                  value={form.image}
                  onChange={(e) => setForm({ ...form, image: e.target.value })}
                  placeholder="https://... or upload below"
                />
                <input type="file" accept="image/*" onChange={handleUpload} style={{ marginTop: 8 }} />
                {uploading && <small>Uploading image...</small>}
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label>Display Order</label>
                  <input
                    type="number"
                    className="input"
                    value={form.displayOrder}
                    onChange={(e) => setForm({ ...form, displayOrder: Number(e.target.value) })}
                  />
                </div>
                <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 24 }}>
                  <input
                    id="cat-active"
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  <label htmlFor="cat-active" style={{ margin: 0 }}>Active on storefront</label>
                </div>
              </div>
              <button className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Category'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
