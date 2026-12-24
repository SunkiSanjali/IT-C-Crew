import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

function SessionLoading() {
  return <main className="session-state"><span className="auth-spinner" /><p>Checking your class session…</p></main>;
}

export function GuestOnly() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <SessionLoading />;
  if (user) {
    const destination = location.state?.from?.pathname || '/dashboard';
    return <Navigate replace to={destination} />;
  }
  return <Outlet />;
}

export function RequireAuth() {
  const { user, loading, initializationError } = useAuth();
  const location = useLocation();

  if (loading) return <SessionLoading />;
  if (initializationError) {
    return (
      <main className="session-state session-error">
        <h1>We can&apos;t verify your session</h1>
        <p>{initializationError}</p>
        <button onClick={() => window.location.reload()} type="button">Try again</button>
      </main>
    );
  }
  if (!user) return <Navigate replace state={{ from: location }} to="/login" />;
  return <Outlet />;
}

export function RequireRole({ role, children }) {
  const { user } = useAuth();
  if (user?.role !== role) {
    return (
      <main className="session-state session-error">
        <h1>That space is for admins.</h1>
        <p>Your account does not have permission to open this page.</p>
        <Link to="/dashboard">Return to your dashboard</Link>
      </main>
    );
  }
  return children;
}
