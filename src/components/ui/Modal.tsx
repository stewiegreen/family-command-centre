import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /**
   * md — default (max-w-md / sm:max-w-lg)
   * lg — ~1.5× wider (max-w-3xl) — recipe edit/view
   * xl — max-w-4xl
   * wide — legacy alias for lg
   */
  size?: 'md' | 'lg' | 'xl';
  /** @deprecated use size="lg" */
  wide?: boolean;
}

const SIZE_CLASS = {
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-4xl',
} as const;

/** Open dialogs, newest last — only the top one reacts to the keyboard. */
const stack: string[] = [];

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, children, size, wide }: ModalProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    stack.push(id);
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id || !panel.current) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab') {
        const els = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => el.offsetParent,
        );
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        const at = document.activeElement;
        if (e.shiftKey && (at === first || at === panel.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && at === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(id), 1);
      opener?.focus?.();
    };
  }, [open, id]);

  if (!open) return null;
  const resolved: keyof typeof SIZE_CLASS = size ?? (wide ? 'lg' : 'md');
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        className={cn(
          'relative w-full bg-surface border border-border rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90dvh] overflow-y-auto',
          SIZE_CLASS[resolved],
        )}
      >
        <div className="sticky top-0 flex items-center justify-between p-4 border-b border-border bg-surface/95 backdrop-blur z-10">
          <h2 id={`${id}-title`} className="font-semibold text-lg text-fg">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2.5 rounded-lg hover:bg-nav-hover text-muted">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
