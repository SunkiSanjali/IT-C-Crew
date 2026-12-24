import { useEffect, useState } from 'react';
import { Camera, ImagePlus, LoaderCircle, Plus, Send, UploadCloud, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { getGalleryPhotos, reportContent, uploadGalleryPhoto } from '../services/api.js';

const maximumPhotoSize = 20 * 1024 * 1024;
const allowedPhotoExtensions = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function PhotoReportForm({ photo, onCancel, onReported }) {
  const [reason, setReason] = useState('inappropriate');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await reportContent({ targetType: 'gallery_photo', targetId: photo.id, reason, details });
      onReported();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not submit this report.'));
    } finally {
      setSubmitting(false);
    }
  }

  return <form className="content-report-form" onSubmit={submit}><label><span>Reason</span><select onChange={(event) => setReason(event.target.value)} value={reason}><option value="inappropriate">Inappropriate content</option><option value="spam">Spam</option><option value="copyright">Copyright concern</option><option value="other">Other</option></select></label><textarea aria-label="Additional report details" maxLength={1000} onChange={(event) => setDetails(event.target.value)} placeholder="Add context for the administrators (optional)." rows={2} value={details} />{error && <small role="alert">{error}</small>}<div><button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="class-primary-button" disabled={submitting} type="submit">{submitting ? 'Sending…' : 'Submit report'}<Send size={12} /></button></div></form>;
}

function PhotoCard({ photo, currentUserId, onOpen }) {
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  return (
    <article className="gallery-photo-card">
      <button aria-label={`View ${photo.title}`} className="gallery-photo-view" onClick={() => onOpen(photo)} type="button"><img alt={photo.caption || photo.title} loading="lazy" src={photo.fileUrl} /><span><ImagePlus size={17} />View photo</span></button>
      <div className="gallery-photo-copy"><div><h3>{photo.title}</h3><span>{photo.uploader} · {new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(photo.createdAt))}</span></div>{photo.caption && <p>{photo.caption}</p>}
        {photo.uploaderId !== currentUserId && <div className="gallery-report-area">{reported ? <span className="report-sent-label">Report sent to admins</span> : <button className="report-content-button" onClick={() => setReportOpen((value) => !value)} type="button">{reportOpen ? 'Close report' : 'Report photo'}</button>}{reportOpen && <PhotoReportForm onCancel={() => setReportOpen(false)} onReported={() => { setReported(true); setReportOpen(false); }} photo={photo} />}</div>}
      </div>
    </article>
  );
}

