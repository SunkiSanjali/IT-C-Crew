import { useEffect, useState } from 'react';
import { LoaderCircle, Search, Sparkles, UserRound, Users, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import { getClassmates, getMyProfile, updateMyProfile } from '../services/api.js';

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
}

function ClassmateCard({ classmate, isCurrentUser }) {
  return <article className={`classmate-card${isCurrentUser ? ' current-user' : ''}`}><div className="classmate-card-top"><span className="classmate-avatar">{initials(classmate.fullName)}</span>{isCurrentUser && <span className="classmate-you-badge">YOU</span>}</div><h3>{classmate.fullName}</h3><span className="classmate-roll-number">ROLL NO. {classmate.rollNumber}</span><p>{classmate.bio || (isCurrentUser ? 'Add a short introduction to help classmates get to know you.' : 'This classmate has not added an introduction yet.')}</p><div className="classmate-skills">{classmate.skills.length ? classmate.skills.map((skill) => <span key={skill}>{skill}</span>) : <span className="classmate-no-skills">Skills not added</span>}</div></article>;
}

export default function ClassmatesPage() {
  const { user } = useAuth();
  const [classmates, setClassmates] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [bio, setBio] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    Promise.all([getClassmates(debouncedQuery, controller.signal), getMyProfile(controller.signal)]).then(([nextClassmates, profile]) => {
      setClassmates(nextClassmates);
      setMyProfile(profile);
      setBio(profile?.bio || '');
      setSkillsText((profile?.skills || []).join(', '));
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load the class directory.'));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [debouncedQuery, refreshKey]);

  async function saveProfile(event) {
    event.preventDefault();
    const skills = skillsText.split(',').map((skill) => skill.trim()).filter(Boolean);
    const errors = {};
    if (bio.trim().length > 500) errors.bio = 'Keep your introduction under 500 characters.';
    if (skills.length > 12 || skills.some((skill) => skill.length < 2 || skill.length > 32) || new Set(skills.map((skill) => skill.toLocaleLowerCase())).size !== skills.length) {
      errors.skills = 'Add up to 12 unique skills. Each skill should be 2–32 characters.';
    }
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }
    setSaving(true);
    setFormError('');
    setFieldErrors({});
    try {
      const profile = await updateMyProfile({ bio: bio.trim(), skills });
      setMyProfile(profile);
      setClassmates((current) => current.map((classmate) => classmate.id === profile.id ? { ...classmate, bio: profile.bio, skills: profile.skills } : classmate));
      setEditOpen(false);
      setNotice('Your profile is up to date.');
    } catch (error) {
      setFieldErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not save your profile.'));
    } finally {
      setSaving(false);
    }
  }

  return <div className="class-module-page classmates-page">
    <header className="class-module-heading"><div><div className="page-eyebrow"><span /> THE PEOPLE BEHIND THE PROJECTS</div><h1>Classmates</h1><p>Meet the people in IT-C, learn what they are into, and find your next collaborator.</p></div><button className="class-secondary-button" onClick={() => { setEditOpen((value) => !value); setNotice(''); }} type="button"><UserRound size={15} />{editOpen ? 'Close profile' : 'Edit my profile'}</button></header>
    <section className="class-module-banner classmates-banner"><span className="class-banner-icon"><Users size={21} /></span><div><span className="class-eyebrow">ONE CLASS, MANY TALENTS</span><h2>Find the right people to learn with.</h2><p>Search by name, roll number, introduction, or skills.</p></div><Sparkles className="class-banner-watermark" size={112} strokeWidth={1} /></section>
    {editOpen && <section className="class-form-panel profile-edit-panel"><header className="class-form-heading"><div><span className="class-eyebrow">YOUR CLASSMATE PROFILE</span><h2>Share a little about yourself</h2><p>Your roll number and name come from your account. Add an introduction and skills.</p></div><button aria-label="Close profile editor" className="class-icon-button" onClick={() => setEditOpen(false)} type="button"><X size={16} /></button></header><form className="class-form" noValidate onSubmit={saveProfile}>{formError && <p className="class-form-error" role="alert">{formError}</p>}<div className="class-form-grid"><label className={`class-field class-field-wide${fieldErrors.bio ? ' invalid' : ''}`}><span>Introduction <small>({bio.length}/500)</small></span><textarea maxLength={500} onChange={(event) => { setBio(event.target.value); setFieldErrors((current) => ({ ...current, bio: '' })); }} placeholder="What are you learning, building, or interested in?" rows={3} value={bio} />{fieldErrors.bio && <small>{fieldErrors.bio}</small>}</label><label className={`class-field class-field-wide${fieldErrors.skills ? ' invalid' : ''}`}><span>Skills and interests</span><input onChange={(event) => { setSkillsText(event.target.value); setFieldErrors((current) => ({ ...current, skills: '' })); }} placeholder="JavaScript, UI design, public speaking" value={skillsText} /><small>Separate skills with commas. Add up to 12.</small>{fieldErrors.skills && <small>{fieldErrors.skills}</small>}</label></div><div className="class-form-actions"><button className="class-secondary-button" onClick={() => setEditOpen(false)} type="button">Cancel</button><button className="class-primary-button" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save profile'}</button></div></form></section>}
    {notice && <div className="class-alert" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice('')} type="button"><X size={14} /></button></div>}
    <div className="classmates-toolbar"><div><span className="class-eyebrow">YOUR IT-C NETWORK</span><h2>Class directory <span>{classmates.length}</span></h2></div><label className="classmates-search"><Search size={16} /><input aria-label="Search classmates" onChange={(event) => setQuery(event.target.value)} placeholder="Search name, roll number, or skills" value={query} />{query && <button aria-label="Clear search" onClick={() => setQuery('')} type="button"><X size={13} /></button>}</label></div>
    {loadError ? <div className="class-empty-state error-state"><span><X size={20} /></span><h2>Classmates didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div> : loading ? <div className="class-loading-state"><LoaderCircle className="spin-icon" size={21} />Loading class directory…</div> : classmates.length ? <div className="classmates-grid">{classmates.map((classmate) => <ClassmateCard classmate={classmate} isCurrentUser={classmate.id === (myProfile?.id || user?.id)} key={classmate.id} />)}</div> : <div className="class-empty-state"><span><Users size={20} /></span><h2>{debouncedQuery ? 'No classmates found' : 'No classmates to display'}</h2><p>{debouncedQuery ? 'Try another search term.' : 'Approved student accounts appear here.'}</p></div>}
    <footer className="dashboard-footer"><span>IT-C Crew <i>·</i> Classmates</span><span>Great things happen when we learn together.</span></footer>
  </div>;
}
