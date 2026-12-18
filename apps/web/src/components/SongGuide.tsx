import { useT } from '../i18n';

interface SongGuideProps {
  onDismiss: () => void;
}

/** First-visit hints inside a song; the user can dismiss it permanently. */
export function SongGuide({ onDismiss }: SongGuideProps) {
  const t = useT();

  return (
    <section
      data-testid="song-guide"
      aria-label={t('song.guideAria')}
      className="rounded-xl border border-accent/40 bg-accent/[0.06] px-4 py-3 text-ink shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow text-accent">{t('song.guideEyebrow')}</p>
          <h2 className="mt-1 font-display text-base font-bold leading-tight text-ink">
            {t('song.guideTitle')}
          </h2>
        </div>
        <button
          type="button"
          className="btn btn-ghost min-h-0 px-2 py-1 text-xs"
          onClick={onDismiss}
        >
          {t('song.guideDismiss')}
        </button>
      </div>
      <ol className="mt-3 grid gap-2 text-xs leading-relaxed text-ink2 sm:grid-cols-3">
        <li className="border-l-2 border-accent/50 pl-2.5">{t('song.guideStep1')}</li>
        <li className="border-l-2 border-accent/50 pl-2.5">{t('song.guideStep2')}</li>
        <li className="border-l-2 border-accent/50 pl-2.5">{t('song.guideStep3')}</li>
      </ol>
    </section>
  );
}
