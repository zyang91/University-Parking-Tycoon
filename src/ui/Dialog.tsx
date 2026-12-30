import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nContext';

/** Native modal dialog: focus trapping, Escape and focus restoration come from the browser. */
export default function Dialog({ title, onClose, children, wide, nav }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; nav?: ReactNode }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-in">
        <header className="panel-head">
          {nav ?? <h2>{title}</h2>}
          <button type="button" className="icon" onClick={onClose} aria-label={t('Close', '关闭')}><X size={20} aria-hidden /></button>
        </header>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  );
}
