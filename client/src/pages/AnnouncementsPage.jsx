import { useEffect, useState } from 'react';
import { BellRing, LoaderCircle, Megaphone, Pin, Plus, Save, Trash2, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  updateAnnouncement,
} from '../services/api.js';

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function dateLabel(value) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
}

function AnnouncementForm({ announcement, onCancel, onSaved }) {
  const [form, setForm] = useState({
    title: announcement?.title || '',
    body: announcement?.body || '',
    category: announcement?.category || 'general',
    isPinned: announcement?.isPinned || false,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  function update(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    setErrors((current) => ({ ...current, [name]: '' }));
    setFormError('');
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (form.title.trim().length < 3 || form.title.trim().length > 160) nextErrors.title = 'Enter a title between 3 and 160 characters.';
    if (!form.body.trim() || form.body.trim().length > 4000) nextErrors.body = 'Enter announcement details up to 4,000 characters.';
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const details = { ...form, title: form.title.trim(), body: form.body.trim() };
      const saved = announcement
        ? await updateAnnouncement(announcement.id, details)
        : await createAnnouncement(details);
      onSaved(saved);
    } catch (error) {
      setErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not save this announcement.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="class-form-panel" aria-labelledby="announcement-form-title">
      <header className="class-form-heading"><div><span className="class-eyebrow">ADMIN · CLASS COMMUNICATION</span><h2 id="announcement-form-title">{announcement ? 'Edit announcement' : 'Publish an announcement'}</h2><p>Share a clear, useful update with the whole class.</p></div><button aria-label="Close announcement form" className="class-icon-button" onClick={onCancel} type="button"><X size={17} /></button></header>
      <form className="class-form" noValidate onSubmit={submit}>
        {formError && <p className="class-form-error" role="alert">{formError}</p>}
        <div className="class-form-grid">
          <label className={`class-field${errors.title ? ' invalid' : ''}`}><span>Title</span><input maxLength={160} name="title" onChange={update} placeholder="e.g. Lab evaluation schedule" value={form.title} />{errors.title && <small>{errors.title}</small>}</label>
          <label className={`class-field${errors.category ? ' invalid' : ''}`}><span>Category</span><select name="category" onChange={update} value={form.category}><option value="academic">Academic</option><option value="class_update">Class update</option><option value="general">General</option></select>{errors.category && <small>{errors.category}</small>}</label>
          <label className={`class-field class-field-wide${errors.body ? ' invalid' : ''}`}><span>Announcement details</span><textarea maxLength={4000} name="body" onChange={update} placeholder="Include the key information, dates, and any action students need to take." rows={4} value={form.body} />{errors.body && <small>{errors.body}</small>}</label>
          <label className="announcement-pin-control"><input checked={form.isPinned} name="isPinned" onChange={update} type="checkbox" /><Pin size={14} />Pin this announcement near the top</label>
        </div>
        <div className="class-form-actions"><button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="class-primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : announcement ? 'Save changes' : 'Publish announcement'}<Save size={14} /></button></div>
      </form>
    </section>
  );
}

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [announcements, setAnnouncements] = useState([]);
  const [editing, setEditing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmingId, setConfirmingId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    getAnnouncements(controller.signal)
      .then(setAnnouncements)
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load announcements.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refreshKey]);

  function handleSaved(announcement) {
    setAnnouncements((current) => {
      const withoutSaved = current.filter((item) => item.id !== announcement.id);
      return [announcement, ...withoutSaved].sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    });
    setEditing(null);
    setFormOpen(false);
    setNotice('Announcement saved for your class.');
  }

  async function removeAnnouncement(announcement) {
    if (confirmingId !== announcement.id) {
      setConfirmingId(announcement.id);
      return;
    }
    setBusyId(announcement.id);
    try {
      await deleteAnnouncement(announcement.id);
      setAnnouncements((current) => current.filter((item) => item.id !== announcement.id));
      setConfirmingId(null);
      setNotice('Announcement removed.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not remove this announcement.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="class-module-page announcement-page">
      <header className="class-module-heading"><div><div className="page-eyebrow"><span /> STAY IN THE LOOP</div><h1>Announcements</h1><p>Important class updates, academic notices, and details to keep everyone on the same page.</p></div>{isAdmin && <button className="class-primary-button" onClick={() => { setEditing(null); setFormOpen((value) => !value); }} type="button"><Plus size={16} />New announcement</button>}</header>
      <section className="class-module-banner announcement-banner"><span className="class-banner-icon"><BellRing size={21} /></span><div><span className="class-eyebrow">CLASS UPDATES, ALL TOGETHER</span><h2>Know what matters. Stay ready.</h2><p>Official class notices and academic updates are kept here for easy reference.</p></div><Megaphone className="class-banner-watermark" size={110} strokeWidth={1} /></section>
      {(formOpen || editing) && isAdmin && <AnnouncementForm announcement={editing} onCancel={() => { setFormOpen(false); setEditing(null); }} onSaved={handleSaved} />}
      {(actionError || notice) && <div className={`class-alert${actionError ? ' error' : ''}`} role={actionError ? 'alert' : 'status'}>{actionError || notice}<button aria-label="Dismiss message" onClick={() => { setActionError(''); setNotice(''); }} type="button"><X size={14} /></button></div>}
      <div className="class-section-heading announcement-list-heading"><div><span className="class-eyebrow">FROM YOUR CLASS TEAM</span><h2>Latest updates</h2></div><span className="announcement-total">{announcements.length} announcements</span></div>
      {loadError ? <div className="class-empty-state error-state"><span><X size={20} /></span><h2>Announcements didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div> : loading ? <div className="class-loading-state"><span className="spin-icon"><LoaderCircle size={21} /></span>Loading class announcements…</div> : announcements.length ? <div className="announcement-feed">{announcements.map((announcement) => <article className={`announcement-feed-card${announcement.isPinned ? ' pinned' : ''}`} key={announcement.id}>
        <span className={`announcement-feed-icon ${announcement.category}`}><BellRing size={17} /></span>
        <div className="announcement-feed-copy"><div className="announcement-feed-meta"><span>{announcement.category.replace('_', ' ')}</span>{announcement.isPinned && <span className="announcement-pinned"><Pin size={11} />PINNED</span>}<time>{dateLabel(announcement.createdAt)}</time></div><h3>{announcement.title}</h3><p>{announcement.body}</p><span className="announcement-feed-author">Posted by <strong>{announcement.author}</strong></span></div>
        {isAdmin && <div className="announcement-admin-actions">{confirmingId === announcement.id ? <><button className="admin-danger-button" disabled={busyId === announcement.id} onClick={() => removeAnnouncement(announcement)} type="button">{busyId === announcement.id ? 'Removing…' : 'Confirm'}</button><button className="class-icon-button" onClick={() => setConfirmingId(null)} type="button">Cancel</button></> : <><button aria-label={`Edit ${announcement.title}`} className="admin-icon-action" onClick={() => { setEditing(announcement); setFormOpen(false); }} title="Edit announcement" type="button"><Save size={14} /></button><button aria-label={`Remove ${announcement.title}`} className="admin-icon-action reject" onClick={() => removeAnnouncement(announcement)} title="Remove announcement" type="button"><Trash2 size={14} /></button></>}</div>}
      </article>)}</div> : <div className="class-empty-state"><span><Megaphone size={20} /></span><h2>No announcements yet</h2><p>When your class team shares an update, it will show up here.</p>{isAdmin && <button className="class-primary-button" onClick={() => setFormOpen(true)} type="button"><Plus size={14} />Publish the first update</button>}</div>}
      <footer className="dashboard-footer"><span>IT-C Crew <i>·</i> Class announcements</span><span>Clear updates keep us connected.</span></footer>
    </div>
  );
}
