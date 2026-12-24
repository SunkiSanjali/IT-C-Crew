import { useEffect } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';

export default function Toast({ message, tone = 'success', onDismiss }) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, tone === 'error' ? 6500 : 4500);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss, tone]);

  if (!message) return null;
  const Icon = tone === 'error' ? XCircle : CheckCircle2;

  return (
    <div className={`app-toast ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon aria-hidden="true" size={18} />
      <span>{message}</span>
      <button aria-label="Dismiss notification" onClick={onDismiss} type="button"><X size={15} /></button>
    </div>
  );
}
