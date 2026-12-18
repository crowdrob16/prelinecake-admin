export default function Pagination({ page, pages, total, onChange }) {
  if (!pages || pages <= 1) {
    return total ? <p style={{ fontSize: '0.82rem', color: 'var(--muted)', marginTop: 12 }}>{total} record(s)</p> : null;
  }
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end', alignItems: 'center' }}>
      <span style={{ fontSize: '0.82rem', color: 'var(--muted)', marginRight: 'auto' }}>{total} record(s)</span>
      <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Prev
      </button>
      <span style={{ fontSize: '0.85rem' }}>
        Page {page} of {pages}
      </span>
      <button className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </div>
  );
}
