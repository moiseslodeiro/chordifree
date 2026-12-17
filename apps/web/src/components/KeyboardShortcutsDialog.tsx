import { useEffect, useId, useRef } from 'react';
import { useT } from '../i18n';
import type { MessageKey } from '../i18n/messages';

interface KeyboardShortcutsDialogProps {
  onClose: () => void;
}

const ROWS: Array<{ keys: string[]; labelKey: MessageKey }> = [
  { keys: ['Space'], labelKey: 'shortcuts.playPause' },
  { keys: ['←', '→'], labelKey: 'shortcuts.seek' },
  { keys: ['Shift', '←/→'], labelKey: 'shortcuts.bar' },
  { keys: ['[', ']'], labelKey: 'shortcuts.markLoop' },
  { keys: ['L'], labelKey: 'shortcuts.loop' },
  { keys: ['R'], labelKey: 'shortcuts.repeatBar' },
  { keys: ['M'], labelKey: 'shortcuts.metronome' },
  { keys: ['Home'], labelKey: 'shortcuts.start' },
  { keys: ['?'], labelKey: 'shortcuts.help' },
];

/** Lists the playback and practice shortcuts while open. */
export function KeyboardShortcutsDialog({ onClose }: KeyboardShortcutsDialogProps) {
  const t = useT();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = [
        ...dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((element) => element.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-ink/40 px-4 pb-10 pt-[10vh]"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="mx-auto w-full max-w-md rounded-2xl border border-line bg-panel p-6 shadow-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="display text-2xl">
            {t('shortcuts.title')}
          </h2>
          <button ref={closeRef} type="button" className="btn btn-ghost" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
        <dl className="mt-5 divide-y divide-line">
          {ROWS.map((row) => (
            <div key={row.labelKey} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-sm text-ink2">{t(row.labelKey)}</dt>
              <dd className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                {row.keys.map((key) => (
                  <kbd
                    key={key}
                    className="rounded border border-line bg-panel-2 px-1.5 py-0.5 font-mono text-[0.68rem] text-ink2"
                  >
                    {key}
                  </kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
