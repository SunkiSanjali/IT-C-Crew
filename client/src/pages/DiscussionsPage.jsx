import { useEffect, useState } from 'react';
import { AlertCircle, BookOpen, Heart, MessageCircle, Plus, Send, Trash2, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';
import SkeletonRows from '../components/SkeletonRows.jsx';
import Toast from '../components/Toast.jsx';
import { createDiscussionPost, createDiscussionReply, deleteDiscussionPost, getDiscussionPosts, reportContent, setDiscussionReaction } from '../services/api.js';

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function timeLabel(value) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function ReportPostForm({ post, onCancel, onReported }) {
  const [reason, setReason] = useState('inappropriate');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await reportContent({ targetType: 'discussion_post', targetId: post.id, reason, details });
      onReported();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not submit this report.'));
    } finally {
      setSubmitting(false);
    }
  }
  return <form className="content-report-form" onSubmit={submit}><label><span>Reason</span><select onChange={(event) => setReason(event.target.value)} value={reason}><option value="inappropriate">Inappropriate content</option><option value="spam">Spam</option><option value="copyright">Copyright concern</option><option value="other">Other</option></select></label><textarea aria-label="Additional report details" maxLength={1000} onChange={(event) => setDetails(event.target.value)} placeholder="Add context for the administrators (optional)." rows={2} value={details} />{error && <small role="alert">{error}</small>}<div><button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="class-primary-button" disabled={submitting} type="submit">{submitting ? 'Sending…' : 'Submit report'}<Send size={12} /></button></div></form>;
}

function DiscussionCard({ post, currentUserId, isAdmin, onDelete, onReply, onReact }) {
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState('');
  const [replying, setReplying] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showReplies, setShowReplies] = useState(true);
  const [reacting, setReacting] = useState(false);

  async function toggleReaction() {
    setReacting(true);
    try {
      await onReact(post);
    } finally {
      setReacting(false);
    }
  }

  async function submitReply(event) {
    event.preventDefault();
    if (!reply.trim()) {
      setReplyError('Write a reply before sending.');
      return;
    }
    setReplying(true);
    setReplyError('');
    try {
      const saved = await createDiscussionReply(post.id, reply.trim());
      onReply(post.id, saved);
      setReply('');
    } catch (error) {
      setReplyError(getErrorMessage(error, 'Could not post your reply.'));
    } finally {
      setReplying(false);
    }
  }

  return <article className="discussion-card">
    <header className="discussion-card-header"><span className="discussion-avatar">{post.author.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span><div className="discussion-author"><strong>{post.author}</strong><time>{timeLabel(post.createdAt)}</time></div><span className="discussion-subject">{post.subject}</span>{isAdmin && <div className="discussion-admin-actions">{confirmDelete ? <><button className="admin-danger-button" onClick={() => onDelete(post)} type="button">Confirm remove</button><button className="class-icon-button" onClick={() => setConfirmDelete(false)} type="button"><X size={14} /></button></> : <button aria-label={`Remove ${post.title}`} className="admin-icon-action reject" onClick={() => setConfirmDelete(true)} title="Remove discussion" type="button"><Trash2 size={14} /></button>}</div>}</header>
    <div className="discussion-card-content"><h3>{post.title}</h3><p>{post.body}</p></div>
    <div className="discussion-card-tools"><button aria-label={`${post.isReacted ? 'Unlike' : 'Like'} discussion, ${post.reactionCount} reactions`} aria-pressed={Boolean(post.isReacted)} className={`discussion-react-button${post.isReacted ? ' reacted' : ''}`} disabled={reacting} onClick={toggleReaction} type="button"><Heart fill={post.isReacted ? 'currentColor' : 'none'} size={14} /><span>{post.isReacted ? 'Liked' : 'Like'}</span><b>{post.reactionCount}</b></button><button onClick={() => setShowReplies((value) => !value)} type="button"><MessageCircle size={14} />{post.replies.length} {post.replies.length === 1 ? 'reply' : 'replies'}<span>{showReplies ? 'Hide' : 'Show'}</span></button>{post.authorId !== currentUserId && (reported ? <span className="report-sent-label">Report sent</span> : <button className="report-content-button" onClick={() => setReportOpen((value) => !value)} type="button">{reportOpen ? 'Close report' : 'Report post'}</button>)}</div>
    {reportOpen && <ReportPostForm onCancel={() => setReportOpen(false)} onReported={() => { setReported(true); setReportOpen(false); }} post={post} />}
    {showReplies && <div className="discussion-replies">{post.replies.map((item) => <div className="discussion-reply" key={item.id}><span className="discussion-reply-avatar">{item.author.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><div><div className="discussion-reply-byline"><strong>{item.author}</strong><time>{timeLabel(item.createdAt)}</time></div><p>{item.body}</p></div></div>)}
      <form className="discussion-reply-form" onSubmit={submitReply}><input aria-label={`Reply to ${post.title}`} maxLength={2000} onChange={(event) => { setReply(event.target.value); setReplyError(''); }} placeholder="Add a helpful reply…" value={reply} /><button aria-label="Send reply" disabled={replying} type="submit"><Send size={15} /></button></form>{replyError && <small className="discussion-inline-error" role="alert">{replyError}</small>}
    </div>}
  </article>;
}

function NewDiscussionForm({ onCancel, onCreated }) {
  const [form, setForm] = useState({ title: '', subject: '', body: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (form.title.trim().length < 4 || form.title.trim().length > 160) nextErrors.title = 'Enter a title between 4 and 160 characters.';
    if (form.subject.trim().length < 2 || form.subject.trim().length > 80) nextErrors.subject = 'Enter a subject between 2 and 80 characters.';
    if (form.body.trim().length < 5 || form.body.trim().length > 4000) nextErrors.body = 'Enter a question or post between 5 and 4,000 characters.';
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const post = await createDiscussionPost({ title: form.title.trim(), subject: form.subject.trim(), body: form.body.trim() });
      onCreated(post);
    } catch (error) {
      setErrors(error.response?.data?.fields || {});
      setFormError(getErrorMessage(error, 'Could not publish this discussion.'));
    } finally {
      setSaving(false);
    }
  }
  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => ({ ...current, [event.target.name]: '' }));
    setFormError('');
  }
  return <section className="class-form-panel"><header className="class-form-heading"><div><span className="class-eyebrow">ASK THE COMMUNITY</span><h2>Start a discussion</h2><p>Share a question or idea. Clear details help classmates jump in.</p></div><button aria-label="Close discussion form" className="class-icon-button" onClick={onCancel} type="button"><X size={16} /></button></header><form className="class-form" noValidate onSubmit={submit}>{formError && <p className="class-form-error" role="alert">{formError}</p>}<div className="class-form-grid"><label className={`class-field${errors.title ? ' invalid' : ''}`}><span>Title</span><input maxLength={160} name="title" onChange={update} placeholder="What are you working through?" value={form.title} />{errors.title && <small>{errors.title}</small>}</label><label className={`class-field${errors.subject ? ' invalid' : ''}`}><span>Subject</span><input maxLength={80} name="subject" onChange={update} placeholder="e.g. Data Structures" value={form.subject} />{errors.subject && <small>{errors.subject}</small>}</label><label className={`class-field class-field-wide${errors.body ? ' invalid' : ''}`}><span>Details</span><textarea maxLength={4000} name="body" onChange={update} placeholder="Add the context, what you tried, or the ideas you'd like to discuss." rows={4} value={form.body} />{errors.body && <small>{errors.body}</small>}</label></div><div className="class-form-actions"><button className="class-secondary-button" onClick={onCancel} type="button">Cancel</button><button className="class-primary-button" disabled={saving} type="submit">{saving ? 'Publishing…' : 'Publish discussion'}<Send size={14} /></button></div></form></section>;
}

