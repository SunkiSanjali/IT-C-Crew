import { useEffect, useState } from 'react';
import { ArrowUpRight, Code2, ExternalLink, FileText, LoaderCircle, Plus, Save, Search, Target, UserRound, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { createPlacementResource, deletePlacementResource, getPlacementResources, updatePlacementResource } from '../services/api.js';

const categories = [
  { id: 'all', label: 'All resources', icon: Target },
  { id: 'aptitude', label: 'Aptitude', icon: Target },
  { id: 'coding', label: 'Coding', icon: Code2 },
  { id: 'interview', label: 'Interviews', icon: UserRound },
  { id: 'resume', label: 'Resume', icon: FileText },
  { id: 'other', label: 'Other', icon: ExternalLink },
];

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function ResourceForm({ resource, onCancel, onSaved }) {
  const [form, setForm] = useState({
    title: resource?.title || '',
    category: resource?.category || 'coding',
    description: resource?.description || '',
    resourceUrl: resource?.resourceUrl || '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => ({ ...current, [event.target.name]: '' }));
    setFormError('');
  }
  async function submit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (form.title.trim().length < 3 || form.title.trim().length > 120) nextErrors.title = 'Enter a title between 3 and 120 characters.';
    if (!form.description.trim() || form.description.trim().length > 2000) nextErrors.description = 'Enter a description up to 2,000 characters.';
    try {
      const url = new URL(form.resourceUrl.trim());
      if (!['http:', 'https:'].includes(url.protocol)) nextErrors.resourceUrl = 'Use a valid HTTP or HTTPS link.';
    } catch {
      nextErrors.resourceUrl = 'Enter a valid HTTP or HTTPS link.';
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const details = { ...form, title: form.title.trim(), description: form.description.trim(), resourceUrl: form.resourceUrl.trim() };
      const saved = resource ? await updatePlacementResource(resource.id, details) : await createPlacementResource(details);
      onSaved(saved);
    } catch (error) {
      setErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not save this resource.'));
    } finally {
      setSaving(false);
    }
  }
  return <section className="class-form-panel"><header className="class-form-heading"><div><span className="class-eyebrow">PLACEMENT PREPARATION</span><h2>{resource ? 'Edit resource' : 'Add a preparation resource'}</h2><p>Share a useful, trusted link with the class.</p></div><button aria-label="Close resource form" className="class-icon-button" onClick={onCancel} type="button"><X size={16} /></button></header><form className="class-form" noValidate onSubmit={submit}>{formError && <p className="class-form-error" role="alert">{formError}</p>}<div className="class-form-grid"><label className={`class-field${errors.title ? ' invalid' : ''}`}><span>Title</span><input maxLength={120} name="title" onChange={update} placeholder="e.g. Core Java interview roadmap" value={form.title} />{errors.title && <small>{errors.title}</small>}</label><label className={`class-field${errors.category ? ' invalid' : ''}`}><span>Category</span><select name="category" onChange={update} value={form.category}>{categories.filter((category) => category.id !== 'all').map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select>{errors.category && <small>{errors.category}</small>}</label><label className={`class-field class-field-wide${errors.description ? ' invalid' : ''}`}><span>What will students find?</span><textarea maxLength={2000} name="description" onChange={update} placeholder="Describe the resource and why it is useful." rows={3} value={form.description} />{errors.description && <small>{errors.description}</small>}</label><label className={`class-field class-field-wide${errors.resourceUrl ? ' invalid' : ''}`}><span>Resource URL</span><input maxLength={2048} name="resourceUrl" onChange={update} placeholder="https://…" type="url" value={form.resourceUrl} />{errors.resourceUrl && <small>{errors.resourceUrl}</small>}</label></div><div className="class-form-actions"><button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="class-primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : resource ? 'Save changes' : 'Add resource'}<Save size={14} /></button></div></form></section>;
}

function PlacementCard({ resource, isAdmin, onEdit, onRemove }) {
  const [confirming, setConfirming] = useState(false);
  return <article className="placement-resource-card"><div className={`placement-resource-icon ${resource.category}`}>{resource.category === 'coding' ? <Code2 size={18} /> : resource.category === 'interview' ? <UserRound size={18} /> : resource.category === 'aptitude' ? <Target size={18} /> : <FileText size={18} />}</div><div className="placement-resource-meta"><span>{resource.category}</span><time>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(resource.createdAt))}</time></div><h3>{resource.title}</h3><p>{resource.description}</p><div className="placement-resource-footer"><span>Added by {resource.createdBy}</span><a href={resource.resourceUrl} rel="noreferrer" target="_blank">Open resource<ArrowUpRight size={14} /></a></div>{isAdmin && <div className="placement-admin-actions">{confirming ? <><button className="admin-danger-button" onClick={() => onRemove(resource)} type="button">Confirm remove</button><button className="class-icon-button" onClick={() => setConfirming(false)} type="button"><X size={14} /></button></> : <><button className="report-content-button" onClick={() => onEdit(resource)} type="button">Edit</button><button aria-label={`Remove ${resource.title}`} className="admin-icon-action reject" onClick={() => setConfirming(true)} type="button"><X size={14} /></button></>}</div>}</article>;
}

