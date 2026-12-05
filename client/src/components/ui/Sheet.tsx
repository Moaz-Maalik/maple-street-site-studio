import { useEffect, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import { IconButton } from './Button';

interface SheetProps {
  /** "side": docked on the right (bottom sheet on phones). "dialog": centred with a backdrop. */
  variant: 'side' | 'dialog';
  label: string;
  eyebrow: string;
  title: string;
  onClose: () => void;
  closeLabel?: string;
  /** Extra controls under the header. */
  toolbar?: ReactNode;
  children: ReactNode;
}

export function Sheet({ variant, label, eyebrow, title, onClose, closeLabel = 'Close', toolbar, children }: SheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      {variant === 'dialog' && <div className="backdrop" onClick={onClose} />}
      <section className={cn('sheet', `sheet--${variant}`)} role="dialog" aria-label={label}>
        <header className="sheet__header">
          <div>
            <div className="sheet__eyebrow">{eyebrow}</div>
            <h2 className="sheet__title">{title}</h2>
          </div>
          <IconButton label={closeLabel} onClick={onClose}>
            ✕
          </IconButton>
        </header>
        {toolbar && <div className="sheet__toolbar">{toolbar}</div>}
        {children}
      </section>
    </>
  );
}

export function SheetBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('sheet__body', className)} {...rest} />;
}

export function SheetFooter({ hint, children }: { hint?: ReactNode; children: ReactNode }) {
  return (
    <footer className="sheet__footer">
      {hint && <span className="sheet__hint">{hint}</span>}
      {children}
    </footer>
  );
}
