import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  GraduationCap,
  Megaphone,
  MessageCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

const features = [
  { title: 'Study Hub', description: 'Find shared notes, presentations, and helpful course resources.', icon: BookOpen, tone: 'blue' },
  { title: 'Class updates', description: 'Keep up with announcements, assignments, and upcoming events.', icon: Megaphone, tone: 'yellow' },
  { title: 'Community', description: 'Ask questions, share ideas, and get to know your classmates.', icon: MessageCircle, tone: 'pink' },
  { title: 'Class activities', description: 'Explore class events, polls, and memories shared by IT-C.', icon: CalendarDays, tone: 'lavender' },
];

export default function PublicHomePage() {
  const { user } = useAuth();
  if (user) return <Navigate replace to="/dashboard" />;

  return (
    <main className="public-home">
      <header className="public-home-nav">
        <Link aria-label="IT-C Crew home" className="public-home-brand" to="/">
          <span><GraduationCap size={20} /></span>
          <strong>IT-C <small>Crew</small></strong>
        </Link>
        <div className="public-home-nav-actions">
          <Link className="public-home-signin" to="/login">Sign in</Link>
          <Link className="public-home-join" to="/register">Join your class <ArrowRight size={14} /></Link>
        </div>
      </header>

      <section className="public-home-hero">
        <div className="public-home-copy">
          <span className="public-home-eyebrow"><i /> A PRIVATE COMMUNITY FOR IT-C</span>
          <h1>Better things happen when we <span>learn together.</span></h1>
          <p>One welcoming space for class resources, important updates, questions, and the moments you share along the way.</p>
          <div className="public-home-cta">
            <Link className="public-home-primary" to="/login">Enter your class space <ArrowRight size={16} /></Link>
            <Link className="public-home-secondary" to="/register">Create a student account</Link>
          </div>
          <div className="public-home-privacy"><ShieldCheck size={15} /><span>Class materials and student activity stay behind sign-in.</span></div>
        </div>

        <div aria-label="Preview of IT-C Crew modules; class data is not shown" className="public-home-preview">
          <div className="preview-window-bar"><span /><span /><span /><b>YOUR IT-C SPACE</b></div>
          <div className="preview-window-content">
            <div className="preview-window-heading"><span>WELCOME TO YOUR COMMUNITY</span><strong>A space to learn, share, and grow.</strong></div>
            <div className="preview-module-grid">
              <div className="preview-module blue"><BookOpen size={16} /><span><b>Study resources</b><small>Notes & course materials</small></span><ArrowUpRight size={13} /></div>
              <div className="preview-module yellow"><Megaphone size={16} /><span><b>Class updates</b><small>Announcements & deadlines</small></span><ArrowUpRight size={13} /></div>
              <div className="preview-module pink"><MessageCircle size={16} /><span><b>Discussions</b><small>Questions & replies</small></span><ArrowUpRight size={13} /></div>
              <div className="preview-module lavender"><Users size={16} /><span><b>Class community</b><small>Classmates & activities</small></span><ArrowUpRight size={13} /></div>
            </div>
            <span className="preview-private-note"><ShieldCheck size={13} /> Sign in to view your class content</span>
          </div>
        </div>
      </section>

      <section aria-label="What students can do" className="public-home-features">
        <div className="public-home-section-heading"><span>MADE FOR YOUR CLASS</span><h2>Everything in one connected space.</h2><p>A quick preview of the tools available to signed-in IT-C students.</p></div>
        <div className="public-home-feature-grid">
          {features.map(({ title, description, icon: Icon, tone }) => (
            <article className="public-home-feature-card" key={title}>
              <span className={`public-feature-icon ${tone}`}><Icon size={18} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="public-home-footer"><span>IT-C Crew <i>·</i> Built for your class</span><span>Private to the IT-C community</span></footer>
    </main>
  );
}
