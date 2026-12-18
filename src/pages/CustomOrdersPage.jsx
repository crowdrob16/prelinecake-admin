import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import api, { errorMessage, handleImageError, money, resolveImageUrl } from '../api/client';
import useDebounced from '../hooks/useDebounced';
import { useLiveEvent } from '../context/LiveOrdersContext';
import Pagination from '../components/Pagination';

const QUOTABLE = ['New Request', 'Under Review', 'Quotation Sent', 'Quotation Expired'];

const STATUSES = [
  'New Request',
  'Under Review',
  'Quotation Sent',
  'Customer Approved',
  'Confirmed',
  'Preparing',
  'Ready',
  'Delivered',
  'Rejected',
  'Cancelled',
  'Quotation Expired',
];

export default function CustomOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const debouncedSearch = useDebounced(search);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [modalError, setModalError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [allowedTransitions, setAllowedTransitions] = useState([]);

  const [quoteForm, setQuoteForm] = useState({
    quotedPrice: '',
    preparationTime: '2-3 days',
    validHours: 48,
    adminNotes: '',
  });
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const latestLoad = useRef(0);

  // quiet: refresh in the background without the loading text.
  const load = ({ quiet = false } = {}) => {
    const request = ++latestLoad.current;
    if (!quiet) setLoading(true);
    api
      .get('/admin/custom-orders', { params: { search: debouncedSearch, status: statusFilter, page, limit: 20 } })
      .then((res) => {
        if (request !== latestLoad.current) return;
        setOrders(res.data.data);
        setPagination(res.data.pagination || { total: 0, pages: 1 });
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load custom orders'))
      .finally(() => request === latestLoad.current && setLoading(false));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => load(), [debouncedSearch, statusFilter, page]);

  const openOrder = async (id) => {
    setError('');
    try {
      const res = await api.get(`/admin/custom-orders/${id}`);
      const o = res.data.data;
      setSelected(o);
      setAllowedTransitions(res.data.allowedTransitions || []);
      setQuoteForm({
        quotedPrice: o.quotation?.quotedPrice ?? '',
        preparationTime: o.quotation?.preparationTime || '2-3 days',
        validHours: 48,
        adminNotes: o.quotation?.adminNotes || '',
      });
      setNextStatus(res.data.allowedTransitions?.[0] || '');
      setStatusNote('');
      setModalError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load custom order details'));
    }
  };

  // "View" on an alert links here with ?open=<request id>.
  const openId = searchParams.get('open');
  useEffect(() => {
    if (!openId) return;
    openOrder(openId);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  // Keeps an open request current without wiping what the admin is typing.
  const refreshSelected = async () => {
    const before = selected;
    const { data } = await api.get(`/admin/custom-orders/${before._id}`);
    setSelected((current) => (current?._id === data.data._id ? data.data : current));
    if (data.data.status !== before.status) {
      setAllowedTransitions(data.allowedTransitions || []);
      setNextStatus(data.allowedTransitions?.[0] || '');
    }
  };

  useLiveEvent((update) => {
    if (update.type === 'order') return;
    load({ quiet: true });
    if (selected && !submitting && (update.type === 'sync' || update.id === selected._id)) {
      refreshSelected().catch(() => {});
    }
  });

  const handleSendQuote = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setModalError('');
    try {
      const res = await api.post(`/admin/custom-orders/${selected._id}/quote`, {
        quotedPrice: Number(quoteForm.quotedPrice),
        preparationTime: quoteForm.preparationTime,
        validHours: Number(quoteForm.validHours),
        adminNotes: quoteForm.adminNotes,
      });
      setSelected(res.data.data);
      setAllowedTransitions(res.data.allowedTransitions || []);
      load();
    } catch (err) {
      setModalError(errorMessage(err, 'Failed to send quotation'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!selected || !nextStatus) return;
    setSubmitting(true);
    setModalError('');
    try {
      const res = await api.patch(`/admin/custom-orders/${selected._id}/status`, {
        status: nextStatus,
        note: statusNote,
      });
      setSelected(res.data.data);
      setAllowedTransitions(res.data.allowedTransitions || []);
      setNextStatus(res.data.allowedTransitions?.[0] || '');
      setStatusNote('');
      load();
    } catch (err) {
      setModalError(errorMessage(err, 'Status update failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Custom Cake Orders</h1>
          <p>Review bespoke cake requests, send quotations, and track preparation &amp; delivery.</p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search request #, customer, flavour..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
        <select className="select" value={statusFilter} onChange={(e) => {
          setPage(1);
          setStatusFilter(e.target.value);
        }}>
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="card">
        {loading ? (
          <p>Loading custom orders...</p>
        ) : orders.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No custom cake requests found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Request #</th>
                  <th>Customer</th>
                  <th>Occasion &amp; Cake</th>
                  <th>Delivery Date</th>
                  <th>Quote</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td><strong>{o.requestNumber}</strong></td>
                    <td>
                      <div>{o.customer?.fullName}</div>
                      <small style={{ color: 'var(--muted)' }}>{o.customer?.phone}</small>
                    </td>
                    <td>
                      <div>{o.specifications?.occasion === 'Other' ? o.specifications?.customOccasion || 'Other' : o.specifications?.occasion}</div>
                      <small style={{ color: 'var(--muted)' }}>
                        {o.specifications?.flavour} · {o.specifications?.weight}
                      </small>
                    </td>
                    <td>{new Date(o.specifications?.requiredDeliveryDate).toLocaleDateString()}</td>
                    <td>{o.quotation?.quotedPrice != null ? money(o.quotation.quotedPrice) : 'Pending'}</td>
                    <td>
                      <span
                        className={`badge ${
                          o.status === 'Delivered' || o.status === 'Confirmed'
                            ? 'badge-green'
                            : o.status === 'Cancelled' || o.status === 'Rejected' || o.status === 'Quotation Expired'
                              ? 'badge-red'
                              : 'badge-amber'
                        }`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td>
                      <button className="btn btn-outline btn-sm" onClick={() => openOrder(o._id)}>
                        <Eye size={14} /> Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pages={pagination.pages} total={pagination.total} onChange={setPage} />
      </div>

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-panel" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 style={{ margin: 0 }}>{selected.requestNumber}</h2>
                <span className="badge badge-amber" style={{ marginTop: 4 }}>{selected.status}</span>{' '}
                <span className={`badge ${selected.payment?.status === 'paid' ? 'badge-green' : 'badge-gray'}`} style={{ marginTop: 4 }}>
                  {selected.payment?.method || 'COD'} · {selected.payment?.status || 'unpaid'}
                </span>
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => setSelected(null)}>Close</button>
            </div>

            <div className="grid-2" style={{ marginBottom: 16 }}>
              <div>
                <strong>Customer Details</strong>
                <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                  {selected.customer?.fullName}<br />
                  {selected.customer?.phone}<br />
                  {selected.customer?.email}<br />
                  {selected.customer?.address}, {selected.customer?.city}, {selected.customer?.state} {selected.customer?.pincode}
                </p>
              </div>
              <div>
                <strong>Cake Specifications</strong>
                <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                  <b>Occasion:</b> {selected.specifications?.occasion} {selected.specifications?.customOccasion ? `(${selected.specifications.customOccasion})` : ''}<br />
                  <b>Flavour:</b> {selected.specifications?.flavour}<br />
                  <b>Weight/Size:</b> {selected.specifications?.weight} · <b>Shape:</b> {selected.specifications?.shape}<br />
                  <b>Colours:</b> {selected.specifications?.colourPreferences || '—'}<br />
                  <b>Message:</b> {selected.specifications?.cakeMessage || '—'}<br />
                  <b>Delivery Date:</b> {new Date(selected.specifications?.requiredDeliveryDate).toLocaleDateString()}
                </p>
              </div>
            </div>

            {(selected.specifications?.designPreferences || selected.specifications?.additionalInstructions) && (
              <div style={{ marginBottom: 14, fontSize: '0.9rem', background: 'var(--surface-alt)', padding: 12, borderRadius: 8 }}>
                {selected.specifications?.designPreferences && (
                  <div><strong>Design Preferences:</strong> {selected.specifications.designPreferences}</div>
                )}
                {selected.specifications?.additionalInstructions && (
                  <div style={{ marginTop: 4 }}><strong>Additional Instructions:</strong> {selected.specifications.additionalInstructions}</div>
                )}
              </div>
            )}

            {selected.specifications?.referenceImages?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <strong>Reference Images</strong>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
                  {selected.specifications.referenceImages.map((img, i) => (
                    <a key={i} href={resolveImageUrl(img)} target="_blank" rel="noreferrer">
                      <img
                        src={resolveImageUrl(img)}
                        alt={`Reference ${i + 1}`}
                        onError={handleImageError}
                        style={{ width: 92, height: 92, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }}
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {modalError && <div className="alert-error">{modalError}</div>}

            {QUOTABLE.includes(selected.status) && (
              <form onSubmit={handleSendQuote} className="card" style={{ background: 'var(--surface-alt)', marginBottom: 16 }}>
                <h3>
                  {selected.status === 'Quotation Sent'
                    ? 'Update Quotation'
                    : selected.status === 'Quotation Expired'
                      ? 'Quotation expired: send a fresh quotation'
                      : 'Send Quotation to Customer'}
                </h3>
                <div className="grid-2">
                  <div className="form-group">
                    <label>Final Quoted Price (₹)</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className="input"
                      required
                      value={quoteForm.quotedPrice}
                      onChange={(e) => setQuoteForm({ ...quoteForm, quotedPrice: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Estimated Preparation Time</label>
                    <input
                      className="input"
                      required
                      value={quoteForm.preparationTime}
                      onChange={(e) => setQuoteForm({ ...quoteForm, preparationTime: e.target.value })}
                      placeholder="e.g. 2-3 days"
                    />
                  </div>
                  <div className="form-group">
                    <label>Quote Validity (Hours)</label>
                    <input
                      type="number"
                      min="1"
                      max="720"
                      className="input"
                      value={quoteForm.validHours}
                      onChange={(e) => setQuoteForm({ ...quoteForm, validHours: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Notes for Customer</label>
                    <input
                      className="input"
                      value={quoteForm.adminNotes}
                      onChange={(e) => setQuoteForm({ ...quoteForm, adminNotes: e.target.value })}
                      placeholder="Design/delivery notes..."
                    />
                  </div>
                </div>
                <button className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Sending...' : 'Send Quotation'}
                </button>
              </form>
            )}

            {allowedTransitions.length > 0 && (
              <form onSubmit={handleStatusUpdate} className="card" style={{ marginBottom: 16 }}>
                <h3>Update Order Status</h3>
                <div className="grid-2">
                  <div className="form-group">
                    <label>Next Status</label>
                    <select className="select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                      {allowedTransitions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Note</label>
                    <input
                      className="input"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Optional note..."
                    />
                  </div>
                </div>
                <button className="btn btn-outline" disabled={submitting}>
                  Update Status
                </button>
              </form>
            )}

            <div>
              <strong>Request &amp; Quotation History</strong>
              <ul style={{ paddingLeft: 18, fontSize: '0.84rem', color: 'var(--muted)' }}>
                {selected.statusHistory?.map((h, i) => (
                  <li key={i}>
                    <strong>{h.status}</strong> — {h.note} ({new Date(h.changedAt).toLocaleString()} by {h.changedBy})
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
