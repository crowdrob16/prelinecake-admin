import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Download, Eye } from 'lucide-react';
import api, { downloadFile, errorMessage, money } from '../api/client';
import useDebounced from '../hooks/useDebounced';
import { useLiveEvent } from '../context/LiveOrdersContext';
import Pagination from '../components/Pagination';

const statusBadge = (s) =>
  s === 'Delivered' ? 'badge-green' : ['Cancelled', 'Failed', 'Refunded'].includes(s) ? 'badge-red' : 'badge-amber';
const paymentBadge = (s) => (s === 'paid' ? 'badge-green' : ['refunded', 'failed'].includes(s) ? 'badge-red' : 'badge-amber');

const STEPS = ['Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'];

// Older orders use these names for the same steps.
const LEGACY_STATUS = { New: 'Pending', Preparing: 'Processing', Ready: 'Packed' };

// The one usual next step for each status, and the words on its button.
const NEXT_STEP = {
  Pending: { status: 'Confirmed', label: 'Confirm order' },
  Confirmed: { status: 'Processing', label: 'Start preparing' },
  Processing: { status: 'Packed', label: 'Mark as packed' },
  Packed: { status: 'Shipped', label: 'Mark as shipped' },
  Shipped: { status: 'Out for Delivery', label: 'Send out for delivery' },
  'Out for Delivery': { status: 'Delivered', label: 'Mark as delivered' },
  Failed: { status: 'Pending', label: 'Reopen order' },
};

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [transitions, setTransitions] = useState({});
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const debouncedSearch = useDebounced(search);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [modalError, setModalError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [orderStatus, setOrderStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [nextPayStatus, setNextPayStatus] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [note, setNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');

  const filters = { search: debouncedSearch, orderStatus, paymentStatus, from, to };

  const latestLoad = useRef(0);

  // quiet: refresh in the background without the loading text.
  const load = ({ quiet = false } = {}) => {
    const request = ++latestLoad.current;
    if (!quiet) setLoading(true);
    setError('');
    api
      .get('/admin/orders', { params: { ...filters, page, limit: 20 } })
      .then((res) => {
        if (request !== latestLoad.current) return;
        setOrders(res.data.data);
        setTransitions(res.data.transitions || {});
        setPagination(res.data.pagination || { total: 0, pages: 1 });
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load orders'))
      .finally(() => request === latestLoad.current && setLoading(false));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => load(), [debouncedSearch, orderStatus, paymentStatus, from, to, page]);

  const resetPage = (setter) => (e) => {
    setPage(1);
    setter(e.target.value);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadFile('/admin/orders/export', filters, `orders-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      setError(errorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const openOrder = async (orderId) => {
    try {
      const res = await api.get(`/admin/orders/${orderId}`);
      setSelected(res.data.data);
      setNextStatus(res.data.data.orderStatus);
      setNextPayStatus(res.data.data.paymentStatus);
      setExpectedDeliveryDate(
        res.data.data.expectedDeliveryDate ? res.data.data.expectedDeliveryDate.slice(0, 10) : ''
      );
      setNote('');
      setModalError('');
      setSavedMessage('');
    } catch (err) {
      setError(errorMessage(err, 'Failed to load order details'));
    }
  };

  // "View" on an alert links here with ?open=<order id>.
  const openId = searchParams.get('open');
  useEffect(() => {
    if (!openId) return;
    openOrder(openId);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  // Keeps an open order current without wiping what the admin is typing.
  const refreshSelected = async () => {
    const before = selected;
    const { data } = await api.get(`/admin/orders/${before._id}`);
    const fresh = data.data;
    const day = (o) => (o.expectedDeliveryDate ? o.expectedDeliveryDate.slice(0, 10) : '');
    setSelected((current) => (current?._id === fresh._id ? fresh : current));
    if (fresh.orderStatus !== before.orderStatus) setNextStatus(fresh.orderStatus);
    if (fresh.paymentStatus !== before.paymentStatus) setNextPayStatus(fresh.paymentStatus);
    setExpectedDeliveryDate((typed) => (typed === day(before) ? day(fresh) : typed));
  };

  useLiveEvent((update) => {
    if (update.type === 'custom') return;
    load({ quiet: true });
    if (selected && !updating && (update.type === 'sync' || update.id === selected._id)) {
      refreshSelected().catch(() => {});
    }
  });

  const saveOrder = async (targetStatus) => {
    if (!selected || updating) return;
    const codDue = selected.paymentMethod === 'COD' && selected.paymentStatus === 'pending';
    if (targetStatus !== selected.orderStatus) {
      if (targetStatus === 'Delivered' && !window.confirm(
        `Mark order ${selected.orderNumber} as delivered?${codDue ? ` ${money(selected.pricing?.grandTotal)} cash will be recorded as received.` : ''}`
      )) return;
      if (targetStatus === 'Cancelled' && !window.confirm(
        `Cancel order ${selected.orderNumber}? The items go back into stock. A cancelled order cannot be restarted.`
      )) return;
    }
    setUpdating(true);
    setModalError('');
    setSavedMessage('');
    try {
      const res = await api.patch(`/admin/orders/${selected._id}/status`, {
        orderStatus: targetStatus,
        // Only send a payment status the admin changed: the server sets it itself on
        // delivery (COD paid) and cancellation (refunded), and an old value would undo that.
        ...(nextPayStatus !== selected.paymentStatus ? { paymentStatus: nextPayStatus } : {}),
        expectedDeliveryDate: expectedDeliveryDate || null,
        note,
      });
      setSelected(res.data.data);
      setNextStatus(res.data.data.orderStatus);
      setNextPayStatus(res.data.data.paymentStatus);
      setNote('');
      setSavedMessage(
        targetStatus !== selected.orderStatus ? `Order is now: ${res.data.data.orderStatus}` : 'Changes saved'
      );
      load({ quiet: true });
    } catch (err) {
      setModalError(errorMessage(err, 'Status update failed'));
    } finally {
      setUpdating(false);
    }
  };

  const currentStatus = selected ? LEGACY_STATUS[selected.orderStatus] || selected.orderStatus : '';
  const allowedNext = selected ? transitions[selected.orderStatus] || [] : [];
  const nextStep = allowedNext.includes(NEXT_STEP[currentStatus]?.status) ? NEXT_STEP[currentStatus] : null;
  const currentStepIdx = STEPS.indexOf(currentStatus);
  const savedDate = selected?.expectedDeliveryDate ? selected.expectedDeliveryDate.slice(0, 10) : '';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Orders</h1>
          <p>Track orders, update status and delivery dates, and export order data.</p>
        </div>
        <button className="btn btn-outline" onClick={handleExport} disabled={exporting}>
          <Download size={16} /> {exporting ? 'Exporting...' : 'Export CSV'}
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search order #, name, phone..."
          value={search}
          onChange={resetPage(setSearch)}
        />
        <select className="select" value={orderStatus} onChange={resetPage(setOrderStatus)}>
          <option value="">All Order Statuses</option>
          {['Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Failed', 'Refunded'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select className="select" value={paymentStatus} onChange={resetPage(setPaymentStatus)}>
          <option value="">All Payment Statuses</option>
          {['pending', 'paid', 'failed', 'refund_initiated', 'refunded'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
          From <input type="date" className="input" value={from} onChange={resetPage(setFrom)} />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
          To <input type="date" className="input" value={to} onChange={resetPage(setTo)} />
        </label>
      </div>

      <div className="card">
        {loading ? (
          <p>Loading orders...</p>
        ) : orders.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No orders found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Expected Delivery</th>
                  <th>Placed</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td><strong>{o.orderNumber}</strong></td>
                    <td>
                      <div>{o.customerSnapshot?.fullName}</div>
                      <small style={{ color: 'var(--muted)' }}>{o.customerSnapshot?.mobile}</small>
                    </td>
                    <td>{o.items?.length} item(s)</td>
                    <td>{money(o.pricing?.grandTotal)}</td>
                    <td>
                      <span className={`badge ${paymentBadge(o.paymentStatus)}`}>
                        {o.paymentMethod} · {o.paymentStatus}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${statusBadge(o.orderStatus)}`}>
                        {o.orderStatus}
                      </span>
                    </td>
                    <td>{o.expectedDeliveryDate ? new Date(o.expectedDeliveryDate).toLocaleDateString() : 'Not set'}</td>
                    <td>{new Date(o.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button className="btn btn-outline btn-sm" onClick={() => openOrder(o._id)}>
                        <Eye size={14} /> View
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
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Order {selected.orderNumber}</h2>
              <button className="btn btn-outline btn-sm" onClick={() => setSelected(null)}>Close</button>
            </div>

            <section className="order-progress" aria-label="Order progress">
              {currentStepIdx >= 0 ? (
                <ol className="order-steps">
                  {STEPS.map((step, idx) => {
                    const done = idx < currentStepIdx || currentStatus === 'Delivered';
                    const current = idx === currentStepIdx;
                    return (
                      <li
                        key={step}
                        className={done ? 'is-done' : current ? 'is-current' : ''}
                        aria-current={current ? 'step' : undefined}
                      >
                        <span aria-hidden="true">{done ? <Check size={14} /> : idx + 1}</span>
                        {step}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="order-stopped">
                  Order status: <span className={`badge ${statusBadge(selected.orderStatus)}`}>{selected.orderStatus}</span>
                </p>
              )}

              {modalError && <div className="alert-error" role="alert">{modalError}</div>}
              <p className="order-saved" role="status">{savedMessage}</p>

              {allowedNext.length > 0 && (
                <div className="order-date">
                  <label htmlFor="order-delivery-date">Expected delivery date <small>(customer sees this)</small></label>
                  <div>
                    <input
                      id="order-delivery-date"
                      type="date"
                      className="input"
                      value={expectedDeliveryDate}
                      onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    />
                    {expectedDeliveryDate !== savedDate && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={updating}
                        onClick={() => saveOrder(selected.orderStatus)}
                      >
                        Save date
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="order-actions">
                {nextStep && (
                  <button
                    type="button"
                    className="btn btn-primary order-next"
                    disabled={updating}
                    // detail > 1 is the second half of a double-click, which would skip a step.
                    onClick={(e) => e.detail <= 1 && saveOrder(nextStep.status)}
                  >
                    {updating ? 'Updating...' : <>{nextStep.label} <ArrowRight size={18} aria-hidden="true" /></>}
                  </button>
                )}
                {allowedNext.includes('Cancelled') && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={updating}
                    onClick={() => saveOrder('Cancelled')}
                  >
                    Cancel order
                  </button>
                )}
              </div>
            </section>

            <div className="grid-2" style={{ marginBottom: 16 }}>
              <div>
                <strong>Customer</strong>
                <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                  {selected.customerSnapshot?.fullName}<br />
                  {selected.customerSnapshot?.mobile}<br />
                  {selected.customerSnapshot?.email}
                </p>
              </div>
              <div>
                <strong>Delivery Address</strong>
                <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>
                  {selected.deliveryAddress?.address}<br />
                  {selected.deliveryAddress?.city}, {selected.deliveryAddress?.state} {selected.deliveryAddress?.pincode}
                </p>
              </div>
            </div>

            <div className="table-wrap" style={{ marginBottom: 16 }}>
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Unit</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.items.map((it, idx) => (
                    <tr key={idx}>
                      <td>
                        {it.name} {it.variantLabel ? <small>({it.variantLabel})</small> : null}
                      </td>
                      <td>{it.quantity}</td>
                      <td>{money(it.unitPrice)}</td>
                      <td>{money(it.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ fontSize: '0.9rem', marginBottom: 16 }}>
              <div>Subtotal: {money(selected.pricing?.subtotal)}</div>
              {selected.pricing?.discountAmount > 0 && (
                <div>Discount ({selected.pricing?.couponCode}): -{money(selected.pricing?.discountAmount)}</div>
              )}
              <div>Delivery: {money(selected.pricing?.deliveryCharge)}</div>
              <div>Tax: {money(selected.pricing?.taxAmount)}</div>
              <strong>Grand Total: {money(selected.pricing?.grandTotal)}</strong>
              {selected.pricing?.refundAmount > 0 && <div>Refunded: -{money(selected.pricing.refundAmount)}</div>}
              <div style={{ marginTop: 6 }}>
                Payment: {selected.paymentMethod} · <span className={`badge ${paymentBadge(selected.paymentStatus)}`}>{selected.paymentStatus}</span>
              </div>
            </div>

            {selected.notes && (
              <div style={{ marginBottom: 16, fontSize: '0.9rem', background: 'var(--surface-alt)', padding: 12, borderRadius: 8 }}>
                <strong>Customer instructions:</strong> {selected.notes}
              </div>
            )}

            <details className="order-more">
              <summary>More options: payment, note or a different status</summary>
              <form onSubmit={(e) => { e.preventDefault(); saveOrder(nextStatus); }}>
                {(transitions[selected.orderStatus] || []).length === 0 && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>This order is in a final state ({selected.orderStatus}); its status can no longer change.</p>
                )}
                <div className="grid-2">
                  <div className="form-group">
                    <label htmlFor="order-status">Order Status</label>
                    <select id="order-status" className="select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                      {[...new Set([selected.orderStatus, ...(transitions[selected.orderStatus] || [])])].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="order-payment">Payment Status</label>
                    <select id="order-payment" className="select" value={nextPayStatus} onChange={(e) => setNextPayStatus(e.target.value)}>
                      {['pending', 'paid', 'failed', 'refund_initiated', 'refunded'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="order-note">Note with status change (customer sees this)</label>
                    <input
                      id="order-note"
                      className="input"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Optional status note..."
                    />
                  </div>
                </div>
                <button className="btn btn-primary" disabled={updating}>
                  {updating ? 'Updating...' : 'Save changes'}
                </button>
              </form>
            </details>

            <div>
              <strong>Status History</strong>
              <ul style={{ paddingLeft: 18, fontSize: '0.85rem', color: 'var(--muted)' }}>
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
