import { useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  File,
  FileText,
  Filter,
  Image as ImageIcon,
  LoaderCircle,
  Presentation,
  Search,
  UploadCloud,
  X,
} from 'lucide-react';
import DashboardCard from '../components/DashboardCard.jsx';
import SkeletonRows from '../components/SkeletonRows.jsx';
import Toast from '../components/Toast.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  downloadStudyResource,
  getStudyResources,
  getStudySubjects,
  setStudyResourceBookmark,
  uploadStudyResource,
} from '../services/api.js';

const maximumFileSize = 20 * 1024 * 1024;
const allowedExtensions = new Set(['.pdf', '.docx', '.pptx', '.jpg', '.jpeg', '.png', '.gif', '.webp']);
const subjectSuggestions = [
  'Data Structures & Algorithms',
  'Database Management Systems',
  'Operating Systems',
  'Computer Networks',
  'Software Engineering',
  'Web Technologies',
];

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadedDate(value) {
  const dateValue = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function FileTypeIcon({ fileType }) {
  if (fileType === 'pptx') return <Presentation size={20} />;
  if (fileType === 'image') return <ImageIcon size={20} />;
  if (fileType === 'pdf') return <FileText size={20} />;
  if (fileType === 'docx') return <FileText size={20} />;
  return <File size={20} />;
}

function ResourceUploadForm({ onCancel, onUploaded, subjects }) {
  const [form, setForm] = useState({ title: '', subject: '', unit: '', file: null });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
    setFormError('');
  }

  function updateFile(event) {
    const file = event.target.files?.[0] || null;
    setForm((current) => ({ ...current, file }));
    setFieldErrors((current) => ({ ...current, file: '' }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    const extension = form.file?.name.slice(form.file.name.lastIndexOf('.')).toLowerCase();
    if (form.title.trim().length < 3 || form.title.trim().length > 120) {
      errors.title = 'Enter a title between 3 and 120 characters.';
    }
    if (form.subject.trim().length < 2 || form.subject.trim().length > 80) {
      errors.subject = 'Enter a subject between 2 and 80 characters.';
    }
    if (form.unit.trim().length < 2 || form.unit.trim().length > 60) {
      errors.unit = 'Enter a unit between 2 and 60 characters.';
    }
    if (!form.file) errors.file = 'Choose a file to upload.';
    else if (!allowedExtensions.has(extension)) errors.file = 'Choose a PDF, DOCX, PPTX, JPEG, PNG, GIF, or WebP file.';
    else if (form.file.size > maximumFileSize) errors.file = 'The maximum file size is 20 MB.';
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    const body = new FormData();
    body.append('title', form.title.trim());
    body.append('subject', form.subject.trim());
    body.append('unit', form.unit.trim());
    body.append('file', form.file);
    setFieldErrors({});
    setFormError('');
    setSubmitting(true);
    setProgress(0);
    try {
      const resource = await uploadStudyResource(body, (event) => {
        if (event.total) setProgress(Math.round((event.loaded / event.total) * 100));
      });
      onUploaded(resource);
    } catch (error) {
      setFieldErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Upload failed. Check your connection and try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="upload-panel" aria-labelledby="upload-resource-title">
      <header className="upload-panel-heading">
        <div><span className="study-eyebrow">CONTRIBUTE TO THE CLASS</span><h2 id="upload-resource-title">Share a study resource</h2><p>Help your classmates find what helped you learn.</p></div>
        <button aria-label="Close upload form" className="study-icon-button" onClick={onCancel} type="button"><X size={17} /></button>
      </header>
      <form className="resource-upload-form" noValidate onSubmit={handleSubmit}>
        {formError && <div className="study-form-error" role="alert">{formError}</div>}
        <div className="upload-fields-grid">
          <label className={`study-field${fieldErrors.title ? ' invalid' : ''}`}>
            <span>Resource title</span>
            <input maxLength={120} name="title" onChange={updateField} placeholder="e.g. Normalization quick notes" value={form.title} />
            {fieldErrors.title && <small>{fieldErrors.title}</small>}
          </label>
          <label className={`study-field${fieldErrors.subject ? ' invalid' : ''}`}>
            <span>Subject</span>
            <input list="study-subject-suggestions" maxLength={80} name="subject" onChange={updateField} placeholder="Choose or enter a subject" value={form.subject} />
            <datalist id="study-subject-suggestions">
              {[...new Set([...subjectSuggestions, ...subjects])].map((subject) => <option key={subject} value={subject} />)}
            </datalist>
            {fieldErrors.subject && <small>{fieldErrors.subject}</small>}
          </label>
          <label className={`study-field${fieldErrors.unit ? ' invalid' : ''}`}>
            <span>Unit or topic</span>
            <input maxLength={60} name="unit" onChange={updateField} placeholder="e.g. Unit 3 · Normalization" value={form.unit} />
            {fieldErrors.unit && <small>{fieldErrors.unit}</small>}
          </label>
          <label className={`study-field file-picker-field${fieldErrors.file ? ' invalid' : ''}`}>
            <span>Choose a file</span>
            <span className="file-picker">
              <UploadCloud size={17} />
              <span>{form.file ? form.file.name : 'Select a resource file'}</span>
              <small>{form.file ? formatBytes(form.file.size) : 'PDF, DOCX, PPTX or image'}</small>
            </span>
            <input accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png,.gif,.webp" className="visually-hidden-file" onChange={updateFile} type="file" />
            {fieldErrors.file && <small>{fieldErrors.file}</small>}
          </label>
        </div>
        <div className="upload-panel-footer">
          <span><CheckCircle2 size={14} /> Files are scanned for a matching file signature. Maximum 20 MB.</span>
          <div><button className="study-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="study-primary-button" disabled={submitting} type="submit">{submitting ? `Uploading ${progress}%` : 'Share resource'}<UploadCloud size={15} /></button></div>
        </div>
      </form>
    </section>
  );
}

function ResourceCard({ resource, onBookmark, onDownload, onPreview, busyBookmark, busyDownload, busyPreview }) {
  return (
    <article className="resource-card">
      <div className={`resource-file-mark file-tone-${resource.fileType}`}><FileTypeIcon fileType={resource.fileType} /><span>{resource.extension.replace('.', '').toUpperCase()}</span></div>
      <div className="resource-card-content">
        <div className="resource-card-topline"><span className="resource-subject">{resource.subject}</span><span className="resource-date"><Clock3 size={12} />{formatUploadedDate(resource.uploadedAt)}</span></div>
        <h3>{resource.title}</h3>
        <p className="resource-unit">{resource.unit}</p>
        <div className="resource-card-footer">
          <div className="resource-uploader"><span className="resource-uploader-avatar">{resource.uploader.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span><span>Shared by <strong>{resource.uploader}</strong></span></div>
          <span className="resource-file-size">{formatBytes(resource.sizeBytes)}</span>
        </div>
      </div>
      <div className="resource-card-actions">
        <button aria-label={`Preview ${resource.title}`} className="resource-preview-button" disabled={busyPreview} onClick={() => onPreview(resource)} type="button">
          {busyPreview ? <LoaderCircle className="spin-icon" size={16} /> : <Eye size={16} />}
          <span>{busyPreview ? 'Loading' : 'Preview'}</span>
        </button>
        <button
          aria-label={resource.isBookmarked ? `Remove bookmark for ${resource.title}` : `Bookmark ${resource.title}`}
          className={`resource-action-button${resource.isBookmarked ? ' bookmarked' : ''}`}
          disabled={busyBookmark}
          onClick={() => onBookmark(resource)}
          title={resource.isBookmarked ? 'Remove bookmark' : 'Save resource'}
          type="button"
        >
          {busyBookmark ? <LoaderCircle className="spin-icon" size={16} /> : resource.isBookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
        </button>
        <button aria-label={`Download ${resource.title}`} className="resource-download-button" disabled={busyDownload} onClick={() => onDownload(resource)} type="button">
          {busyDownload ? <LoaderCircle className="spin-icon" size={15} /> : <Download size={15} />}<span>{busyDownload ? 'Downloading' : 'Download'}</span>
        </button>
      </div>
    </article>
  );
}

function ResourcePreviewModal({ preview, onClose, onDownload }) {
  if (!preview) return null;
  const { resource, url } = preview;

  return (
    <div className="resource-preview-backdrop" onClick={onClose}>
      <section
        aria-labelledby="resource-preview-title"
        aria-modal="true"
        className="resource-preview-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header>
          <div><span className="study-eyebrow">{resource.subject} · {resource.extension.replace('.', '').toUpperCase()}</span><h2 id="resource-preview-title">{resource.title}</h2></div>
          <button aria-label="Close preview" className="study-icon-button" onClick={onClose} type="button"><X size={17} /></button>
        </header>
        {resource.fileType === 'image' && url ? <img alt={resource.title} className="resource-preview-image" src={url} /> : null}
        {resource.fileType === 'pdf' && url ? <iframe className="resource-preview-pdf" src={url} title={`Preview of ${resource.title}`} /> : null}
        {!url && <div className="resource-preview-unavailable"><FileText size={28} /><h3>Preview isn&apos;t available for this format</h3><p>Download the DOCX or PPTX file to open it in a compatible app.</p></div>}
        <footer><span>Shared by {resource.uploader}</span><button className="study-primary-button" onClick={() => onDownload(resource)} type="button"><Download size={15} />Download file</button></footer>
      </section>
    </div>
  );
}

export default function StudyHubPage() {
  const { user } = useAuth();
  const [resources, setResources] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [fileType, setFileType] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [bookmarkingId, setBookmarkingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [previewingId, setPreviewingId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const isStudent = user?.role === 'student';

  useEffect(() => {
    if (!preview?.url) return undefined;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setLoadError('');
      Promise.all([
        getStudyResources({ q: search.trim(), subject, fileType, bookmarkedOnly }, controller.signal),
        getStudySubjects(controller.signal),
      ])
        .then(([nextResources, nextSubjects]) => {
          setResources(nextResources);
          setSubjects(nextSubjects);
        })
        .catch((error) => {
          if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load study resources. Please try again.'));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, search ? 220 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, subject, fileType, bookmarkedOnly, refreshKey]);

  async function handleBookmark(resource) {
    const bookmarked = !resource.isBookmarked;
    setBookmarkingId(resource.id);
    setActionError('');
    try {
      const saved = await setStudyResourceBookmark(resource.id, bookmarked);
      setResources((current) => bookmarkedOnly && !saved
        ? current.filter((item) => item.id !== resource.id)
        : current.map((item) => item.id === resource.id ? { ...item, isBookmarked: saved } : item));
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not update this bookmark. Please try again.'));
    } finally {
      setBookmarkingId(null);
    }
  }

  async function handleDownload(resource) {
    setDownloadingId(resource.id);
    setActionError('');
    try {
      const { blob, fileName } = await downloadStudyResource(resource.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not download this file. Please try again.'));
    } finally {
      setDownloadingId(null);
    }
  }

  async function handlePreview(resource) {
    setActionError('');
    if (!['pdf', 'image'].includes(resource.fileType)) {
      setPreview({ resource, url: null });
      return;
    }

    setPreviewingId(resource.id);
    try {
      const { blob } = await downloadStudyResource(resource.id);
      const url = URL.createObjectURL(blob);
      setPreview({ resource, url });
      setRecentlyViewed((current) => [resource, ...current.filter((item) => item.id !== resource.id)].slice(0, 4));
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not preview this file. Please try again.'));
    } finally {
      setPreviewingId(null);
    }
  }

  function handleUploaded(resource) {
    setSearch('');
    setSubject('');
    setFileType('');
    setBookmarkedOnly(false);
    setUploadOpen(false);
    setNotice('Your resource is now available in the Study Hub.');
    setActionError('');
    setResources((current) => [resource, ...current]);
    setSubjects((current) => [...new Set([...current, resource.subject])].sort((a, b) => a.localeCompare(b)));
    setRefreshKey((current) => current + 1);
  }

  function clearFilters() {
    setSearch('');
    setSubject('');
    setFileType('');
    setBookmarkedOnly(false);
  }

  return (
    <div className="study-hub-page">
      <header className="study-hub-heading">
        <div>
          <div className="page-eyebrow"><span /> THE CLASS LIBRARY</div>
          <h1>Study <span>Hub</span></h1>
          <p>Good notes get better when they&apos;re shared. Find the right resource, right when you need it.</p>
        </div>
        {isStudent && <button className="study-primary-button add-resource-button" onClick={() => { setUploadOpen((value) => !value); setNotice(''); }} type="button"><UploadCloud size={16} />Share a resource</button>}
      </header>

      <section className="study-hub-banner">
        <div className="study-banner-copy">
          <span className="study-banner-kicker"><BookOpen size={14} /> LEARN TOGETHER</span>
          <h2>One class. A library of<br /><span>shared knowledge.</span></h2>
          <p>Browse notes, presentations, and helpful references shared by IT-C students.</p>
        </div>
        <div className="study-banner-stats"><span className="study-banner-stat-icon"><FileText size={19} /></span><div><strong>{resources.length}</strong><small>resources in this view</small></div><i className="study-banner-orbit orbit-one" /><i className="study-banner-orbit orbit-two" /></div>
        <div className="study-banner-lines" />
      </section>

      {uploadOpen && isStudent && <ResourceUploadForm onCancel={() => setUploadOpen(false)} onUploaded={handleUploaded} subjects={subjects} />}

      <section className="study-filter-panel" aria-label="Search and filter resources">
        <label className="study-search-box">
          <Search size={17} />
          <input aria-label="Search resources" onChange={(event) => setSearch(event.target.value)} placeholder="Search resources, subjects or classmates…" value={search} />
          {search && <button aria-label="Clear search" onClick={() => setSearch('')} type="button"><X size={15} /></button>}
        </label>
        <span className="filter-divider" />
        <label className="study-select-wrap"><span>Subject</span><select aria-label="Filter by subject" onChange={(event) => setSubject(event.target.value)} value={subject}><option value="">All subjects</option>{subjects.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="study-select-wrap"><span>File type</span><select aria-label="Filter by file type" onChange={(event) => setFileType(event.target.value)} value={fileType}><option value="">All types</option><option value="pdf">PDF</option><option value="docx">DOCX</option><option value="pptx">PPTX</option><option value="image">Images</option></select></label>
        <button aria-pressed={bookmarkedOnly} className={`saved-filter${bookmarkedOnly ? ' active' : ''}`} onClick={() => setBookmarkedOnly((value) => !value)} type="button">{bookmarkedOnly ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}Saved</button>
      </section>

      <Toast message={actionError || notice} onDismiss={() => { setActionError(''); setNotice(''); }} tone={actionError ? 'error' : 'success'} />

      {subjects.length > 0 && <section aria-label="Browse study subjects" className="study-subject-cards">
        {subjects.map((item, index) => {
          const tones = ['blue', 'pink', 'lavender', 'yellow', 'peach', 'mint'];
          return <button aria-pressed={subject === item} className={`study-subject-card tone-${tones[index % tones.length]}${subject === item ? ' selected' : ''}`} key={item} onClick={() => setSubject((current) => current === item ? '' : item)} type="button">
            <span className="study-subject-icon"><BookOpen size={17} /></span><span><strong>{item}</strong><small>{subject === item ? 'Selected · click to clear' : 'Browse resources'}</small></span><ArrowUpRight size={15} />
          </button>;
        })}
      </section>}

      <div className="study-results-heading">
        <div><span className="study-eyebrow">{bookmarkedOnly ? 'YOUR BOOKMARKS' : 'FRESH FROM YOUR CLASS'}</span><h2>{bookmarkedOnly ? 'Saved resources' : 'Recently uploaded'}</h2></div>
        <div className="study-results-count"><Filter size={14} />{loading ? 'Updating…' : `${resources.length} ${resources.length === 1 ? 'resource' : 'resources'}`}</div>
      </div>

      {loadError ? (
        <div className="study-empty-state error-state"><span className="empty-state-icon"><X size={21} /></span><h3>Resources didn&apos;t load</h3><p>{loadError}</p><button className="study-secondary-button" onClick={() => setRefreshKey((value) => value + 1)} type="button">Try again</button></div>
      ) : loading ? (
        <SkeletonRows className="resource-skeleton" count={4} />
      ) : resources.length ? (
        <div className="resource-list">
          {resources.map((resource) => (
            <ResourceCard
              busyBookmark={bookmarkingId === resource.id}
              busyDownload={downloadingId === resource.id}
              busyPreview={previewingId === resource.id}
              key={resource.id}
              onBookmark={handleBookmark}
              onDownload={handleDownload}
              onPreview={handlePreview}
              resource={resource}
            />
          ))}
        </div>
      ) : (
        <div className="study-empty-state">
          <span className="empty-state-icon">{bookmarkedOnly ? <Bookmark size={21} /> : <BookOpen size={21} />}</span>
          <h3>{bookmarkedOnly ? 'No saved resources yet' : search || subject || fileType ? 'No matching resources' : 'The class library is ready for its first resource'}</h3>
          <p>{bookmarkedOnly ? 'Bookmark useful notes and references to find them here later.' : search || subject || fileType ? 'Try another search or clear the filters to see more resources.' : 'Share a useful set of notes or a presentation to help a classmate get started.'}</p>
          {search || subject || fileType || bookmarkedOnly ? <button className="study-secondary-button" onClick={clearFilters} type="button">Clear filters</button> : isStudent && <button className="study-primary-button" onClick={() => setUploadOpen(true)} type="button"><UploadCloud size={15} />Upload the first resource</button>}
        </div>
      )}

      {recentlyViewed.length > 0 && <DashboardCard className="recently-viewed-card" subtitle="In-memory history for this page visit only" title="Recently viewed this visit">
        <div className="recently-viewed-list">{recentlyViewed.map((resource) => <button key={resource.id} onClick={() => handlePreview(resource)} type="button"><span className={`resource-file-mark file-tone-${resource.fileType}`}><FileTypeIcon fileType={resource.fileType} /></span><span><strong>{resource.title}</strong><small>{resource.subject}</small></span><Eye size={15} /></button>)}</div>
      </DashboardCard>}

      <DashboardCard className="study-guidelines-card" subtitle="Keep shared files useful and easy to find" title="A good resource goes a long way">
        <div className="study-guidelines"><span><CheckCircle2 size={15} />Add a clear title and unit</span><span><CheckCircle2 size={15} />Choose a common file format</span><span><CheckCircle2 size={15} />Share material that helps the class</span></div>
      </DashboardCard>
      <ResourcePreviewModal onClose={() => setPreview(null)} onDownload={handleDownload} preview={preview} />
    </div>
  );
}
