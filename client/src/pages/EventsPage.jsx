import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  createEvent,
  createEventPoll,
  deleteEvent,
  getEventPolls,
  getEvents,
  setEventRegistration,
  updateEvent,
  voteInEventPoll,
} from '../services/api.js';

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function formatEventDate(value) {
  const date = new Date(value);
  return {
    day: new Intl.DateTimeFormat('en', { day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat('en', { month: 'short' }).format(date).toUpperCase(),
    dateTime: new Intl.DateTimeFormat('en', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date),
  };
}

function getEventDefaultDate() {
  const date = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function localDateAndTime(value) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  const local = date.toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

function EventForm({ event: eventRecord, onCancel, onSaved }) {
  const initialDateTime = eventRecord ? localDateAndTime(eventRecord.startsAt) : null;
  const [form, setForm] = useState({
    title: eventRecord?.title || '',
    date: initialDateTime?.date || getEventDefaultDate(),
    time: initialDateTime?.time || '15:00',
    venue: eventRecord?.venue || '',
    description: eventRecord?.description || '',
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
    if (!form.date || !form.time || Number.isNaN(Date.parse(`${form.date}T${form.time}`))) {
      nextErrors.startsAt = 'Choose a valid event date and time.';
    }
    if (form.venue.trim().length < 2 || form.venue.trim().length > 120) {
      nextErrors.venue = 'Enter a venue between 2 and 120 characters.';
    }
    if (!form.description.trim() || form.description.trim().length > 2000) {
      nextErrors.description = 'Enter a description up to 2,000 characters.';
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
        startsAt: new Date(`${form.date}T${form.time}`).toISOString(),
        venue: form.venue.trim(),
        description: form.description.trim(),
      };
      const saved = eventRecord
        ? await updateEvent(eventRecord.id, details)
        : await createEvent(details);
      onSaved(saved);
    } catch (error) {
      setErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not create the class event. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="class-form-panel" aria-labelledby="create-event-title">
      <header className="class-form-heading">
        <div><span className="class-eyebrow">ADMIN · CLASS CALENDAR</span><h2 id="create-event-title">{eventRecord ? 'Edit class event' : 'Create a class event'}</h2><p>Give everyone the date, time, place, and details.</p></div>
        <button aria-label="Close event form" className="class-icon-button" onClick={onCancel} type="button"><X size={17} /></button>
      </header>
      <form className="class-form" noValidate onSubmit={handleSubmit}>
        {formError && <p className="class-form-error" role="alert">{formError}</p>}
        <div className="class-form-grid">
          <label className={`class-field${errors.title ? ' invalid' : ''}`}><span>Event name</span><input maxLength={120} name="title" onChange={updateField} placeholder="e.g. Peer study circle" value={form.title} />{errors.title && <small>{errors.title}</small>}</label>
          <label className={`class-field${errors.venue ? ' invalid' : ''}`}><span>Venue</span><input maxLength={120} name="venue" onChange={updateField} placeholder="e.g. Seminar Hall" value={form.venue} />{errors.venue && <small>{errors.venue}</small>}</label>
          <label className={`class-field${errors.startsAt ? ' invalid' : ''}`}><span>Date</span><input name="date" onChange={updateField} type="date" value={form.date} />{errors.startsAt && <small>{errors.startsAt}</small>}</label>
          <label className="class-field"><span>Start time</span><input name="time" onChange={updateField} type="time" value={form.time} /></label>
          <label className={`class-field class-field-wide${errors.description ? ' invalid' : ''}`}><span>Description</span><textarea maxLength={2000} name="description" onChange={updateField} placeholder="What should classmates know before they join?" rows={3} value={form.description} />{errors.description && <small>{errors.description}</small>}</label>
        </div>
        <div className="class-form-actions"><button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="class-primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : eventRecord ? 'Save changes' : 'Publish event'}{eventRecord ? <Check size={15} /> : <Plus size={15} />}</button></div>
      </form>
    </section>
  );
}

function PollForm({ onCancel, onCreated }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    const trimmedOptions = options.map((option) => option.trim());
    if (question.trim().length < 5 || question.trim().length > 240) {
      nextErrors.question = 'Enter a question between 5 and 240 characters.';
    }
    if (trimmedOptions.length < 2 || trimmedOptions.some((option) => !option || option.length > 80)) {
      nextErrors.options = 'Provide 2 to 6 choices, each 1 to 80 characters.';
    } else if (new Set(trimmedOptions.map((option) => option.toLocaleLowerCase())).size !== trimmedOptions.length) {
      nextErrors.options = 'Poll choices must be unique.';
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    setFormError('');
    setErrors({});
    try {
      const poll = await createEventPoll({ question: question.trim(), options: trimmedOptions });
      onCreated(poll);
    } catch (error) {
      setErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not publish the poll. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="class-form-panel poll-form-panel" aria-labelledby="create-poll-title">
      <header className="class-form-heading">
        <div><span className="class-eyebrow">ADMIN · CLASS VOTE</span><h2 id="create-poll-title">Create a class poll</h2><p>Ask a quick question and let classmates vote.</p></div>
        <button aria-label="Close poll form" className="class-icon-button" onClick={onCancel} type="button"><X size={17} /></button>
      </header>
      <form className="class-form" noValidate onSubmit={handleSubmit}>
        {formError && <p className="class-form-error" role="alert">{formError}</p>}
        <label className={`class-field${errors.question ? ' invalid' : ''}`}><span>Question</span><input maxLength={240} onChange={(event) => { setQuestion(event.target.value); setErrors((current) => ({ ...current, question: '' })); }} placeholder="e.g. Which day works best for the class meetup?" value={question} />{errors.question && <small>{errors.question}</small>}</label>
        <div className="poll-choice-fields"><span className="poll-choice-label">Answer choices</span>{options.map((option, index) => <div className="poll-choice-input-row" key={`poll-choice-${index}`}><input aria-label={`Choice ${index + 1}`} maxLength={80} onChange={(event) => { setOptions((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item)); setErrors((current) => ({ ...current, options: '' })); }} placeholder={`Choice ${index + 1}`} value={option} />{options.length > 2 && <button aria-label={`Remove choice ${index + 1}`} className="class-icon-button" onClick={() => setOptions((current) => current.filter((_item, itemIndex) => itemIndex !== index))} type="button"><X size={14} /></button>}</div>)}{errors.options && <small className="class-field-error">{errors.options}</small>}{options.length < 6 && <button className="add-poll-choice" onClick={() => setOptions((current) => [...current, ''])} type="button"><Plus size={13} />Add a choice</button>}</div>
        <div className="class-form-actions"><button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="class-primary-button" disabled={saving} type="submit">{saving ? 'Publishing…' : 'Publish poll'}<Send size={14} /></button></div>
      </form>
    </section>
  );
}

function EventCard({ event, busy, isAdmin, onRegister, onEdit, onDelete, isPast }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const date = formatEventDate(event.startsAt);
  return (
    <article className={`event-detail-card${isPast ? ' past-event' : ''}${isAdmin ? ' is-admin' : ''}`}>
      <div className="event-date-tile"><strong>{date.day}</strong><span>{date.month}</span></div>
      <div className="event-detail-copy">
        <div className="event-card-topline"><span className="class-eyebrow">{isPast ? 'PAST EVENT' : 'CLASS EVENT'}</span><span className="event-attendee-count"><Users size={13} />{event.registrationCount} registered</span></div>
        <h3>{event.title}</h3>
        <p>{event.description}</p>
        <div className="event-card-details"><span><CalendarDays size={13} />{date.dateTime}</span><span><MapPin size={13} />{event.venue}</span><span><Clock3 size={13} />Posted by {event.createdBy}</span></div>
      </div>
      {!isPast && <button
        aria-label={event.isRegistered ? `Cancel registration for ${event.title}` : `Register for ${event.title}`}
        aria-pressed={event.isRegistered}
        className={`event-register-button${event.isRegistered ? ' registered' : ''}`}
        disabled={busy}
        onClick={() => onRegister(event)}
        title={event.isRegistered ? 'Cancel registration' : 'Register for this event'}
        type="button"
      >
        {busy ? <LoaderCircle className="spin-icon" size={15} /> : event.isRegistered ? <><Check size={15} />Going</> : 'Register'}
      </button>}
      {isAdmin && <div className="event-admin-actions">{confirmDelete ? <><button className="admin-danger-button" onClick={() => onDelete(event)} type="button">Confirm remove</button><button aria-label="Cancel removal" className="class-icon-button" onClick={() => setConfirmDelete(false)} type="button"><X size={14} /></button></> : <><button aria-label={`Edit ${event.title}`} className="admin-icon-action" onClick={() => onEdit(event)} title="Edit event" type="button"><Pencil size={14} /></button><button aria-label={`Remove ${event.title}`} className="admin-icon-action reject" onClick={() => setConfirmDelete(true)} title="Remove event" type="button"><Trash2 size={14} /></button></>}</div>}
    </article>
  );
}

function PollCard({ poll, busy, onVote }) {
  const [selectedOption, setSelectedOption] = useState('');
  const hasVoted = Boolean(poll.votedOptionId);

  return (
    <article className="class-poll-card">
      <header className="poll-card-heading"><div><span className="class-eyebrow">CLASS POLL</span><h3>{poll.question}</h3></div><span className="poll-vote-count"><Users size={13} />{poll.totalVotes} votes</span></header>
      <div className="poll-options" role="radiogroup" aria-label={poll.question}>
        {poll.options.map((option) => (
          <button
            aria-checked={selectedOption === option.id || poll.votedOptionId === option.id}
            className={`poll-option${selectedOption === option.id ? ' selected' : ''}${poll.votedOptionId === option.id ? ' voted' : ''}`}
            disabled={hasVoted || busy}
            key={option.id}
            onClick={() => setSelectedOption(option.id)}
            role="radio"
            type="button"
          >
            <span className="poll-option-label"><i />{option.label}</span>
            <span className="poll-option-results"><i style={{ width: `${option.percentage}%` }} /><strong>{option.percentage}%</strong><small>{option.votes}</small></span>
          </button>
        ))}
      </div>
      <footer className="poll-card-footer"><span>{hasVoted ? 'Your vote is included in the results.' : 'Vote once to share your choice.'}</span>{!hasVoted && <button className="class-primary-button" disabled={!selectedOption || busy} onClick={() => onVote(poll, selectedOption)} type="button">{busy ? 'Submitting…' : 'Cast vote'}<Send size={13} /></button>}</footer>
    </article>
  );
}

export default function EventsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [events, setEvents] = useState([]);
  const [polls, setPolls] = useState([]);
  const [status, setStatus] = useState('upcoming');
  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [pollFormOpen, setPollFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyEventId, setBusyEventId] = useState(null);
  const [busyPollId, setBusyPollId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    Promise.all([
      getEvents(status, controller.signal),
      getEventPolls(controller.signal),
    ])
      .then(([nextEvents, nextPolls]) => {
        setEvents(nextEvents);
        setPolls(nextPolls);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load events and polls. Please try again.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [status, refreshKey]);

  async function toggleRegistration(event) {
    setBusyEventId(event.id);
    setActionError('');
    try {
      const updated = await setEventRegistration(event.id, !event.isRegistered);
      setEvents((current) => current.map((item) => item.id === event.id ? updated : item));
      setNotice(updated.isRegistered ? 'You are registered for this event.' : 'Your event registration was cancelled.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not update your event registration.'));
    } finally {
      setBusyEventId(null);
    }
  }

  async function handleVote(poll, optionId) {
    setBusyPollId(poll.id);
    setActionError('');
    try {
      const updated = await voteInEventPoll(poll.id, optionId);
      setPolls((current) => current.map((item) => item.id === poll.id ? updated : item));
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not submit your vote.'));
    } finally {
      setBusyPollId(null);
    }
  }

  function handleEventSaved(eventRecord) {
    setEventFormOpen(false);
    const wasEditing = Boolean(editingEvent);
    setEditingEvent(null);
    if (!wasEditing) setStatus('upcoming');
    setEvents((current) => [eventRecord, ...current.filter((item) => item.id !== eventRecord.id)]);
    setNotice(wasEditing ? 'Event changes saved.' : 'Class event published.');
    setRefreshKey((current) => current + 1);
  }

  async function removeEvent(eventRecord) {
    setActionError('');
    try {
      await deleteEvent(eventRecord.id);
      setEvents((current) => current.filter((item) => item.id !== eventRecord.id));
      setNotice('Class event removed.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not remove this event.'));
    }
  }

  function handlePollCreated(poll) {
    setPollFormOpen(false);
    setPolls((current) => [poll, ...current]);
    setNotice('Class poll published.');
  }

  const isPast = status === 'past';
  const isEmpty = !loading && !loadError && events.length === 0;

  return (
    <div className="class-module-page events-page">
      <header className="class-module-heading">
        <div><div className="page-eyebrow"><span /> MAKE CLASS HAPPEN</div><h1>Events <span>&amp; polls</span></h1><p>Find your next class activity, join in, and have a say in the plans.</p></div>
        {isAdmin && <div className="class-heading-actions"><button className="class-secondary-button" onClick={() => { setPollFormOpen((value) => !value); setEventFormOpen(false); setEditingEvent(null); setNotice(''); }} type="button"><Plus size={15} />Create poll</button><button className="class-primary-button" onClick={() => { setEditingEvent(null); setEventFormOpen((value) => !value); setPollFormOpen(false); setNotice(''); }} type="button"><Plus size={15} />Create event</button></div>}
      </header>

      <section className="class-module-banner events-banner">
        <span className="class-banner-icon"><CalendarDays size={22} /></span>
        <div><span className="class-eyebrow">YOUR CLASS, OFF THE TIMETABLE</span><h2>Make room for something memorable.</h2><p>Register for a class event or cast your vote in a community poll.</p></div>
        <Users className="class-banner-watermark" size={112} strokeWidth={1} />
      </section>

      {(eventFormOpen || editingEvent) && isAdmin && <EventForm event={editingEvent} onCancel={() => { setEventFormOpen(false); setEditingEvent(null); }} onSaved={handleEventSaved} />}
      {pollFormOpen && isAdmin && <PollForm onCancel={() => setPollFormOpen(false)} onCreated={handlePollCreated} />}

      {(actionError || notice) && <div className={`class-alert${actionError ? ' error' : ''}`} role={actionError ? 'alert' : 'status'}>{actionError || notice}<button aria-label="Dismiss message" onClick={() => { setActionError(''); setNotice(''); }} type="button"><X size={14} /></button></div>}

      <div className="events-content-grid">
        <section className="events-list-section" aria-labelledby="class-events-title">
          <div className="class-section-heading">
            <div><span className="class-eyebrow">{isPast ? 'MEMORIES FROM YOUR CLASS' : 'SAVE YOUR SPOT'}</span><h2 id="class-events-title">{isPast ? 'Past events' : 'Upcoming events'}</h2></div>
            <div className="class-tabs event-status-tabs" aria-label="Event date range">
              <button aria-pressed={!isPast} className={!isPast ? 'active' : ''} onClick={() => setStatus('upcoming')} type="button">Upcoming</button>
              <button aria-pressed={isPast} className={isPast ? 'active' : ''} onClick={() => setStatus('past')} type="button">Past</button>
            </div>
          </div>
          {loadError ? (
            <div className="class-empty-state error-state"><span><AlertCircle size={21} /></span><h2>Events didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div>
          ) : loading ? (
            <div className="class-loading-state"><LoaderCircle className="spin-icon" size={22} />Loading class events…</div>
          ) : isEmpty ? (
            <div className="class-empty-state compact"><span><CalendarDays size={20} /></span><h2>{isPast ? 'No past events yet' : 'Nothing on the calendar yet'}</h2><p>{isPast ? 'Past class events will stay available here.' : 'Class events will show up here when they are announced.'}</p>{isAdmin && !isPast && <button className="class-primary-button" onClick={() => setEventFormOpen(true)} type="button"><Plus size={14} />Create the first event</button>}</div>
          ) : (
            <div className="event-detail-list">{events.map((event) => <EventCard event={event} busy={busyEventId === event.id} isAdmin={isAdmin} isPast={isPast} key={event.id} onDelete={removeEvent} onEdit={(item) => { setEditingEvent(item); setEventFormOpen(false); }} onRegister={toggleRegistration} />)}</div>
          )}
        </section>

        <section className="class-polls-section" aria-labelledby="class-polls-title">
          <div className="class-section-heading"><div><span className="class-eyebrow">YOUR VOICE COUNTS</span><h2 id="class-polls-title">Class polls</h2></div><span className="poll-live-label"><i />LIVE RESULTS</span></div>
          {loadError ? <div className="class-empty-state compact error-state"><span><AlertCircle size={20} /></span><h2>Polls didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div> : loading && !polls.length ? <div className="class-loading-state"><LoaderCircle className="spin-icon" size={20} />Loading polls…</div> : polls.length ? (
            <div className="class-poll-list">{polls.map((poll) => <PollCard busy={busyPollId === poll.id} key={poll.id} onVote={handleVote} poll={poll} />)}</div>
          ) : (
            <div className="class-empty-state compact poll-empty"><span><CheckCircle2 size={20} /></span><h2>No class polls yet</h2><p>When there is a class decision to make, polls will appear here.</p>{isAdmin && <button className="class-secondary-button" onClick={() => setPollFormOpen(true)} type="button"><Plus size={14} />Create a poll</button>}</div>
          )}
          <p className="class-module-footnote"><CheckCircle2 size={13} />One vote per student for each poll.</p>
        </section>
      </div>
    </div>
  );
}
