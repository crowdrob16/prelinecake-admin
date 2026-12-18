import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, Volume2, VolumeX, X } from 'lucide-react';
import { useLiveOrders } from '../context/LiveOrdersContext';

const timeOf = (value) =>
  new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Topbar bell with the list of new orders, plus the pop-ups shown when one arrives.
export default function LiveAlerts() {
  const { connected, alerts, toasts, muted, dismissToast, markRead, toggleMuted } = useLiveOrders();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const navigate = useNavigate();
  const unread = alerts.filter((a) => a.unread).length;

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const view = (alert) => {
    markRead(alert.key);
    dismissToast(alert.key);
    setOpen(false);
    navigate(alert.to);
  };

  return (
    <>
      <div className="live-bar" ref={wrap}>
        <span
          className={`live-state ${connected ? 'is-on' : ''}`}
          title={connected ? 'New orders appear by themselves' : 'Trying to reconnect'}
        >
          {connected ? 'Live' : 'Connecting...'}
        </span>
        <button
          type="button"
          className="live-icon-btn"
          onClick={toggleMuted}
          aria-pressed={muted}
          aria-label="Mute new order sound"
          title={muted ? 'Sound is off' : 'Sound is on'}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button
          type="button"
          className="live-icon-btn"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        >
          {unread ? <BellRing size={18} /> : <Bell size={18} />}
          {unread > 0 && <span className="live-count">{unread}</span>}
        </button>

        {open && (
          <div className="live-panel">
            <div className="live-panel-head">
              <strong>New orders</strong>
              {unread > 0 && (
                <button type="button" onClick={() => markRead()}>
                  Mark all as read
                </button>
              )}
            </div>
            {alerts.length === 0 ? (
              <p>No new orders yet. They will appear here by themselves.</p>
            ) : (
              <ul>
                {alerts.map((a) => (
                  <li key={a.key}>
                    <button type="button" className={a.unread ? 'is-unread' : ''} onClick={() => view(a)}>
                      <strong>{a.title}</strong>
                      <span>{a.text}</span>
                      <small>{timeOf(a.at)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="live-toasts" role="status">
        {toasts.map((t) => (
          <div key={t.key} className="live-toast">
            <BellRing size={20} aria-hidden="true" />
            <div>
              <strong>{t.title}</strong>
              <span>{t.text}</span>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => view(t)}>
              View
            </button>
            <button type="button" className="live-icon-btn" onClick={() => dismissToast(t.key)} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
