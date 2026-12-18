import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api, { errorMessage } from '../api/client';
import { useAdminAuth } from '../context/AdminAuthContext';

const ROLES = [
  { value: 'manager', label: 'Manager', help: 'Orders, custom orders, customers, dashboard & reports. Catalog, coupons and content are view-only.' },
  { value: 'admin', label: 'Admin', help: 'Everything except managing staff accounts.' },
  { value: 'superadmin', label: 'Super Admin', help: 'Full access, including staff accounts and roles.' },
];
const roleLabel = (r) => ROLES.find((x) => x.value === r)?.label || r;
const emptyForm = { name: '', email: '', password: '', role: 'manager' };

export default function StaffPage() {
  const { admin } = useAdminAuth();
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // { mode: 'create' } | { mode: 'edit', member }
  const [form, setForm] = useState(emptyForm);
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () =>
    api
      .get('/admin/staff')
      .then((res) => setStaff(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load staff')))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setForm(emptyForm);
    setModalError('');
    setModal({ mode: 'create' });
  };

  const openEdit = (member) => {
    setForm({ name: member.name, email: member.email, password: '', role: member.role });
    setModalError('');
    setModal({ mode: 'edit', member });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setModalError('');
    try {
      if (modal.mode === 'create') {
        await api.post('/admin/staff', form);
      } else {
        const payload = { name: form.name, role: form.role };
        if (form.password) payload.password = form.password;
        await api.patch(`/admin/staff/${modal.member._id}`, payload);
      }
      setModal(null);
      load();
    } catch (err) {
      setModalError(errorMessage(err, 'Could not save staff account'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (member) => {
    const verb = member.isActive ? 'Deactivate' : 'Reactivate';
    if (!window.confirm(`${verb} ${member.name}? ${member.isActive ? 'They will be signed out immediately.' : ''}`)) return;
    setError('');
    try {
      await api.patch(`/admin/staff/${member._id}`, { isActive: !member.isActive });
      load();
    } catch (err) {
      setError(errorMessage(err, 'Could not update account'));
    }
  };

  const isSelf = (m) => String(m._id) === String(admin?.id);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Staff &amp; Roles</h1>
          <p>Give your team their own sign-in with the access their role needs.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> Add Staff
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Role permissions</h3>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.88rem' }}>
          {ROLES.map((r) => (
            <li key={r.value}><strong>{r.label}:</strong> {r.help}</li>
          ))}
        </ul>
      </div>

      <div className="card">
        {loading ? (
          <p>Loading staff...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Sign-in</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((m) => (
                  <tr key={m._id}>
                    <td><strong>{m.name}</strong>{isSelf(m) && <small style={{ color: 'var(--muted)' }}> (you)</small>}</td>
                    <td>{m.email}</td>
                    <td>{roleLabel(m.role)}</td>
                    <td>
                      <span className={`badge ${m.isActive ? 'badge-green' : 'badge-gray'}`}>
                        {m.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td>{m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleString() : 'Never'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-outline btn-sm" onClick={() => openEdit(m)}>Edit</button>
                        {!isSelf(m) && (
                          <button className={`btn btn-sm ${m.isActive ? 'btn-danger' : 'btn-outline'}`} onClick={() => toggleActive(m)}>
                            {m.isActive ? 'Deactivate' : 'Reactivate'}
                          </button>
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

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-panel" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{modal.mode === 'create' ? 'Add Staff Account' : `Edit ${modal.member.name}`}</h2>
              <button className="btn btn-outline btn-sm" onClick={() => setModal(null)}>Close</button>
            </div>
            <form onSubmit={handleSubmit}>
              {modalError && <div className="alert-error">{modalError}</div>}
              <div className="form-group">
                <label>Full name</label>
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Email (used to sign in)</label>
                <input type="email" className="input" required disabled={modal.mode === 'edit'} value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="form-group">
                <label>{modal.mode === 'create' ? 'Temporary password (min. 8 characters)' : 'Reset password (leave blank to keep current)'}</label>
                <input type="password" className="input" minLength={8} required={modal.mode === 'create'} value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Role</label>
                <select className="select" value={form.role} disabled={modal.mode === 'edit' && isSelf(modal.member)}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
                <small style={{ color: 'var(--muted)' }}>{ROLES.find((r) => r.value === form.role)?.help}</small>
              </div>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
