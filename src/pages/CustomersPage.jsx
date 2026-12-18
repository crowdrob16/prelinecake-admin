import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage, money } from '../api/client';
import useDebounced from '../hooks/useDebounced';
import Pagination from '../components/Pagination';

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .get('/admin/customers', { params: { search: debouncedSearch, page, limit: 20 } })
      .then((res) => {
        setCustomers(res.data.data);
        setPagination(res.data.pagination || { total: 0, pages: 1 });
      })
      .catch((err) => setError(errorMessage(err, 'Failed to load customers')))
      .finally(() => setLoading(false));
  }, [debouncedSearch, page]);

  const viewCustomer = async (id) => {
    setError('');
    try {
      const res = await api.get(`/admin/customers/${id}`);
      setSelected(res.data.data);
    } catch (err) {
      setError(errorMessage(err, 'Failed to load customer history'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Customers</h1>
          <p>Every buyer, guest or registered, linked to their orders and custom cake requests.</p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search name, email, or mobile..."
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
      </div>

      <div className="card">
        {loading ? (
          <p>Loading customers...</p>
        ) : customers.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No customers found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Mobile</th>
                  <th>Account</th>
                  <th>Total Orders</th>
                  <th>Total Spent</th>
                  <th>Last Order</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c._id}>
                    <td><strong>{c.fullName}</strong></td>
                    <td>{c.email}</td>
                    <td>{c.mobile}</td>
                    <td>
                      <span className={`badge ${c.hasAccount ? 'badge-green' : 'badge-gray'}`}>
                        {c.hasAccount ? 'Registered' : 'Guest'}
                      </span>
                    </td>
                    <td>{c.totalOrders}</td>
                    <td>{money(c.totalSpent)}</td>
                    <td>{c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString() : '—'}</td>
                    <td>
                      <button className="btn btn-outline btn-sm" onClick={() => viewCustomer(c._id)}>
                        History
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
              <h2>{selected.customer.fullName}</h2>
              <button className="btn btn-outline btn-sm" onClick={() => setSelected(null)}>Close</button>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>
              {selected.customer.email} · {selected.customer.mobile}
              {selected.customer.addresses?.[0] && (
                <>
                  <br />
                  {selected.customer.addresses[0].address}, {selected.customer.addresses[0].city} {selected.customer.addresses[0].pincode}
                </>
              )}
            </p>

            <h3>Orders ({selected.orders.length})</h3>
            {selected.orders.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>No shop orders.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Date</th>
                      <th>Total</th>
                      <th>Payment</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.orders.map((o) => (
                      <tr key={o._id}>
                        <td>
                          <Link to={`/orders?search=${encodeURIComponent(o.orderNumber)}`}><strong>{o.orderNumber}</strong></Link>
                        </td>
                        <td>{new Date(o.createdAt).toLocaleDateString()}</td>
                        <td>{money(o.pricing?.grandTotal)}</td>
                        <td>{o.paymentStatus}</td>
                        <td><span className="badge badge-amber">{o.orderStatus}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h3 style={{ marginTop: 18 }}>Custom Cake Requests ({selected.customOrders?.length || 0})</h3>
            {!selected.customOrders?.length ? (
              <p style={{ color: 'var(--muted)' }}>No custom cake requests.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Request #</th>
                      <th>Occasion</th>
                      <th>Delivery Date</th>
                      <th>Quote</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.customOrders.map((o) => (
                      <tr key={o._id}>
                        <td>
                          <Link to={`/custom-orders?search=${encodeURIComponent(o.requestNumber)}`}><strong>{o.requestNumber}</strong></Link>
                        </td>
                        <td>{o.specifications?.occasion} · {o.specifications?.flavour}</td>
                        <td>{new Date(o.specifications?.requiredDeliveryDate).toLocaleDateString()}</td>
                        <td>{o.quotation?.quotedPrice != null ? money(o.quotation.quotedPrice) : '—'}</td>
                        <td><span className="badge badge-amber">{o.status}</span></td>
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
