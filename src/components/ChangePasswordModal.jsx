import { useState } from 'react';
import api, { errorMessage } from '../api/client';

export default function ChangePasswordModal({ onClose }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.newPassword !== form.confirm) {
      setError('New passwords do not match');
      return;
    }
    setSaving(true);
    try {
      await api.post('/admin/auth/change-password', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, 'Could not update password'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Change Password</h2>
          <button className="btn btn-outline btn-sm" onClick={onClose}>Close</button>
        </div>
        {done ? (
          <div className="alert-success">Your password has been updated.</div>
        ) : (
          <form onSubmit={handleSubmit}>
            {error && <div className="alert-error">{error}</div>}
            <div className="form-group">
              <label>Current password</label>
              <input type="password" className="input" required value={form.currentPassword}
                onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
            </div>
            <div className="form-group">
              <label>New password (min. 8 characters)</label>
              <input type="password" className="input" required minLength={8} value={form.newPassword}
                onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Confirm new password</label>
              <input type="password" className="input" required minLength={8} value={form.confirm}
                onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
            </div>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Update Password'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
