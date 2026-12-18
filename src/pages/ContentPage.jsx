import { useEffect, useState } from 'react';
import api, { errorMessage } from '../api/client';
import ContentEditor from '../components/ContentEditor';
import { useAdminAuth } from '../context/AdminAuthContext';

const SECTIONS = [
  { key: 'home_banners', label: 'Home page', help: 'The first things customers see when they open your website.' },
  { key: 'testimonials', label: 'Customer reviews', help: 'Reviews shown near the bottom of the home page.' },
  { key: 'about_us', label: 'About us', type: 'page', help: 'Your story, shown on the About Us page.' },
  { key: 'contact', label: 'Contact details', type: 'page', help: 'Shown on the Contact page.' },
  { key: 'faq', label: 'FAQ', type: 'page', help: 'Common questions and their answers.' },
  { key: 'shipping_policy', label: 'Delivery policy', type: 'page', help: 'Linked at the bottom of every page.' },
  { key: 'refund_policy', label: 'Refund policy', type: 'page', help: 'Linked at the bottom of every page.' },
  { key: 'privacy_policy', label: 'Privacy policy', type: 'page', help: 'Linked at the bottom of every page.' },
  { key: 'terms', label: 'Terms & conditions', type: 'page', help: 'Linked at the bottom of every page.' },
];

export default function ContentPage() {
  const { can } = useAdminAuth();
  const [pages, setPages] = useState(null);
  const [activeKey, setActiveKey] = useState('home_banners');
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/content')
      .then((res) => setPages(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Could not load website content. Please refresh the page.')));
  }, []);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const openSection = (key) => {
    if (key === activeKey) return;
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return;
    setDirty(false);
    setActiveKey(key);
  };

  const handleSaved = (saved) =>
    setPages((prev) => [...prev.filter((p) => p.key !== saved.key), saved]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Website Content</h1>
          <p>Choose a section, change the text or photo, and press Save.</p>
        </div>
      </div>

      {error && <div className="alert-error" role="alert">{error}</div>}
      {!pages && !error && <p>Loading...</p>}

      {pages && (
        <div className="content-layout">
          <nav className="content-sections" aria-label="Website sections">
            {SECTIONS.map((s) => (
              <button
                key={s.key}
                type="button"
                className={s.key === activeKey ? 'active' : ''}
                aria-current={s.key === activeKey ? 'true' : undefined}
                onClick={() => openSection(s.key)}
              >
                {s.label}
              </button>
            ))}
          </nav>
          <ContentEditor
            key={activeKey}
            section={SECTIONS.find((s) => s.key === activeKey)}
            page={pages.find((p) => p.key === activeKey)}
            canEdit={can('manageCatalog')}
            onDirty={setDirty}
            onSaved={handleSaved}
          />
        </div>
      )}
    </div>
  );
}