export default function GalleryPage() {
  const { user } = useAuth();
  const [photos, setPhotos] = useState([]);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    getGalleryPhotos(controller.signal)
      .then(setPhotos)
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load class photos.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refreshKey]);

  function chooseFile(event) {
    setFile(event.target.files?.[0] || null);
    setFieldErrors((current) => ({ ...current, photo: '' }));
    setFormError('');
  }

  async function submitPhoto(event) {
    event.preventDefault();
    const errors = {};
    const extension = file?.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (title.trim().length < 2 || title.trim().length > 120) errors.title = 'Enter a title between 2 and 120 characters.';
    if (caption.trim().length > 500) errors.caption = 'Keep the caption under 500 characters.';
    if (!file) errors.photo = 'Choose a photo to upload.';
    else if (!allowedPhotoExtensions.has(extension)) errors.photo = 'Choose a JPEG, PNG, GIF, or WebP image.';
    else if (file.size > maximumPhotoSize) errors.photo = 'The maximum photo size is 20 MB.';
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }
    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('caption', caption.trim());
    formData.append('photo', file);
    setUploading(true);
    setFormError('');
    setFieldErrors({});
    try {
      const photo = await uploadGalleryPhoto(formData);
      setPhotos((current) => [photo, ...current]);
      setTitle('');
      setCaption('');
      setFile(null);
      setFormOpen(false);
      setNotice('Photo shared with your class.');
    } catch (error) {
      setFieldErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not upload the photo.'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="class-module-page gallery-page">
      <header className="class-module-heading"><div><div className="page-eyebrow"><span /> MOMENTS THAT CONNECT US</div><h1>Class gallery</h1><p>Share campus moments, class celebrations, and memories made together.</p></div><button className="class-primary-button" onClick={() => { setFormOpen((value) => !value); setNotice(''); }} type="button"><UploadCloud size={16} />Share a photo</button></header>
      <section className="class-module-banner gallery-banner"><span className="class-banner-icon"><Camera size={21} /></span><div><span className="class-eyebrow">YOUR CLASS, IN PICTURES</span><h2>Good moments are better shared.</h2><p>Photos are visible to signed-in classmates. Report anything that should be reviewed.</p></div><ImagePlus className="class-banner-watermark" size={112} strokeWidth={1} /></section>
      {formOpen && <section className="class-form-panel gallery-upload-panel"><header className="class-form-heading"><div><span className="class-eyebrow">CONTRIBUTE TO THE ALBUM</span><h2>Share a class photo</h2><p>JPEG, PNG, GIF, or WebP · maximum 20 MB.</p></div><button aria-label="Close photo form" className="class-icon-button" onClick={() => setFormOpen(false)} type="button"><X size={16} /></button></header><form className="class-form" noValidate onSubmit={submitPhoto}>{formError && <p className="class-form-error" role="alert">{formError}</p>}<div className="class-form-grid"><label className={`class-field${fieldErrors.title ? ' invalid' : ''}`}><span>Photo title</span><input maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Project showcase day" value={title} />{fieldErrors.title && <small>{fieldErrors.title}</small>}</label><label className={`class-field${fieldErrors.caption ? ' invalid' : ''}`}><span>Caption (optional)</span><input maxLength={500} onChange={(event) => setCaption(event.target.value)} placeholder="Add a little context" value={caption} />{fieldErrors.caption && <small>{fieldErrors.caption}</small>}</label><label className={`class-field class-field-wide${fieldErrors.photo ? ' invalid' : ''}`}><span>Image file</span><input accept=".jpg,.jpeg,.png,.gif,.webp" onChange={chooseFile} type="file" />{file && <small className="selected-photo-name">{file.name} · {(file.size / (1024 * 1024)).toFixed(1)} MB</small>}{fieldErrors.photo && <small>{fieldErrors.photo}</small>}</label></div><div className="class-form-actions"><button className="class-secondary-button" onClick={() => setFormOpen(false)} type="button">Cancel</button><button className="class-primary-button" disabled={uploading} type="submit">{uploading ? 'Uploading…' : 'Share photo'}<UploadCloud size={14} /></button></div></form></section>}
      {notice && <div className="class-alert" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice('')} type="button"><X size={14} /></button></div>}
      <div className="class-section-heading"><div><span className="class-eyebrow">SHARED BY IT-C</span><h2>Class moments</h2></div><span className="announcement-total">{photos.length} photos</span></div>
      {loadError ? <div className="class-empty-state error-state"><span><X size={20} /></span><h2>Photos didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div> : loading ? <div className="class-loading-state"><LoaderCircle className="spin-icon" size={21} />Loading class photos…</div> : photos.length ? <div className="gallery-grid">{photos.map((photo) => <PhotoCard currentUserId={user?.id} key={photo.id} onOpen={setSelectedPhoto} photo={photo} />)}</div> : <div className="class-empty-state"><span><Camera size={20} /></span><h2>No class photos yet</h2><p>Share a moment from class to start the gallery.</p><button className="class-primary-button" onClick={() => setFormOpen(true)} type="button"><Plus size={14} />Share the first photo</button></div>}
      {selectedPhoto && <div aria-label={selectedPhoto.title} aria-modal="true" className="gallery-lightbox" onClick={() => setSelectedPhoto(null)} role="dialog"><button aria-label="Close photo" className="gallery-lightbox-close" onClick={() => setSelectedPhoto(null)} type="button"><X size={19} /></button><img alt={selectedPhoto.caption || selectedPhoto.title} onClick={(event) => event.stopPropagation()} src={selectedPhoto.fileUrl} /><div className="gallery-lightbox-caption"><strong>{selectedPhoto.title}</strong><span>{selectedPhoto.caption}</span></div></div>}
      <footer className="dashboard-footer"><span>IT-C Crew <i>·</i> Class gallery</span><span>Keep the moments that bring us together.</span></footer>
    </div>
  );
}
