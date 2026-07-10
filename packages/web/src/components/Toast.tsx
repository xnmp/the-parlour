import { useEffect } from 'react';
import type { ToastState } from '../net/reducer';
import './Toast.css';

interface ToasterProps {
  toast: ToastState | null;
  onDismiss: (id: number) => void;
}

const MARK: Record<ToastState['tone'], string> = {
  error: '✦',
  success: '✓',
  info: '◆',
};

/** Top-center toast strip. One at a time; auto-dismisses after 5s. */
export function Toaster({ toast, onDismiss }: ToasterProps) {
  const id = toast?.id ?? null;
  useEffect(() => {
    if (id == null) return;
    const t = setTimeout(() => onDismiss(id), 5000);
    return () => clearTimeout(t);
  }, [id, onDismiss]);

  if (!toast) return null;
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      <div className={`toast toast--${toast.tone} view-enter`} key={toast.id}>
        <span className="toast__mark" aria-hidden="true">
          {MARK[toast.tone]}
        </span>
        <span className="toast__msg">{toast.message}</span>
        <button
          type="button"
          className="toast__close"
          aria-label="Dismiss"
          onClick={() => onDismiss(toast.id)}
        >
          ×
        </button>
      </div>
    </div>
  );
}
