import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function DashboardCard({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`dashboard-card ${className}`}>
      <header className="dashboard-card-header">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action && <Link className="card-action" to={action.href}>{action.label}<ArrowUpRight size={14} /></Link>}
      </header>
      {children}
    </section>
  );
}
