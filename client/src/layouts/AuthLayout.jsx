import { Link, Outlet } from 'react-router-dom';
import { ArrowUpRight, BookOpen, GraduationCap, Users } from 'lucide-react';
import { GoogleOAuthProvider } from '@react-oauth/google';

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

export default function AuthLayout() {
  const layout = (
    <div className="auth-screen">
      <aside className="auth-showcase">
        <Link className="auth-brand" to="/login">
          <span className="brand-mark"><GraduationCap size={21} strokeWidth={2.2} /></span>
          <span>IT-C <b>Crew</b></span>
        </Link>
        <div className="auth-showcase-content">
          <div className="auth-kicker"><span /> THE IT-C COMMUNITY</div>
          <h1>Great things<br />happen when we<br /><span>learn together.</span></h1>
          <p>Your class, your ideas, your next big step — all connected in one space made for IT-C.</p>
          <div className="auth-community-card">
            <div className="auth-community-icons"><span><Users size={16} /></span><span><BookOpen size={16} /></span><i>IT</i></div>
            <div><strong>A class that grows together</strong><small>One community. A hundred ways to learn.</small></div>
            <ArrowUpRight size={16} />
          </div>
        </div>
        <div className="auth-showcase-footer"><span>IT-C Crew <i>·</i> Built for your class</span><span>Learn together. Grow together.</span></div>
        <div className="auth-decoration auth-decoration-one" /><div className="auth-decoration auth-decoration-two" />
      </aside>
      <main className="auth-panel">
        <Link className="auth-mobile-brand" to="/login">
          <span className="brand-mark"><GraduationCap size={20} /></span>
          <span>IT-C <b>Crew</b></span>
        </Link>
        <Outlet />
        <div className="auth-panel-footer">A private space for the IT-C community <span>·</span> <Link to="/login">Help</Link></div>
      </main>
    </div>
  );

  return googleClientId
    ? <GoogleOAuthProvider clientId={googleClientId}>{layout}</GoogleOAuthProvider>
    : layout;
}
