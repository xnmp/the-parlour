import { useEffect } from 'react';
import type { ToastError } from '../net/reducer';
import './Toast.css';

interface ToasterProps {
  error: ToastError | null;
  onDismiss: (id: number) => void;
}

/** Top-center error strip. One at a time; auto-dismisses after 5s. */
export function Toaster({ error, onDismiss }: ToasterProps) {
  const id = error?.id ?? null;
  useEffect(() => {
    if (id == null) return;
    const t = setTimeout(() => onDismiss(id), 5000);
    return () => clearTimeout(t);
  }, [id, onDismiss]);

  if (!error) return null;
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      <div className="toast view-enter" key={error.id}>
        <span className="toast__mark" aria-hidden="true">
          ✦
        </span>
        <span className="toast__msg">{error.message}</span>
        <button
          type="button"
          className="toast__close"
          aria-label="Dismiss"
          onClick={() => onDismiss(error.id)}
        >
          ×
        </button>
      </div>
    </div>
  );
}
