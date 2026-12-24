import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileImage,
  FileText,
  LoaderCircle,
  MessageCircle,
  Megaphone,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  deleteAdminContent,
  deleteAnnouncement,
  getAdminContent,
  getAdminReports,
  getAdminSummary,
  getAdminUsers,
  reviewAdminReport,
  setUserApproval,
} from '../services/api.js';

const tabs = [
  { id: 'overview', label: 'Overview', icon: Shield },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'content', label: 'Content', icon: FileText },
  { id: 'reports', label: 'Reports', icon: AlertTriangle },
];

function formatDate(value) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
}

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || fallback;
}

function SummaryCard({ label, value, icon: Icon, tone }) {
  return <article className="admin-summary-card"><span className={`admin-summary-icon ${tone}`}><Icon size={18} /></span><span>{label}</span><strong>{value ?? 0}</strong></article>;
}

function StudentRow({ student, busy, onApproval }) {
  return (
    <article className="admin-student-row">
      <span className="admin-student-avatar">{student.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
      <div className="admin-student-main"><strong>{student.fullName}</strong><span>{student.email} · {student.rollNumber}</span></div>
      <span className={`approval-badge ${student.approvalStatus}`}>{student.approvalStatus}</span>
      <span className="admin-student-date">{formatDate(student.registeredAt)}</span>
      {student.role === 'student' && <div className="admin-row-actions">
        {student.approvalStatus !== 'approved' && <button aria-label={`Approve ${student.fullName}`} className="admin-icon-action approve" disabled={busy} onClick={() => onApproval(student, 'approved')} title="Approve registration" type="button"><Check size={15} /></button>}
        {student.approvalStatus !== 'rejected' && <button aria-label={`Reject ${student.fullName}`} className="admin-icon-action reject" disabled={busy} onClick={() => onApproval(student, 'rejected')} title="Reject registration" type="button"><X size={15} /></button>}
      </div>}
    </article>
  );
}

function ContentSection({ title, icon: Icon, items, itemLabel, onRemove, emptyLabel }) {
  return (
    <section className="admin-content-section">
      <header><span><Icon size={15} />{title}</span><small>{items.length}</small></header>
      {items.length ? <div className="admin-content-items">{items.map((item) => (
        <div className="admin-content-row" key={item.id}>
          <div><strong>{item.title || item.question}</strong><span>{itemLabel(item)}</span></div>
          <button aria-label={`Remove ${item.title || item.question}`} className="admin-icon-action reject" onClick={() => onRemove(item)} title="Remove content" type="button"><Trash2 size={14} /></button>
        </div>
      ))}</div> : <p className="admin-content-empty">{emptyLabel}</p>}
    </section>
  );
}

function ReportCard({ report, busy, confirming, onReview, onConfirmRemove, onCancelRemove }) {
  const isPhoto = report.targetType === 'gallery_photo';
  return (
    <article className="admin-report-card">
      <span className={`report-target-icon ${isPhoto ? 'photo' : 'post'}`}>{isPhoto ? <FileImage size={17} /> : <MessageCircle size={17} />}</span>
      <div className="admin-report-main">
        <div className="admin-report-meta"><span>{isPhoto ? 'PHOTO' : 'DISCUSSION POST'}</span><time>{formatDate(report.createdAt)}</time></div>
        <h3>{report.contentTitle || 'Content no longer available'}</h3>
        <p>Reported by <strong>{report.reporter}</strong> · {report.contentAuthor ? `Posted by ${report.contentAuthor} · ` : ''}{report.reason.replace('_', ' ')}</p>
        {report.details && <blockquote>{report.details}</blockquote>}
      </div>
      <div className="admin-report-actions">
        {confirming ? <>
          <button className="admin-danger-button" disabled={busy} onClick={() => onConfirmRemove(report)} type="button">{busy ? 'Removing…' : 'Confirm remove'}</button>
          <button className="admin-secondary-button" onClick={onCancelRemove} type="button">Cancel</button>
        </> : <>
          <button className="admin-secondary-button" disabled={busy} onClick={() => onReview(report, 'dismissed')} type="button">Dismiss</button>
          <button className="admin-danger-button" disabled={busy} onClick={() => onReview(report, 'removed', true)} type="button">Remove content</button>
        </>}
      </div>
    </article>
  );
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [summary, setSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [content, setContent] = useState(null);
  const [reports, setReports] = useState([]);
  const [userStatus, setUserStatus] = useState('all');
  const [reportStatus, setReportStatus] = useState('open');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [confirmingReportId, setConfirmingReportId] = useState(null);
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    Promise.all([
      getAdminSummary(controller.signal),
      getAdminUsers({ status: userStatus, q: debouncedQuery }, controller.signal),
      getAdminContent(controller.signal),
      getAdminReports(reportStatus, controller.signal),
    ])
      .then(([nextSummary, nextUsers, nextContent, nextReports]) => {
        setSummary(nextSummary);
        setUsers(nextUsers);
        setContent(nextContent);
        setReports(nextReports);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error, 'Could not load the admin workspace.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [userStatus, debouncedQuery, reportStatus, refreshKey]);

  async function handleApproval(student, status) {
    setBusyKey(`user-${student.id}`);
    setActionError('');
    try {
      const updated = await setUserApproval(student.id, status);
      setUsers((current) => userStatus !== 'all' && updated.approvalStatus !== userStatus
        ? current.filter((item) => item.id !== student.id)
        : current.map((item) => item.id === student.id ? updated : item));
      setSummary((current) => current ? {
        ...current,
        pendingRegistrations: Math.max(0, current.pendingRegistrations + (student.approvalStatus === 'pending' ? -1 : 0)),
        activeStudents: Math.max(0, current.activeStudents + (status === 'approved' && student.approvalStatus !== 'approved' ? 1 : status === 'rejected' && student.approvalStatus === 'approved' ? -1 : 0)),
      } : current);
      setNotice(`${student.fullName}'s registration was ${status}.`);
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not update this registration.'));
    } finally {
      setBusyKey('');
    }
  }

  async function reviewReport(report, decision, askConfirmation = false) {
    if (askConfirmation) {
      setConfirmingReportId(report.id);
      return;
    }
    setBusyKey(`report-${report.id}`);
    setActionError('');
    try {
      await reviewAdminReport(report.id, decision);
      setReports((current) => current.filter((item) => item.id !== report.id));
      setSummary((current) => current ? { ...current, openReports: Math.max(0, current.openReports - 1) } : current);
      setConfirmingReportId(null);
      setNotice(decision === 'removed' ? 'Reported content removed.' : 'Report dismissed.');
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not review this report.'));
    } finally {
      setBusyKey('');
    }
  }

  async function removeItem(item, type) {
    const key = `${type}-${item.id}`;
    if (pendingRemoval?.key !== key) {
      setPendingRemoval({ key, item });
      return;
    }
    setBusyKey(key);
    setActionError('');
    try {
      if (type === 'announcement') await deleteAnnouncement(item.id);
      else await deleteAdminContent(type, item.id);
      setPendingRemoval(null);
      setNotice(`${item.title || item.question} removed.`);
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setActionError(getErrorMessage(error, 'Could not remove this content.'));
    } finally {
      setBusyKey('');
    }
  }

  const contentSections = content ? [
    { key: 'announcement', title: 'Announcements', icon: Megaphone, items: content.announcements, label: (item) => `${item.category.replace('_', ' ')}${item.isPinned ? ' · pinned' : ''}`, empty: 'No announcements to manage.' },
    { key: 'resource', title: 'Study resources', icon: BookOpen, items: content.resources, label: (item) => `${item.subject} · ${item.fileType.toUpperCase()} · ${item.uploader}`, empty: 'No uploaded resources to manage.' },
    { key: 'assignment', title: 'Assignments', icon: ClipboardCheck, items: content.assignments, label: (item) => `${item.subject} · due ${formatDate(item.deadlineAt)}`, empty: 'No assignments to manage.' },
    { key: 'event', title: 'Events', icon: CalendarDays, items: content.events, label: (item) => `${item.venue} · ${item.registrationCount} registered`, empty: 'No events to manage.' },
    { key: 'photo', title: 'Gallery photos', icon: FileImage, items: content.photos, label: (item) => `Shared by ${item.uploader}`, empty: 'No photos to manage.' },
    { key: 'discussion', title: 'Discussion posts', icon: MessageCircle, items: content.posts, label: (item) => `${item.subject} · ${item.replyCount} replies`, empty: 'No discussion posts to manage.' },
    { key: 'poll', title: 'Class polls', icon: CheckCircle2, items: content.polls, label: (item) => `${item.totalVotes} votes`, empty: 'No polls to manage.' },
    { key: 'placement', title: 'Placement resources', icon: UserCheck, items: content.placementResources, label: (item) => item.category, empty: 'No placement resources to manage.' },
  ] : [];

  return (
    <div className="admin-page">
      <header className="admin-page-heading"><div><div className="page-eyebrow"><span /> COMMUNITY MANAGEMENT</div><h1>Admin <span>Panel</span></h1><p>Keep your class space useful, welcoming, and up to date.</p></div><span className="admin-role-chip"><Shield size={14} />ADMIN WORKSPACE</span></header>

      <section className="admin-banner"><span className="admin-banner-icon"><Shield size={21} /></span><div><span className="admin-eyebrow">IT-C CREW OPERATIONS</span><h2>One place to care for your class community.</h2><p>Manage student access, class content, and reports from one workspace.</p></div><span className="admin-banner-mark" /></section>

      {actionError && <div className="admin-alert error" role="alert">{actionError}<button aria-label="Dismiss error" onClick={() => setActionError('')} type="button"><X size={14} /></button></div>}
      {notice && <div className="admin-alert" role="status">{notice}<button aria-label="Dismiss notice" onClick={() => setNotice('')} type="button"><X size={14} /></button></div>}

      <nav className="admin-tabs" aria-label="Admin sections">
        {tabs.map(({ id, label, icon: Icon }) => <button aria-current={activeTab === id ? 'page' : undefined} className={activeTab === id ? 'active' : ''} key={id} onClick={() => setActiveTab(id)} type="button"><Icon size={15} />{label}{id === 'reports' && summary?.openReports > 0 && <span>{summary.openReports}</span>}</button>)}
      </nav>

      {loadError ? <div className="admin-empty-state"><AlertTriangle size={21} /><h2>Admin data is unavailable</h2><p>{loadError}</p><button className="admin-secondary-button" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div> : loading && !summary ? <div className="admin-loading"><LoaderCircle className="spin-icon" size={22} />Loading admin workspace…</div> : (
        <>
          {activeTab === 'overview' && <section className="admin-overview">
            <div className="admin-summary-grid">
              <SummaryCard icon={Users} label="Approved students" tone="blue" value={summary?.activeStudents} />
              <SummaryCard icon={UserCheck} label="Pending registrations" tone="amber" value={summary?.pendingRegistrations} />
              <SummaryCard icon={FileText} label="Managed content items" tone="violet" value={Object.values(content || {}).reduce((count, items) => count + items.length, 0)} />
              <SummaryCard icon={AlertTriangle} label="Open reports" tone="red" value={summary?.openReports} />
            </div>
            <div className="admin-overview-grid">
              <section className="admin-card approval-settings-card"><header><span><UserCheck size={16} />Registration approvals</span><span className={`approval-config-badge${summary?.registrationApprovalEnabled ? ' enabled' : ''}`}>{summary?.registrationApprovalEnabled ? 'ENABLED' : 'DISABLED'}</span></header><p>Approval is controlled by <code>REQUIRE_REGISTRATION_APPROVAL</code> in <code>server\.env</code>. {summary?.registrationApprovalEnabled ? 'New accounts wait here until an admin approves them.' : 'New registrations become active immediately; admins can still review account status.'}</p><button onClick={() => setActiveTab('students')} type="button">Review student accounts <span>→</span></button></section>
              <section className="admin-card admin-shortcuts"><header><span><BellRing size={16} />Class content</span></header><p>Publish an announcement or add resources for your class.</p><div><Link to="/announcements">Manage announcements</Link><Link to="/study-hub">Review Study Hub</Link><Link to="/events">Manage class events</Link></div></section>
            </div>
          </section>}

          {activeTab === 'students' && <section className="admin-card admin-students-panel">
            <header className="admin-section-heading"><div><span className="admin-eyebrow">ACCOUNT ACCESS</span><h2>Registered students</h2><p>{summary?.registrationApprovalEnabled ? 'Approve eligible students to let them sign in.' : 'Review registration status and account details.'}</p></div><label className="admin-search"><Users size={15} /><input aria-label="Search registered students" onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email or roll number" value={query} /></label></header>
            <div className="admin-list-toolbar"><div className="admin-filter-tabs">{['all', 'pending', 'approved', 'rejected'].map((value) => <button className={userStatus === value ? 'active' : ''} key={value} onClick={() => setUserStatus(value)} type="button">{value[0].toUpperCase() + value.slice(1)}</button>)}</div><span>{users.length} accounts</span></div>
            {users.length ? <div className="admin-student-list">{users.map((student) => <StudentRow busy={busyKey === `user-${student.id}`} key={student.id} onApproval={handleApproval} student={student} />)}</div> : <p className="admin-content-empty">No student accounts match this filter.</p>}
          </section>}

          {activeTab === 'content' && <section className="admin-card admin-content-panel">
            <header className="admin-section-heading"><div><span className="admin-eyebrow">MODERATION & MAINTENANCE</span><h2>Manage class content</h2><p>Removal permanently deletes the selected item and related registrations, votes, or bookmarks.</p></div></header>
            <div className="admin-content-grid">
              {contentSections.map((section) => <ContentSection
                emptyLabel={section.empty}
                icon={section.icon}
                itemLabel={section.label}
                items={section.items}
                key={section.key}
                onRemove={(item) => removeItem(item, section.key)}
                title={section.title}
              />)}
            </div>
            {pendingRemoval && <div className="admin-confirm-strip" role="alert"><span>Remove <strong>{pendingRemoval.item.title || pendingRemoval.item.question}</strong> permanently?</span><button className="admin-secondary-button" onClick={() => setPendingRemoval(null)} type="button">Cancel</button><button className="admin-danger-button" disabled={busyKey === pendingRemoval.key} onClick={() => removeItem(pendingRemoval.item, pendingRemoval.key.split('-')[0])} type="button">{busyKey === pendingRemoval.key ? 'Removing…' : 'Confirm remove'}</button></div>}
          </section>}

          {activeTab === 'reports' && <section className="admin-card admin-reports-panel">
            <header className="admin-section-heading"><div><span className="admin-eyebrow">COMMUNITY SAFETY</span><h2>Reported posts & photos</h2><p>Review reports, dismiss them, or remove content that violates class guidelines.</p></div><label className="admin-report-filter"><span>Show</span><select aria-label="Filter reports" onChange={(event) => setReportStatus(event.target.value)} value={reportStatus}><option value="open">Open reports</option><option value="all">All reports</option></select></label></header>
            {reports.length ? <div className="admin-report-list">{reports.map((report) => <ReportCard busy={busyKey === `report-${report.id}`} confirming={confirmingReportId === report.id} key={report.id} onCancelRemove={() => setConfirmingReportId(null)} onConfirmRemove={(item) => reviewReport(item, 'removed')} onReview={reviewReport} report={report} />)}</div> : <div className="admin-empty-state compact"><CheckCircle2 size={22} /><h2>{reportStatus === 'open' ? 'No open reports' : 'No reports to show'}</h2><p>New reports on discussion posts and class photos will appear here.</p></div>}
          </section>}
        </>
      )}
      <footer className="dashboard-footer"><span>IT-C Crew <i>·</i> Admin workspace</span><span>Care for your community.</span></footer>
    </div>
  );
}