export default function DiscussionsPage() {
  const { user } = useAuth();
  const [posts, setPosts] = useState([]);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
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
    getDiscussionPosts({ q: debouncedQuery }, controller.signal).then(setPosts).catch((error) => {
      if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load discussions.'));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [debouncedQuery, refreshKey]);

  async function removePost(post) {
    setActionError('');
    try {
      await deleteDiscussionPost(post.id);
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setNotice('Discussion removed.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not remove this discussion.'));
    }
  }

  function addReply(postId, reply) {
    setPosts((current) => current.map((post) => post.id === postId ? { ...post, replies: [...post.replies, reply] } : post));
  }

  async function reactToPost(post) {
    setActionError('');
    try {
      const reaction = await setDiscussionReaction(post.id, !post.isReacted);
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, ...reaction } : item));
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not update your reaction.'));
    }
  }

  return <div className="class-module-page discussion-page">
    <header className="class-module-heading"><div><div className="page-eyebrow"><span /> BETTER TOGETHER</div><h1>Discussions</h1><p>Ask a question, share what you know, and move forward as a class.</p></div><button className="class-primary-button" onClick={() => { setFormOpen((value) => !value); setNotice(''); }} type="button"><Plus size={16} />Start a discussion</button></header>
    <section className="class-module-banner discussion-banner"><span className="class-banner-icon"><MessageCircle size={21} /></span><div><span className="class-eyebrow">A LITTLE HELP GOES A LONG WAY</span><h2>Curiosity is a team sport.</h2><p>Keep it kind, share the details, and help a classmate get unstuck.</p></div><BookOpen className="class-banner-watermark" size={112} strokeWidth={1} /></section>
    {formOpen && <NewDiscussionForm onCancel={() => setFormOpen(false)} onCreated={(post) => { setPosts((current) => [post, ...current]); setFormOpen(false); setNotice('Your discussion is live.'); }} />}
    <Toast message={actionError || notice} onDismiss={() => { setActionError(''); setNotice(''); }} tone={actionError ? 'error' : 'success'} />
    <section className="discussion-feed-section"><div className="class-section-heading"><div><span className="class-eyebrow">CLASS CONVERSATIONS</span><h2>Questions & ideas</h2></div><label className="discussion-search"><MessageCircle size={15} /><input aria-label="Search discussions" onChange={(event) => setQuery(event.target.value)} placeholder="Search title, subject or details" value={query} /></label></div>
      {loadError ? <div className="class-empty-state error-state"><span><AlertCircle size={20} /></span><h2>Discussions didn&apos;t load</h2><p>{loadError}</p><button className="class-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div> : loading ? <SkeletonRows className="discussion-skeleton" count={3} /> : posts.length ? <div className="discussion-feed">{posts.map((post) => <DiscussionCard currentUserId={user?.id} isAdmin={user?.role === 'admin'} key={post.id} onDelete={removePost} onReact={reactToPost} onReply={addReply} post={post} />)}</div> : <div className="class-empty-state"><span><MessageCircle size={20} /></span><h2>{debouncedQuery ? 'No matching discussions' : 'Start the conversation'}</h2><p>{debouncedQuery ? 'Try another search phrase or subject.' : 'Ask a class question or share an idea for everyone to discuss.'}</p>{!debouncedQuery && <button className="class-primary-button" onClick={() => setFormOpen(true)} type="button"><Plus size={14} />Start a discussion</button>}</div>}
    </section>
    <footer className="dashboard-footer"><span>IT-C Crew <i>·</i> Discussions</span><span>Ask generously. Answer kindly.</span></footer>
  </div>;
}
