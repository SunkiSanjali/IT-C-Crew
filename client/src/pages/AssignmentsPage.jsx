import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  createAssignment,
  deleteAssignment,
  getAssignmentSubjects,
  getAssignments,
  setAssignmentCompletion,
  updateAssignment,
} from '../services/api.js';

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function getLocalDateTime(daysFromNow = 7) {
  const date = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function getLocalDateTimeValue(value) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function formatDeadline(value) {
  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function deadlineStatus(value) {
  const remaining = Date.parse(value) - Date.now();
  if (remaining < 0) return { label: 'Overdue', tone: 'overdue' };
  if (remaining < 24 * 60 * 60 * 1000) return { label: 'Due within 24 hours', tone: 'urgent' };
  if (remaining < 3 * 24 * 60 * 60 * 1000) {
    return { label: `Due in ${Math.ceil(remaining / (24 * 60 * 60 * 1000))} days`, tone: 'soon' };
  }
  return { label: 'On track', tone: 'normal' };
}

function AssignmentForm({ assignment, onCancel, onSaved, subjects }) {
  const [form, setForm] = useState({
    title: assignment?.title || '',
    subject: assignment?.subject || '',
    description: assignment?.description || '',
    deadlineAt: assignment ? getLocalDateTimeValue(assignment.deadlineAt) : getLocalDateTime(),
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: '' }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (form.title.trim().length < 3 || form.title.trim().length > 120) {
      nextErrors.title = 'Enter a title between 3 and 120 characters.';
    }
    if (form.subject.trim().length < 2 || form.subject.trim().length > 80) {
      nextErrors.subject = 'Enter a subject between 2 and 80 characters.';
    }
    if (!form.description.trim() || form.description.trim().length > 2000) {
      nextErrors.description = 'Enter a description up to 2,000 characters.';
    }
    if (!form.deadlineAt || Number.isNaN(Date.parse(form.deadlineAt))) {
      nextErrors.deadlineAt = 'Choose a valid deadline.';
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    setFormError('');
    setErrors({});
    try {
      const details = {
        title: form.title.trim(),
        subject: form.subject.trim(),
        description: form.description.trim(),
        deadlineAt: new Date(form.deadlineAt).toISOString(),
      };
      const saved = assignment
        ? await updateAssignment(assignment.id, details)
        : await createAssignment(details);
      onSaved(saved);
    } catch (error) {
      setErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not create the assignment. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="class-form-panel" aria-labelledby="create-assignment-title">
      <header className="class-form-heading">
        <div><span className="class-eyebrow">ADMIN · CLASS WORK</span><h2 id="create-assignment-title">{assignment ? 'Edit assignment' : 'Create an assignment'}</h2><p>Share the details and deadline with your class.</p></div>
        <button aria-label="Close assignment form" className="class-icon-button" onClick={onCancel} type="button"><X size={17} /></button>
      </header>
      <form className="class-form" noValidate onSubmit={handleSubmit}>
        {formError && <p className="class-form-error" role="alert">{formError}</p>}
        <div className="class-form-grid">
          <label className={`class-field${errors.title ? ' invalid' : ''}`}>
            <span>Assignment title</span>
            <input maxLength={120} name="title" onChange={updateField} placeholder="e.g. Database normalization worksheet" value={form.title} />
            {errors.title && <small>{errors.title}</small>}
          </label>
          <label className={`class-field${errors.subject ? ' invalid' : ''}`}>
            <span>Subject</span>
            <input list="assignment-subject-options" maxLength={80} name="subject" onChange={updateField} placeholder="Choose or enter a subject" value={form.subject} />
            <datalist id="assignment-subject-options">{subjects.map((subject) => <option key={subject} value={subject} />)}</datalist>
            {errors.subject && <small>{errors.subject}</small>}
          </label>
          <label className={`class-field class-field-wide${errors.description ? ' invalid' : ''}`}>
            <span>Description</span>
            <textarea maxLength={2000} name="description" onChange={updateField} placeholder="Include instructions, submission details, or helpful links." rows={3} value={form.description} />
            {errors.description && <small>{errors.description}</small>}
          </label>
          <label className={`class-field${errors.deadlineAt ? ' invalid' : ''}`}>
            <span>Deadline</span>
            <input name="deadlineAt" onChange={updateField} type="datetime-local" value={form.deadlineAt} />
            {errors.deadlineAt && <small>{errors.deadlineAt}</small>}
          </label>
        </div>
        <div className="class-form-actions">
          <button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button>
          <button className="class-primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : assignment ? 'Save changes' : 'Publish assignment'}{assignment ? <Check size={15} /> : <Plus size={15} />}</button>
        </div>
      </form>
    </section>
  );
}

function AssignmentCard({ assignment, busy, isAdmin, onToggle, onEdit, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deadline = deadlineStatus(assignment.deadlineAt);
  const isComplete = assignment.isCompleted;

  return (
    <article className={`assignment-card${isComplete ? ' completed' : ''}${isAdmin ? ' is-admin' : ''}`}>
      <span className={`assignment-card-icon${isComplete ? ' done' : ''}`}>{isComplete ? <CheckCircle2 size={20} /> : <ClipboardCheck size={20} />}</span>
      <div className="assignment-card-main">
        <div className="assignment-card-meta"><span className="assignment-subject">{assignment.subject}</span><span className={`deadline-status ${isComplete ? 'normal' : deadline.tone}`}><i />{isComplete ? 'Completed' : deadline.label}</span></div>
        <h3>{assignment.title}</h3>
        <p>{assignment.description}</p>
        <div className="assignment-card-footer"><span><CalendarClock size={13} />{formatDeadline(assignment.deadlineAt)}</span><span><Clock3 size={13} />Posted by {assignment.createdBy}</span></div>
      </div>
      <button
        aria-label={isComplete ? `Mark ${assignment.title} incomplete` : `Mark ${assignment.title} complete`}
        className={`assignment-completion-button${isComplete ? ' is-complete' : ''}`}
        disabled={busy}
        onClick={() => onToggle(assignment)}
        type="button"
      >
        {busy ? <LoaderCircle className="spin-icon" size={16} /> : isComplete ? <RotateCcw size={15} /> : <Check size={16} />}
        <span>{isComplete ? 'Undo' : 'Mark complete'}</span>
      </button>
      {isAdmin && <div className="assignment-admin-actions">{confirmDelete ? <><button className="admin-danger-button" onClick={() => onDelete(assignment)} type="button">Confirm remove</button><button aria-label="Cancel removal" className="class-icon-button" onClick={() => setConfirmDelete(false)} type="button"><X size={14} /></button></> : <><button aria-label={`Edit ${assignment.title}`} className="admin-icon-action" onClick={() => onEdit(assignment)} title="Edit assignment" type="button"><Pencil size={14} /></button><button aria-label={`Remove ${assignment.title}`} className="admin-icon-action reject" onClick={() => setConfirmDelete(true)} title="Remove assignment" type="button"><Trash2 size={14} /></button></>}</div>}
    </article>
  );
}

export default function AssignmentsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [assignments, setAssignments] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState('');
  const [status, setStatus] = useState('upcoming');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    Promise.all([
      getAssignments({ status, subject }, controller.signal),
      getAssignmentSubjects(controller.signal),
    ])
      .then(([nextAssignments, nextSubjects]) => {
        setAssignments(nextAssignments);
        setSubjects(nextSubjects);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load assignments. Please try again.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [status, subject, refreshKey]);

  async function toggleCompletion(assignment) {
    setBusyId(assignment.id);
    setActionError('');
    try {
      await setAssignmentCompletion(assignment.id, !assignment.isCompleted);
      setAssignments((current) => current.filter((item) => item.id !== assignment.id));
      setNotice(assignment.isCompleted ? 'Assignment moved back to your upcoming list.' : 'Assignment marked complete.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not update your completion status.'));
    } finally {
      setBusyId(null);
    }
  }

  function handleSaved(assignment) {
    setFormOpen(false);
    setEditing(null);
    setSubject('');
    setStatus('upcoming');
    setNotice(editing ? 'Assignment changes saved.' : 'Assignment published for your class.');
    setRefreshKey((current) => current + 1);
    setAssignments((current) => [assignment, ...current.filter((item) => item.id !== assignment.id)]);
  }

  async function removeAssignment(assignment) {
    setActionError('');
    try {
      await deleteAssignment(assignment.id);
      setAssignments((current) => current.filter((item) => item.id !== assignment.id));
      setNotice('Assignment removed.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not remove this assignment.'));
    }
  }

  const isEmpty = !loading && !loadError && assignments.length === 0;

  return (
    <div className="class-module-page assignments-page">
      <header className="class-module-heading">
        <div><div className="page-eyebrow"><span /> STAY A STEP AHEAD</div><h1>Assignments</h1><p>Keep your class work in view and track what you have finished.</p></div>
        {isAdmin && <button className="class-primary-button" onClick={() => { setEditing(null); setFormOpen((value) => !value); setNotice(''); }} type="button"><Plus size={16} />Create assignment</button>}
      </header>

      <section className="class-module-banner assignment-banner">
        <span className="class-banner-icon"><ClipboardCheck size={22} /></span>
        <div><span className="class-eyebrow">YOUR ACADEMIC CHECKLIST</span><h2>One deadline at a time.</h2><p>Deadlines that are close or overdue are highlighted so you can plan your next step.</p></div>
        <CalendarClock className="class-banner-watermark" size={112} strokeWidth={1} />
      </section>

      {(formOpen || editing) && isAdmin && <AssignmentForm assignment={editing} onCancel={() => { setFormOpen(false); setEditing(null); }} onSaved={handleSaved} subjects={subjects} />}

      <div className="class-list-toolbar">
        <div className="class-tabs" aria-label="Assignment status">
          <button aria-pressed={status === 'upcoming'} className={status === 'upcoming' ? 'active' : ''} onClick={() => setStatus('upcoming')} type="button">Upcoming</button>
          <button aria-pressed={status === 'completed'} className={status === 'completed' ? 'active' : ''} onClick={() => setStatus('completed')} type="button">Completed</button>
        </div>
        <label className="class-filter-select"><span>Subject</span><select aria-label="Filter assignments by subject" onChange={(event) => setSubject(event.target.value)} value={subject}><option value="">All subjects</option>{subjects.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      </div>

      {(actionError || notice) && <div className={`class-alert${actionError ? ' error' : ''}`} role={actionError ? 'alert' : 'status'}>{actionError || notice}<button aria-label="Dismiss message" onClick={() => { setActionError(''); setNotice(''); }} type="button"><X size={14} /></button></div>}

      {loadError ? (
        <div className="class-empty-state error-state"><span><AlertCircle size={21} /></span><h2>Assignments didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div>
      ) : loading ? (
        <div className="class-loading-state"><LoaderCircle className="spin-icon" size={22} />Loading class assignments…</div>
      ) : isEmpty ? (
        <div className="class-empty-state"><span><ClipboardCheck size={21} /></span><h2>{status === 'completed' ? 'Nothing completed yet' : subject ? 'No assignments for this subject' : 'No upcoming assignments'}</h2><p>{status === 'completed' ? 'Mark an assignment complete when you finish it, and it will be saved here.' : 'New class assignments will appear here with their deadlines and instructions.'}</p>{isAdmin && status === 'upcoming' && <button className="class-primary-button" onClick={() => setFormOpen(true)} type="button"><Plus size={15} />Create the first assignment</button>}</div>
      ) : (
        <div className="assignment-list">
          {assignments.map((assignment) => <AssignmentCard assignment={assignment} busy={busyId === assignment.id} isAdmin={isAdmin} key={assignment.id} onDelete={removeAssignment} onEdit={(item) => { setEditing(item); setFormOpen(false); }} onToggle={toggleCompletion} />)}
        </div>
      )}
      <p className="class-module-footnote"><CheckCircle2 size={13} />Completion status is personal to your account.</p>
    </div>
  );
}
