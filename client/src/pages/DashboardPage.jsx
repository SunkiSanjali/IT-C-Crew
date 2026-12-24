import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  BookOpen,
  Cake,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileUp,
  FileText,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  MessageSquare,
  Plus,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardCard from '../components/DashboardCard.jsx';
import SkeletonRows from '../components/SkeletonRows.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { getApiHealth, getDashboardOverview } from '../services/api.js';

function formatToday() {
  return new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
}

function dateTime(value) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function getDueStatus(value) {
  const remaining = Date.parse(value) - Date.now();
  const day = 24 * 60 * 60 * 1000;
  if (remaining < 0) return { label: 'Overdue', tone: 'urgent' };
  if (remaining < day) return { label: 'Due today', tone: 'urgent' };
  if (remaining < 2 * day) return { label: 'Tomorrow', tone: 'soon' };
  return { label: new Intl.DateTimeFormat('en', { weekday: 'short' }).format(new Date(value)), tone: 'normal' };
}

function StatCard({ label, value, detail, icon: Icon, tone }) {
  return (
    <article className="stat-tile group rounded-2xl border border-white/[.07] bg-[#111a2b] p-4 transition hover:-translate-y-0.5 hover:border-blue-400/20">
      <div className={`stat-icon ${tone}`}><Icon size={18} strokeWidth={1.8} /></div>
      <div className="stat-content"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      <span className="stat-trend"><ArrowUpRight size={15} /></span>
    </article>
  );
}

function ApiStatus() {
  const [status, setStatus] = useState('checking');
  useEffect(() => {
    const controller = new AbortController();
    getApiHealth(controller.signal)
      .then(() => setStatus('connected'))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable');
      });
    return () => controller.abort();
  }, []);
  return <span className={`dashboard-api-status ${status}`}><i />{status === 'connected' ? 'Class space is ready' : status === 'checking' ? 'Connecting to class space' : 'Class space unavailable'}</span>;
}

function EmptyCard({ children }) {
  return <p className="dashboard-empty-message">{children}</p>;
}

