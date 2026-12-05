import { useToasts } from '../../stores/toasts';
import { cn } from '../../utils/cn';
import { IconButton } from './Button';

/** Renders the toasts from the toast store. Mounted once, in the app layout. */
export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cn('toast', `toast--${t.tone}`)}>
          <span className="toast__text">{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="toast__action"
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <IconButton label="Dismiss" className="toast__close" onClick={() => dismiss(t.id)}>
            ✕
          </IconButton>
        </div>
      ))}
    </div>
  );
}