export default function PlacementPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [resources, setResources] = useState([]);
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    getPlacementResources(category === 'all' ? '' : category, controller.signal).then(setResources).catch((error) => {
      if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load placement resources.'));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [category, refreshKey]);

  const filteredResources = resources.filter((resource) => `${resource.title} ${resource.description} ${resource.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  function saveResource(resource) {
    setResources((current) => [resource, ...current.filter((item) => item.id !== resource.id)]);
    setFormOpen(false);
    setEditing(null);
    setNotice('Placement resource saved.');
  }
  async function removeResource(resource) {
    setActionError('');
    try {
      await deletePlacementResource(resource.id);
      setResources((current) => current.filter((item) => item.id !== resource.id));
      setNotice('Placement resource removed.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not remove this resource.'));
    }
  }

  return <div className="class-module-page placement-page">
    <header className="class-module-heading"><div><div className="page-eyebrow"><span /> YOUR NEXT CHAPTER STARTS HERE</div><h1>Placement hub</h1><p>Build your confidence with hand-picked resources for the next step in your career.</p></div>{isAdmin && <button className="class-primary-button" onClick={() => { setEditing(null); setFormOpen((value) => !value); }} type="button"><Plus size={16} />Add resource</button>}</header>
    <section className="class-module-banner placement-banner"><span className="class-banner-icon"><Target size={21} /></span><div><span className="class-eyebrow">PREPARE WITH PURPOSE</span><h2>Small steps make big opportunities.</h2><p>Explore coding, aptitude, interview, and resume preparation shared by your class.</p></div><Code2 className="class-banner-watermark" size={112} strokeWidth={1} /></section>
    {(formOpen || editing) && isAdmin && <ResourceForm onCancel={() => { setFormOpen(false); setEditing(null); }} onSaved={saveResource} resource={editing} />}
    {(actionError || notice) && <div className={`class-alert${actionError ? ' error' : ''}`} role={actionError ? 'alert' : 'status'}>{actionError || notice}<button aria-label="Dismiss message" onClick={() => { setActionError(''); setNotice(''); }} type="button"><X size={14} /></button></div>}
    <div className="placement-toolbar"><div className="placement-category-tabs">{categories.map(({ id, label, icon: Icon }) => <button aria-pressed={category === id} className={category === id ? 'active' : ''} key={id} onClick={() => setCategory(id)} type="button"><Icon size={14} />{label}</button>)}</div><label className="placement-search"><Search size={15} /><input aria-label="Search placement resources" onChange={(event) => setQuery(event.target.value)} placeholder="Search resources" value={query} /></label></div>
    {loadError ? <div className="class-empty-state error-state"><span><X size={20} /></span><h2>Resources didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div> : loading ? <div className="class-loading-state"><LoaderCircle className="spin-icon" size={21} />Loading placement resources…</div> : filteredResources.length ? <div className="placement-resource-grid">{filteredResources.map((resource) => <PlacementCard isAdmin={isAdmin} key={resource.id} onEdit={(item) => { setEditing(item); setFormOpen(false); }} onRemove={removeResource} resource={resource} />)}</div> : <div className="class-empty-state"><span><Target size={20} /></span><h2>{query ? 'No matching resources' : 'Nothing here yet'}</h2><p>{query ? 'Try another search phrase or category.' : isAdmin ? 'Add a resource to get the class started.' : 'Your class team has not added resources to this category yet.'}</p>{isAdmin && !query && <button className="class-primary-button" onClick={() => setFormOpen(true)} type="button"><Plus size={14} />Add a resource</button>}</div>}
    <footer className="dashboard-footer"><span>IT-C Crew <i>·</i> Placement hub</span><span>Prepare together. Grow together.</span></footer>
  </div>;
}
