import { useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react';
import api, { errorMessage, handleImageError, resolveImageUrl } from '../api/client';

const instagramName = (value = '') =>
  (value.match(/instagram\.com\/([^/?#]+)/i)?.[1] || value).trim().replace(/^@/, '');

const whatsappLink = (phone) => {
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
};

function Field({ id, label, hint, as: Tag = 'input', value, onChange, ...rest }) {
  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <Tag
        id={id}
        className={Tag === 'textarea' ? 'textarea' : 'input'}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...rest}
      />
      {hint && <small className="field-hint" id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

function PhotoField({ value, onChange, onBusy }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the same photo be picked again
    if (!file) return;
    setError('');
    setUploading(true);
    onBusy(true);
    try {
      const fd = new FormData();
      fd.append('images', file);
      const res = await api.post('/admin/upload', fd);
      if (res.data.files?.[0]) onChange(res.data.files[0]);
    } catch (err) {
      setError(errorMessage(err, 'Photo upload failed. Please try again.'));
    } finally {
      setUploading(false);
      onBusy(false);
    }
  };

  return (
    <div className="form-group">
      <span className="field-label">Main photo</span>
      <div className="photo-field">
        {value && <img src={resolveImageUrl(value)} alt="Current main photo" onError={handleImageError} />}
        <div>
          <label className="btn btn-outline photo-button">
            <ImagePlus size={16} />
            {uploading ? 'Uploading...' : value ? 'Change photo' : 'Choose photo'}
            <input type="file" accept="image/*" disabled={uploading} onChange={handleFile} />
          </label>
          <small className="field-hint">Pick a photo from your computer. A wide, bright photo looks best.</small>
          {error && <p className="photo-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}

// A list the admin can add to, remove from and reorder. `children` draws the fields of one row.
function ListField({ title, itemName, items, blank, onChange, children }) {
  const move = (from, to) => {
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };

  return (
    <section className="list-field">
      <h3>{title}</h3>
      {items.length === 0 && <p className="field-hint">Nothing added yet.</p>}
      {items.map((item, idx) => (
        <div className="list-item" key={idx}>
          <div className="list-item-head">
            <strong>{itemName} {idx + 1}</strong>
            <div>
              <button type="button" className="icon-btn" disabled={idx === 0} onClick={() => move(idx, idx - 1)} aria-label={`Move ${itemName} ${idx + 1} up`}>
                <ArrowUp size={16} />
              </button>
              <button type="button" className="icon-btn" disabled={idx === items.length - 1} onClick={() => move(idx, idx + 1)} aria-label={`Move ${itemName} ${idx + 1} down`}>
                <ArrowDown size={16} />
              </button>
              <button type="button" className="icon-btn danger" onClick={() => onChange(items.filter((_, i) => i !== idx))} aria-label={`Remove ${itemName} ${idx + 1}`}>
                <Trash2 size={16} />
              </button>
            </div>
          </div>
          {children(item, (value) => onChange(items.map((old, i) => (i === idx ? value : old))), idx)}
        </div>
      ))}
      <button type="button" className="btn btn-outline" onClick={() => onChange([...items, blank])}>
        <Plus size={16} /> Add {itemName.toLowerCase()}
      </button>
    </section>
  );
}

const asList = (value) => (Array.isArray(value) ? value : []);

export default function ContentEditor({ section, page, canEdit, onDirty, onSaved }) {
  const { key } = section;
  const [form, setForm] = useState(() => ({
    title: page?.title || '',
    subtitle: page?.subtitle || '',
    body: page?.body || '',
    isActive: page?.isActive !== false,
    data: key === 'contact'
      ? { ...page?.data, instagram: instagramName(page?.data?.instagram) }
      : { ...page?.data },
  }));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const update = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setMessage('');
    onDirty(true);
  };
  const set = (name) => (value) => update({ [name]: value });
  const setData = (name) => (value) => {
    setForm((prev) => ({ ...prev, data: { ...prev.data, [name]: value } }));
    setMessage('');
    onDirty(true);
  };
  const { data } = form;

  // Turns the simple fields back into what the website reads; anything not shown here is kept as it was.
  const dataToSave = () => {
    if (key !== 'contact') return data;
    const phone = (data.phone || '').trim();
    const name = instagramName(data.instagram);
    const saved = page?.data || {};
    return {
      ...data,
      phone,
      whatsapp: phone === saved.phone ? saved.whatsapp || whatsappLink(phone) : whatsappLink(phone),
      instagram: name === instagramName(saved.instagram) ? saved.instagram : name && `https://www.instagram.com/${name}`,
      specialties: asList(data.specialties).map((s) => s.trim()).filter(Boolean),
    };
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const res = await api.put(`/admin/content/${key}`, {
        title: form.title.trim() || section.label,
        subtitle: form.subtitle,
        body: form.body,
        data: dataToSave(),
        isActive: form.isActive,
      });
      onDirty(false);
      onSaved(res.data.data);
      setMessage('Saved. Your website is updated.');
    } catch (err) {
      setError(errorMessage(err, 'Could not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card content-editor" onSubmit={handleSave}>
      <h2>{section.label}</h2>
      <p className="content-help">{section.help}</p>

      <fieldset disabled={!canEdit || saving}>
        {key === 'home_banners' && (
          <>
            <section className="content-group">
              <h3>Top strip</h3>
              <Field id="announcement" label="Announcement" value={form.body} onChange={set('body')} hint="The line at the very top of every page. Leave empty to hide it." />
            </section>
            <section className="content-group">
              <h3>Main banner</h3>
              <Field id="title" label="Heading" required value={form.title} maxLength={150} onChange={set('title')} />
              <Field id="subtitle" label="Text under the heading" as="textarea" rows={2} value={form.subtitle} maxLength={300} onChange={set('subtitle')} />
              <PhotoField value={data.heroImage} onChange={setData('heroImage')} onBusy={setUploading} />
            </section>
            <section className="content-group">
              <h3>Special offer</h3>
              <Field id="promo-title" label="Offer name" value={data.promoTitle} onChange={setData('promoTitle')} hint="Leave empty to hide the offer box." />
              <Field id="promo-text" label="Offer details" value={data.promoSubtitle} onChange={setData('promoSubtitle')} />
            </section>
          </>
        )}

        {section.type === 'page' && (
          <>
            <Field id="title" label="Page heading" required value={form.title} maxLength={150} onChange={set('title')} />
            <Field id="subtitle" label="Small line above the heading" value={form.subtitle} maxLength={300} onChange={set('subtitle')} />
            {key !== 'faq' && (
              <Field
                id="body"
                label="Text"
                as="textarea"
                rows={key === 'contact' ? 4 : 12}
                value={form.body}
                onChange={set('body')}
                hint="Press Enter to start a new line. It will look the same on the website."
              />
            )}
          </>
        )}

        {key === 'contact' && (
          <>
            <div className="grid-2">
              <Field id="phone" label="WhatsApp number" type="tel" value={data.phone} onChange={setData('phone')} placeholder="+91 98765 43210" hint="The WhatsApp button is linked to this number automatically." />
              <Field id="instagram" label="Instagram username" value={data.instagram} onChange={setData('instagram')} placeholder="pralinecakes.in" />
              <Field id="email" label="Email (optional)" type="email" value={data.email} onChange={setData('email')} />
              <Field id="hours" label="Order timings" value={data.hours} onChange={setData('hours')} placeholder="11:00 AM – 7:00 PM" />
            </div>
            <Field id="address" label="Delivery area / address" value={data.address} onChange={setData('address')} />
            <ListField title="Highlights" itemName="Highlight" items={asList(data.specialties)} blank="" onChange={setData('specialties')}>
              {(item, change, idx) => (
                <input className="input" aria-label={`Highlight ${idx + 1}`} placeholder="e.g. 9+ years of experience" value={item} onChange={(e) => change(e.target.value)} />
              )}
            </ListField>
          </>
        )}

        {key === 'faq' && (
          <ListField title="Questions" itemName="Question" items={asList(data.items)} blank={{ q: '', a: '' }} onChange={setData('items')}>
            {(item, change, idx) => (
              <>
                <Field id={`q-${idx}`} label="Question" required value={item.q} onChange={(q) => change({ ...item, q })} />
                <Field id={`a-${idx}`} label="Answer" as="textarea" rows={2} required value={item.a} onChange={(a) => change({ ...item, a })} />
              </>
            )}
          </ListField>
        )}

        {key === 'testimonials' && (
          <ListField title="Reviews" itemName="Review" items={asList(data.items)} blank={{ name: '', text: '', rating: 5 }} onChange={setData('items')}>
            {(item, change, idx) => (
              <>
                <div className="grid-2">
                  <Field id={`name-${idx}`} label="Customer name" required value={item.name} onChange={(name) => change({ ...item, name })} />
                  <div className="form-group">
                    <label htmlFor={`rating-${idx}`}>Stars</label>
                    <select id={`rating-${idx}`} className="select" value={item.rating || 5} onChange={(e) => change({ ...item, rating: Number(e.target.value) })}>
                      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}
                    </select>
                  </div>
                </div>
                <Field id={`text-${idx}`} label="What they said" as="textarea" rows={2} required value={item.text} onChange={(text) => change({ ...item, text })} />
              </>
            )}
          </ListField>
        )}

        {key !== 'home_banners' && (
          <label className="show-toggle">
            <input type="checkbox" checked={form.isActive} onChange={(e) => update({ isActive: e.target.checked })} />
            Show on website
          </label>
        )}
      </fieldset>

      {!canEdit && <p className="content-help">Your role can view website content but not change it.</p>}
      <div className="content-save">
        <button className="btn btn-primary" disabled={saving || uploading || !canEdit}>
          {saving ? 'Saving...' : uploading ? 'Uploading photo...' : 'Save changes'}
        </button>
        {message && <span className="save-ok" role="status">✓ {message}</span>}
        {error && <span className="save-error" role="alert">{error}</span>}
      </div>
    </form>
  );
}