function LoadingCard() {
  return <SkeletonRows className="dashboard-list-skeleton" count={2} />;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const today = formatToday();
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || 'there';

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    getDashboardOverview(controller.signal)
      .then(setOverview)
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error.response?.data?.error || 'Could not load your class dashboard.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refreshKey]);

  const stats = overview?.stats;
  const weeklyActivity = overview?.weeklyActivity || [];
  const activityFeed = overview?.activityFeed || [];
  const leaderboard = overview?.leaderboard || [];
  const recentMemories = overview?.recentMemories || [];
  const resourceOfTheWeek = overview?.resourceOfTheWeek;
  const maxActivity = Math.max(1, ...weeklyActivity.map((item) => item.count));
  const weeklyTotal = weeklyActivity.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome">
        <div>
          <div className="page-eyebrow"><span /> YOUR CLASSROOM · IT-C</div>
          <h1>Good morning, <span>{firstName}</span></h1>
          <p>Here&apos;s what&apos;s happening with your class today.</p>
        </div>
        <div className="welcome-meta"><ApiStatus /><span className="today-date"><CalendarDays size={15} />{today}</span></div>
      </section>

      <section className="welcome-banner">
        <div className="banner-copy">
          <div className="banner-overline"><Sparkles size={14} /> YOUR CLASS. YOUR COMMUNITY.</div>
          <h2>Make this semester<br />a <span>team effort.</span></h2>
          <p>Share what you know, find what you need, and make the most of learning together.</p>
          <Link className="banner-link" to="/study-hub">Explore the study hub <ArrowRight size={15} /></Link>
        </div>
        <div className="banner-art" aria-hidden="true">
          <div className="banner-orbit orbit-a" /><div className="banner-orbit orbit-b" />
          <div className="banner-glow" />
          <div className="floating-doc doc-back"><FileText size={18} /><span><i /><i /></span><CheckCircle2 size={15} /></div>
          <div className="floating-doc doc-front"><BookOpen size={19} /><span><i /><i /><i /></span><div className="mini-avatars"><b>A</b><b>R</b><b>+{stats?.classmates ?? '…'}</b></div></div>
          <div className="banner-float-note"><Users size={14} /> {stats?.classmates ?? '…'} classmates in your community</div>
          <div className="banner-spark spark-one" /><div className="banner-spark spark-two" />
        </div>
        <div className="banner-glow-corner" />
      </section>

      {loadError && <div className="dashboard-load-error" role="alert"><span>{loadError}</span><button onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div>}

      <section aria-label="Class activity summary" className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        <StatCard detail="Approved student accounts" icon={Users} label="Classmates" tone="blue" value={stats?.classmates ?? (loading ? '…' : '—')} />
        <StatCard detail="Shared across the class" icon={BookOpen} label="Study resources" tone="violet" value={stats?.studyResources ?? (loading ? '…' : '—')} />
        <StatCard detail="Not yet marked complete" icon={CalendarDays} label="Open assignments" tone="amber" value={stats?.openAssignments ?? (loading ? '…' : '—')} />
        <StatCard detail="Posted in the last 7 days" icon={MessageCircle} label="Discussion replies" tone="green" value={stats?.repliesThisWeek ?? (loading ? '…' : '—')} />
      </section>

      <div className="dashboard-columns">
        <div className="dashboard-column-main">
          <DashboardCard action={{ label: 'All announcements', href: '/announcements' }} className="announcements-card" subtitle="The latest updates from your class team" title="Latest announcements">
            <div className="announcement-list">
              {loading ? <LoadingCard /> : overview?.announcements?.length ? overview.announcements.map((announcement) => (
                <Link className="announcement-item" key={announcement.id} to="/announcements">
                  <span className={`announcement-icon ${announcement.category === 'academic' ? 'blue' : announcement.category === 'general' ? 'green' : 'violet'}`}><BellRing size={17} /></span>
                  <span className="announcement-content">
                    <span className="announcement-meta"><span className={`tag ${announcement.category === 'academic' ? 'blue' : 'violet'}`}>{announcement.category.replace('_', ' ')}</span>{announcement.isPinned && <span className="pinned-tag">PINNED</span>}<time>{dateTime(announcement.createdAt)}</time></span>
                    <strong>{announcement.title}</strong>
                    <span className="announcement-summary">{announcement.body}</span>
                    <span className="announcement-author">Posted by <b>{announcement.author}</b></span>
                  </span>
                  <ArrowUpRight className="item-arrow" size={16} />
                </Link>
              )) : <EmptyCard>No class announcements yet.</EmptyCard>}
            </div>
          </DashboardCard>

          <DashboardCard action={{ label: 'Open study hub', href: '/study-hub' }} className="materials-card" subtitle="Freshly shared by your classmates" title="Recently uploaded materials">
            <div className="materials-list">
              {loading ? <LoadingCard /> : overview?.resources?.length ? overview.resources.map((material) => (
                <Link className="material-row" key={material.id} to="/study-hub">
                  <span className={`file-icon ${material.fileType === 'pptx' ? 'violet' : material.fileType === 'image' ? 'green' : 'blue'}`}><FileText size={18} /></span>
                  <span className="material-copy"><strong>{material.title}</strong><small>{material.subject} · {dateTime(material.createdAt)}</small></span>
                  <span className="material-author">{material.uploader}</span>
                  <span className={`file-type ${material.fileType === 'pptx' ? 'violet' : material.fileType === 'image' ? 'green' : 'blue'}`}>{material.fileType.toUpperCase()}</span>
                  <ArrowUpRight className="item-arrow" size={15} />
                </Link>
              )) : <EmptyCard>No study materials have been uploaded yet.</EmptyCard>}
            </div>
          </DashboardCard>
        </div>

        <div className="dashboard-column-side">
          <DashboardCard action={{ label: 'View all', href: '/assignments' }} className="assignments-card" subtitle="A little planning goes a long way" title="Upcoming assignments">
            <div className="assignment-list">
              {loading ? <LoadingCard /> : overview?.upcomingAssignments?.length ? overview.upcomingAssignments.map((assignment) => {
                const due = getDueStatus(assignment.deadlineAt);
                return <Link className="assignment-item" key={assignment.id} to="/assignments">
                  <span className={`assignment-marker ${due.tone}`} />
                  <span className="assignment-copy"><small>{assignment.subject.toUpperCase()}</small><strong>{assignment.title}</strong><span><Clock3 size={12} />{dateTime(assignment.deadlineAt)}</span></span>
                  <span className={`due-badge ${due.tone}`}>{due.label}</span>
                </Link>;
              }) : <EmptyCard>You&apos;re all caught up on assignments.</EmptyCard>}
            </div>
            <Link className="card-bottom-link" to="/assignments">See your full schedule <ArrowRight size={14} /></Link>
          </DashboardCard>

          <DashboardCard action={{ label: 'All events', href: '/events' }} className="events-card" subtitle="Save a spot and join in" title="Upcoming class events">
            <div className="event-list">
              {loading ? <LoadingCard /> : overview?.upcomingEvents?.length ? overview.upcomingEvents.map((event, index) => {
                const starts = new Date(event.startsAt);
                const tones = ['blue', 'violet', 'green'];
                return <Link className="event-item" key={event.id} to="/events">
                  <span className={`event-date ${tones[index % tones.length]}`}><b>{new Intl.DateTimeFormat('en', { day: '2-digit' }).format(starts)}</b><small>{new Intl.DateTimeFormat('en', { month: 'short' }).format(starts).toUpperCase()}</small></span>
                  <span className="event-copy"><strong>{event.title}</strong><small><CalendarDays size={12} />{event.venue} · {new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(starts)} · {event.registrationCount} registered</small></span>
                  <ArrowUpRight className="item-arrow" size={15} />
                </Link>;
              }) : <EmptyCard>No upcoming class events.</EmptyCard>}
            </div>
          </DashboardCard>
        </div>
      </div>

      <section aria-label="Community highlights" className="dashboard-community-grid">
        <DashboardCard action={{ label: 'Join discussions', href: '/discussions' }} className="community-activity-card" subtitle="Recent posts, replies, resources and photos" title="Class activity feed">
          {loading ? <LoadingCard /> : activityFeed.length ? <div className="community-activity-list">{activityFeed.map((activity) => {
            const activityTypes = {
              discussion: { label: 'started a discussion', icon: MessageSquare, href: '/discussions', tone: 'lavender' },
              reply: { label: 'replied to a discussion', icon: MessageCircle, href: '/discussions', tone: 'pink' },
              resource: { label: 'shared a study resource', icon: FileUp, href: '/study-hub', tone: 'blue' },
              photo: { label: 'added a class memory', icon: ImageIcon, href: '/gallery', tone: 'peach' },
            };
            const detail = activityTypes[activity.activityType] || activityTypes.discussion;
            const Icon = detail.icon;
            return <Link className="community-activity-row" key={`${activity.activityType}-${activity.activityId}`} to={detail.href}>
              <span className={`community-activity-icon ${detail.tone}`}><Icon size={15} /></span>
              <span><strong>{activity.actor}</strong><small>{detail.label}</small><b>{activity.title}</b></span>
              <time>{dateTime(activity.createdAt)}</time>
            </Link>;
          })}</div> : <EmptyCard>Class activity will appear here as classmates share and discuss.</EmptyCard>}
        </DashboardCard>

        <DashboardCard className="leaderboard-card" subtitle="Posts, replies, resources and photos · last 7 days" title="Class contributors">
          {loading ? <LoadingCard /> : leaderboard.length ? <ol className="leaderboard-list">{leaderboard.map((student, index) => (
            <li className={Number(student.id) === Number(user?.id) ? 'current-student' : ''} key={student.id}>
              <span className={`leaderboard-rank rank-${index + 1}`}>{index + 1}</span><span className="leaderboard-avatar">{student.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
              <span className="leaderboard-name"><strong>{student.fullName}{Number(student.id) === Number(user?.id) && <small>YOU</small>}</strong><span>class contributions</span></span><b className="leaderboard-count">{student.contributionCount}</b>
            </li>
          ))}</ol> : <EmptyCard>No contributions yet this week. Be the first to share.</EmptyCard>}
        </DashboardCard>

        <DashboardCard action={{ label: 'Open gallery', href: '/gallery' }} className="memories-card" subtitle="Recent photos shared by classmates" title="Class memories">
          {loading ? <LoadingCard /> : recentMemories.length ? <div className="memories-grid">{recentMemories.map((memory) => <Link className="memory-tile" key={memory.id} to="/gallery">
            <img alt={memory.title} loading="lazy" src={memory.fileUrl} />
            <span><strong>{memory.title}</strong><small>By {memory.uploader}</small></span>
          </Link>)}</div> : <EmptyCard>No class photos have been shared yet.</EmptyCard>}
        </DashboardCard>

        <DashboardCard className="birthday-card" subtitle="A future opt-in community feature" title="Birthday corner">
          <div className="birthday-prototype"><span><Cake size={19} /></span><div><b>Birthday sharing is not enabled yet</b><p>Birthday details are not collected or shown. This card is a UI prototype until students can opt in.</p><small><Heart size={12} /> No personal birthday data is stored</small></div></div>
        </DashboardCard>

        <DashboardCard action={resourceOfTheWeek ? { label: 'Browse the Study Hub', href: '/study-hub' } : undefined} className="resource-week-card" subtitle="Newest resource shared in the last 7 days" title="Resource of the week">
          {loading ? <LoadingCard /> : resourceOfTheWeek ? <Link className="resource-week-content" to="/study-hub">
            <span className={`resource-week-icon file-tone-${resourceOfTheWeek.fileType}`}><FileText size={20} /></span><span><b>{resourceOfTheWeek.title}</b><small>{resourceOfTheWeek.subject} · {resourceOfTheWeek.fileType.toUpperCase()} · shared by {resourceOfTheWeek.uploader}</small></span><ArrowUpRight size={17} />
          </Link> : <EmptyCard>No new study resources have been shared this week yet.</EmptyCard>}
        </DashboardCard>
      </section>

      <section className="bottom-grid">
        <div className="activity-summary-card">
          <div className="activity-summary-copy">
            <span className="summary-icon"><Users size={17} /></span>
            <div><h2>Class activity</h2><p>Posts, replies, and resources shared this week</p></div>
            <span className="activity-pill"><i /> LAST 7 DAYS</span>
          </div>
          <div className="activity-chart-wrap">
            <div className="activity-chart" aria-label="Weekly class activity chart">
              {weeklyActivity.map((item, index) => (
                <div className="chart-column" key={`${item.date}-${index}`} title={`${item.count} activities`}>
                  <i style={{ height: `${Math.max(8, (item.count / maxActivity) * 90)}%` }} />
                  <small>{item.day}</small>
                </div>
              ))}
            </div>
            <div className="activity-total"><strong>{loading ? '…' : weeklyTotal}</strong><span>activities</span><small>across your class</small></div>
          </div>
        </div>
        <div className="quick-actions-card">
          <div className="quick-actions-heading"><div><span className="quick-kicker">JUMP RIGHT IN</span><h2>Quick actions</h2></div><span className="quick-spark"><Plus size={16} /></span></div>
          <div className="quick-actions-list">
            {[
              { label: 'Share study material', detail: 'Add to the class library', icon: BookOpen, to: '/study-hub', tone: 'blue' },
              { label: 'Ask the class', detail: 'Start a discussion', icon: MessageCircle, to: '/discussions', tone: 'violet' },
              { label: 'See what’s coming up', detail: 'Events and class activities', icon: CalendarDays, to: '/events', tone: 'green' },
            ].map(({ label, detail, icon: Icon, to, tone }) => (
              <Link className="quick-action" key={label} to={to}><span className={`quick-action-icon ${tone}`}><Icon size={17} /></span><span><strong>{label}</strong><small>{detail}</small></span><ArrowRight size={15} /></Link>
            ))}
          </div>
        </div>
      </section>

      <footer className="dashboard-footer"><span>IT-C Crew <i>·</i> Built for your class</span><span>Learn together. Grow together.</span></footer>
    </div>
  );
}
