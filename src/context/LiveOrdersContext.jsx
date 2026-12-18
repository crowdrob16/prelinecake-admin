import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import api, { SOCKET_URL, money } from '../api/client';

const LiveOrdersContext = createContext(null);

const SEEN_KEY = 'sb_admin_seen_orders';
const MUTE_KEY = 'sb_admin_alerts_muted';
const PAGE_TITLE = document.title;

const readSeen = () => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY)) || {};
  } catch {
    return {};
  }
};

// Remembers the newest order this browser knows about, to find the ones placed while it was closed.
const markSeen = (type, createdAt) => {
  const seen = readSeen();
  if (!seen[type] || createdAt > seen[type]) {
    localStorage.setItem(SEEN_KEY, JSON.stringify({ ...seen, [type]: createdAt }));
  }
};

const CUSTOMER_ANSWERS = {
  'Customer Approved': 'Customer accepted the quote',
  Confirmed: 'Customer confirmed the custom cake',
  Rejected: 'Customer declined the quote',
};

function toAlert(update) {
  const isCustom = update.type === 'custom';
  const isAnswer = update.change === 'customer';
  return {
    key: `${update.id}:${isAnswer ? update.status : 'new'}`,
    title: isAnswer ? CUSTOMER_ANSWERS[update.status] : isCustom ? 'New custom cake request' : 'New order',
    text: [update.customerName, isCustom ? null : money(update.total), update.number].filter(Boolean).join(' · '),
    type: update.type,
    to: `${isCustom ? '/custom-orders' : '/orders'}?open=${update.id}`,
    at: isAnswer ? new Date().toISOString() : update.createdAt,
    unread: true,
  };
}

let audio = null;
function playChime() {
  try {
    audio ||= new AudioContext();
    audio.resume();
    [880, 1175].forEach((frequency, i) => {
      const at = audio.currentTime + i * 0.18;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.2, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.35);
    });
  } catch {
    // Sound is optional; the pop-up and bell still show the order.
  }
}

export function LiveOrdersProvider({ children }) {
  const [connected, setConnected] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1');
  const known = useRef(new Set());
  const listeners = useRef(new Set());

  const dismissToast = useCallback((key) => setToasts((prev) => prev.filter((t) => t.key !== key)), []);

  const announce = useCallback((updates) => {
    const fresh = updates.map(toAlert).filter((a) => !known.current.has(a.key));
    if (!fresh.length) return;
    fresh.forEach((a) => known.current.add(a.key));
    setAlerts((prev) => [...fresh, ...prev].slice(0, 30));
    setToasts((prev) => [...fresh, ...prev].slice(0, 3));
    if (localStorage.getItem(MUTE_KEY) !== '1') playChime();
    fresh.forEach((a) => window.setTimeout(() => dismissToast(a.key), 12000));
  }, [dismissToast]);

  useEffect(() => {
    let closed = false;
    let retry;
    const tell = (update) => listeners.current.forEach((listener) => listener(update));

    // Orders that arrived while this browser was closed or offline.
    const catchUp = async (type, url, numberOf, nameOf) => {
      const { data } = await api.get(url, { params: { limit: 20 } });
      if (closed) return;
      const lastSeen = readSeen()[type];
      // With no orders yet, everything from now on is new.
      markSeen(type, data.data[0]?.createdAt || new Date(0).toISOString());
      if (!lastSeen) return;
      announce(
        data.data
          .filter((o) => o.createdAt > lastSeen)
          .map((o) => ({
            type,
            change: 'new',
            id: o._id,
            number: numberOf(o),
            customerName: nameOf(o),
            total: o.pricing?.grandTotal,
            createdAt: o.createdAt,
          }))
      );
    };

    const socket = io(SOCKET_URL, {
      forceNew: true,
      auth: (send) => send({ adminToken: localStorage.getItem('sb_admin_token') }),
    });
    socket.on('ready', () => {
      setConnected(true);
      tell({ type: 'sync' });
      catchUp('order', '/admin/orders', (o) => o.orderNumber, (o) => o.customerSnapshot?.fullName).catch(() => {});
      catchUp('custom', '/admin/custom-orders', (o) => o.requestNumber, (o) => o.customer?.fullName).catch(() => {});
    });
    socket.on('order', (update) => {
      if (update.change === 'new') markSeen(update.type, update.createdAt);
      if (['new', 'customer'].includes(update.change)) announce([update]);
      tell(update);
    });
    socket.on('disconnect', (reason) => {
      setConnected(false);
      // The library reconnects by itself, except when the server closed the connection.
      if (reason === 'io server disconnect') socket.connect();
    });
    socket.on('connect_error', (err) => {
      if (socket.active) return;
      // Login no longer valid: this call sends the user to the sign-in page.
      if (err.message === 'unauthorized') api.get('/admin/auth/me').catch(() => {});
      else retry = window.setTimeout(() => socket.connect(), 10000);
    });

    return () => {
      closed = true;
      window.clearTimeout(retry);
      socket.disconnect();
    };
  }, [announce]);

  const unread = alerts.filter((a) => a.unread).length;
  useEffect(() => {
    document.title = unread ? `(${unread}) ${PAGE_TITLE}` : PAGE_TITLE;
    return () => {
      document.title = PAGE_TITLE;
    };
  }, [unread]);

  const markRead = useCallback((key) => {
    setAlerts((prev) => prev.map((a) => (!key || a.key === key ? { ...a, unread: false } : a)));
  }, []);

  const toggleMuted = useCallback(() => {
    const next = localStorage.getItem(MUTE_KEY) !== '1';
    localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    setMuted(next);
  }, []);

  const subscribe = useCallback((listener) => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);

  const value = useMemo(
    () => ({ connected, alerts, toasts, muted, dismissToast, markRead, toggleMuted, subscribe }),
    [connected, alerts, toasts, muted, dismissToast, markRead, toggleMuted, subscribe]
  );

  return <LiveOrdersContext.Provider value={value}>{children}</LiveOrdersContext.Provider>;
}

export function useLiveOrders() {
  return useContext(LiveOrdersContext);
}

// Calls handler for every order change, and with { type: 'sync' } after (re)connecting.
export function useLiveEvent(handler) {
  const { subscribe } = useContext(LiveOrdersContext);
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => subscribe((update) => latest.current(update)), [subscribe]);
}
