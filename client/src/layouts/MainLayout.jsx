import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Menu,
  Search,
  X,
} from 'lucide-react';
import { moduleBySlug, navigationGroups } from '../data/navigation.js';
import { getApiHealth, getDashboardOverview } from '../services/api.js';
import { useAuth } from '../auth/AuthContext.jsx';

function formatNoticeDate(value) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(value));
}

function ApiStatus() {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    const controller = new AbortController();
    getApiHealth(controller.signal)
      .then((health) => setStatus(health.status === 'ok' ? 'connected' : 'unavailable'))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unavailable');
      });
    return () => controller.abort();
  }, []);

  return <span className={`api-indicator ${status}`}><i />{status === 'connected' ? 'All systems normal' : status === 'checking' ? 'Connecting' : 'API offline'}</span>;
}

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [dashboardData, setDashboardData] = useState(null);
  const searchInputRef = useRef(null);
  const visibleGroups = useMemo(() => navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.to !== '/admin' || user?.role === 'admin'),
    }))
    .filter((group) => group.items.length > 0), [user?.role]);
  const searchItems = useMemo(() => [
    ...visibleGroups.flatMap((group) => group.items.map(({ label, to }) => ({ title: label, detail: 'Go to section', to }))),
    ...(dashboardData?.announcements || []).map((item) => ({ title: item.title, detail: `Announcement · ${item.category.replace('_', ' ')}`, to: '/announcements' })),
    ...(dashboardData?.resources || []).map((item) => ({ title: item.title, detail: `Study material · ${item.subject}`, to: '/study-hub' })),
    ...(dashboardData?.upcomingAssignments || []).map((item) => ({ title: item.title, detail: `Assignment · ${item.subject}`, to: '/assignments' })),
    ...(dashboardData?.upcomingEvents || []).map((item) => ({ title: item.title, detail: `Class event · ${formatNoticeDate(item.startsAt)}`, to: '/events' })),
  ], [visibleGroups, dashboardData]);
  const notices = useMemo(() => [
    ...(dashboardData?.announcements || []).map((item) => ({ title: item.title, time: formatNoticeDate(item.createdAt), to: '/announcements', tone: 'blue' })),
    ...(dashboardData?.upcomingAssignments || []).map((item) => ({ title: item.title, time: `Due ${formatNoticeDate(item.deadlineAt)}`, to: '/assignments', tone: 'amber' })),
    ...(dashboardData?.upcomingEvents || []).map((item) => ({ title: item.title, time: formatNoticeDate(item.startsAt), to: '/events', tone: 'violet' })),
  ].slice(0, 5), [dashboardData]);
  const displayName = user?.fullName || 'Student';
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const roleLabel = user?.role === 'admin' ? 'Administrator' : 'Student';

  useEffect(() => {
    const controller = new AbortController();
    getDashboardOverview(controller.signal)
      .then(setDashboardData)
      .catch(() => {
        if (!controller.signal.aborted) setDashboardData(null);
      });
    return () => controller.abort();
  }, []);

  const currentTitle = location.pathname === '/'
    ? 'Overview'
    : moduleBySlug[location.pathname.slice(1)]?.title || 'Page not found';

  const results = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return [];
    return searchItems
      .filter((item) => `${item.title} ${item.detail}`.toLowerCase().includes(query))
      .slice(0, 5);
  }, [searchText]);

  useEffect(() => {
    function handleSearchShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
        searchInputRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

  const closeMenus = () => {
    setNotificationsOpen(false);
    setProfileOpen(false);
  };

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
      closeMenus();
      navigate('/', { replace: true });
    } catch {
      setLogoutError('Could not sign out. Check your connection and try again.');
    }
  }

  return (
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="mobile-backdrop"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}

      <aside className={`app-sidebar${mobileOpen ? ' mobile-open' : ''}`}>
        <div className="sidebar-brand-row">
          <Link className="sidebar-brand" to="/" onClick={() => setMobileOpen(false)}>
            <span className="brand-mark"><GraduationCap size={21} strokeWidth={2.2} /></span>
            <span className="brand-wordmark">IT-C <b>Crew</b></span>
          </Link>
          <button
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="collapse-button"
            onClick={() => setCollapsed((value) => !value)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            type="button"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          <button
            aria-label="Close navigation"
            className="mobile-close"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-scroll">
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-group-title">{group.label}</div>
              <nav aria-label={group.label}>
                {group.items.map(({ label, to, icon: Icon }) => (
                  <NavLink
                    aria-label={collapsed ? label : undefined}
                    className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                    end={to === '/'}
                    key={to}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? label : undefined}
                    to={to}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </nav>
            </div>
          ))}
        </div>

        <div className="sidebar-bottom">
          <div className="semester-card">
            <div className="semester-icon"><GraduationCap size={17} /></div>
            <div><strong>IT · Section C</strong><span>Academic year 2026–27</span></div>
          </div>
          <div className="sidebar-user">
            <span className="avatar avatar-sidebar">{initials}</span>
            <span className="sidebar-user-copy"><strong>{displayName}</strong><small>{roleLabel} · IT-C</small></span>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button
              aria-label="Open navigation"
              className="mobile-menu-button"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <Menu size={19} />
            </button>
            <div className="breadcrumb"><span>IT-C Crew</span><i>/</i><strong>{currentTitle}</strong></div>
          </div>

          <div className="topbar-right">
            <ApiStatus />
            <div className={`search-box${searchOpen ? ' focused' : ''}`}>
              <Search size={16} />
              <input
                aria-label="Search IT-C Crew"
                onChange={(event) => setSearchText(event.target.value)}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setSearchText('');
                    setSearchOpen(false);
                  }
                }}
                placeholder="Search anything..."
                ref={searchInputRef}
                value={searchText}
              />
              <kbd>Ctrl K</kbd>
              {searchOpen && searchText.trim() && (
                <div className="popover search-popover">
                  <div className="popover-heading">SEARCH RESULTS</div>
                  {results.length ? results.map((item) => (
                    <Link
                      className="search-result"
                      key={`${item.title}-${item.to}`}
                      onClick={() => {
                        setSearchText('');
                        setSearchOpen(false);
                      }}
                      to={item.to}
                    >
                      <span className="search-result-icon"><Search size={14} /></span>
                      <span><strong>{item.title}</strong><small>{item.detail}</small></span>
                    </Link>
                  )) : <p className="empty-search">No matches. Try a subject or module name.</p>}
                </div>
              )}
            </div>

            <div className="menu-anchor">
              <button
                aria-expanded={notificationsOpen}
                aria-label={`Class updates${notices.length ? `, ${notices.length} items` : ''}`}
                className={`topbar-icon-button${notificationsOpen ? ' selected' : ''}`}
                onClick={() => {
                  closeMenus();
                  setNotificationsOpen((value) => !value);
                }}
                type="button"
              >
                <Bell size={18} />
                {notices.length > 0 && <i className="notification-dot" />}
              </button>
              {notificationsOpen && (
                <div className="popover notification-popover">
                  <div className="popover-title-row"><div><strong>Class updates</strong><span>From your live class activity</span></div><span className="unread-label">{notices.length} ITEMS</span></div>
                  {notices.length ? notices.map((notice) => (
                    <Link className="notice-item" key={notice.title} onClick={() => setNotificationsOpen(false)} to={notice.to}>
                      <i className={`notice-dot ${notice.tone}`} />
                      <span><strong>{notice.title}</strong><small>{notice.time}</small></span>
                    </Link>
                  )) : <p className="empty-search">{dashboardData ? 'No recent class updates.' : 'Class updates are unavailable.'}</p>}
                </div>
              )}
            </div>

            <div className="menu-anchor profile-anchor">
              <button
                aria-expanded={profileOpen}
                aria-label="Open profile menu"
                className="profile-trigger"
                onClick={() => {
                  closeMenus();
                  setProfileOpen((value) => !value);
                }}
                type="button"
              >
                <span className="avatar avatar-top">{initials}</span>
                <span className="profile-trigger-copy"><strong>{displayName.split(/\s+/)[0]}</strong><small>{roleLabel}</small></span>
                <ChevronDown size={14} />
              </button>
              {profileOpen && (
                <div className="popover profile-popover">
                  <div className="profile-menu-heading"><span className="avatar avatar-top">{initials}</span><span><strong>{displayName}</strong><small>{user?.email}</small></span></div>
                  <Link onClick={() => setProfileOpen(false)} to="/classmates"><span className="profile-menu-icon"><GraduationCap size={15} /></span>View class profile</Link>
                  {logoutError && <p className="logout-error" role="alert">{logoutError}</p>}
                  <button className="sign-out-button" onClick={handleLogout} type="button">Sign out</button>
                  <div className="profile-menu-footer">Signed in to IT-C Crew</div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="page-content" onClick={() => { if (notificationsOpen || profileOpen) closeMenus(); }}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
