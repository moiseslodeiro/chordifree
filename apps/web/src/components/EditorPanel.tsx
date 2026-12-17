import { useEffect, useState } from 'react';
import {
  formatChordOrSilence,
  parseChordInput,
  transposeChord,
  type Accidental,
  type Chord,
  type ChordSegment,
  type Notation,
} from '@chordifree/chords';
import { MIN_SEGMENT_SECONDS } from '../editor/operations';
import { useEditor } from '../editor/useEditor';
import type { Song } from '../types';
import { ErrorBanner } from './ErrorBanner';
import { useT } from '../i18n';
import { useConfirm } from './ConfirmDialog';
import { SegmentTimeline } from './SegmentTimeline';

interface ChordFieldProps {
  value: string;
  onCommit: (text: string) => boolean;
}

function ChordField({ value, onCommit }: ChordFieldProps) {
  const t = useT();
  const [text, setText] = useState(value);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setText(value);
    setInvalid(false);
  }, [value]);

  return (
    <input
      type="text"
      className={`field font-display font-bold ${invalid ? 'border-danger' : ''}`}
      value={text}
      aria-label={t('editor.segmentChord')}
      aria-invalid={invalid}
      spellCheck={false}
      onChange={(event) => {
        setText(event.target.value);
        setInvalid(false);
      }}
      onBlur={() => setInvalid(!onCommit(text))}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}

interface TimeFieldProps {
  value: number;
  label: string;
  onCommit: (seconds: number) => void;
}

function TimeField({ value, label, onCommit }: TimeFieldProps) {
  const [text, setText] = useState(value.toFixed(2));

  useEffect(() => {
    setText(value.toFixed(2));
  }, [value]);

  const commit = () => {
    const seconds = Number(text);
    if (Number.isFinite(seconds)) onCommit(seconds);
    else setText(value.toFixed(2));
  };

  return (
    <label className="flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.12em] text-ink3">
      {label}
      <input
        type="number"
        min={0}
        step={0.1}
        className="field w-24 py-1.5 font-mono text-xs tabular-nums text-ink"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

interface EditorPanelProps {
  song: Song;
  notation: Notation;
  accidental: Accidental;
  onSave: (segments: ChordSegment[]) => void;
  onDiscard: () => void;
}

export function EditorPanel({ song, notation, accidental, onSave, onDiscard }: EditorPanelProps) {
  const t = useT();
  const confirm = useConfirm();
  const editor = useEditor(song.segments, song.duration);
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) editor.redo();
        else editor.undo();
      } else if (key === 'y') {
        event.preventDefault();
        editor.redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor.undo, editor.redo]);

  const displayChord = (chord: Chord | null): string =>
    formatChordOrSilence(
      chord ? transposeChord(chord, song.transpose) : null,
      notation,
      accidental,
    );

  const commitChord = (index: number, text: string): boolean => {
    const parsed = parseChordInput(text);
    if (!parsed.ok) {
      setInputError(parsed.error);
      return false;
    }
    setInputError(null);
    editor.updateChord(index, parsed.chord ? transposeChord(parsed.chord, -song.transpose) : null);
    return true;
  };

  const commitBoundary = (index: number, edge: 'start' | 'end', seconds: number) => {
    setInputError(null);
    editor.updateBoundary(index, edge, seconds);
  };

  const message = inputError ?? editor.error;

  return (
    <section
      className="rounded-xl border border-line bg-panel p-4 shadow-sm sm:p-5"
      aria-label={t('editor.aria')}
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="eyebrow">{t('editor.eyebrow')}</p>
          <h2 className="display mt-2 text-2xl">{t('editor.title')}</h2>
          <p className="mt-1 max-w-[52ch] text-xs leading-relaxed text-ink3">{t('editor.help')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn min-h-0 px-3 py-1.5 text-xs"
            onClick={editor.undo}
            disabled={!editor.canUndo}
          >
            {t('editor.undo')}
          </button>
          <button
            type="button"
            className="btn min-h-0 px-3 py-1.5 text-xs"
            onClick={editor.redo}
            disabled={!editor.canRedo}
          >
            {t('editor.redo')}
          </button>
          <button
            type="button"
            className="btn min-h-0 px-3 py-1.5 text-xs"
            onClick={() => {
              void confirm({
                title: t('editor.restore'),
                description: t('editor.restoreConfirm'),
                confirmLabel: t('editor.restore'),
              }).then((accepted) => {
                if (accepted) editor.restore();
              });
            }}
          >
            {t('editor.restore')}
          </button>
          <button type="button" className="btn min-h-0 px-3 py-1.5 text-xs" onClick={onDiscard}>
            {t('editor.discard')}
          </button>
          <button
            type="button"
            className="btn btn-primary min-h-0 px-3 py-1.5 text-xs"
            onClick={() => onSave(editor.segments)}
          >
            {t('editor.save')}
          </button>
        </div>
      </div>

      {message ? (
        <div className="mt-4">
          <ErrorBanner message={message} onDismiss={() => setInputError(null)} />
        </div>
      ) : null}

      <SegmentTimeline
        segments={editor.segments}
        duration={song.duration}
        notation={notation}
        accidental={accidental}
        onBoundaryChange={commitBoundary}
      />

      <ol className="mt-4 border-t border-line" aria-label={t('editor.segmentsAria')}>
        {editor.segments.map((segment, index) => {
          const following = editor.segments[index + 1];
          const canMerge = Boolean(following && Math.abs(segment.end - following.start) < 0.001);
          const canSplit = segment.end - segment.start >= MIN_SEGMENT_SECONDS * 2;

          return (
            <li
              key={`${index}-${segment.start}-${segment.end}`}
              className="border-b border-line py-3"
            >
              <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                <span className="hidden w-7 shrink-0 pb-1.5 font-mono text-[0.62rem] tracking-[0.1em] text-ink3 sm:block">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <TimeField
                  label={t('editor.start')}
                  value={segment.start}
                  onCommit={(seconds) => commitBoundary(index, 'start', seconds)}
                />
                <TimeField
                  label={t('editor.end')}
                  value={segment.end}
                  onCommit={(seconds) => commitBoundary(index, 'end', seconds)}
                />
                <div className="min-w-[9rem] flex-1 space-y-1">
                  <span className="eyebrow block">{t('editor.chord')}</span>
                  <ChordField
                    value={displayChord(segment.chord)}
                    onCommit={(text) => commitChord(index, text)}
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    className="btn btn-ghost min-h-0 px-2 py-1 text-xs"
                    onClick={() => {
                      setInputError(null);
                      editor.updateChord(index, null);
                    }}
                  >
                    {t('common.silence')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-0 px-2 py-1 text-xs"
                    disabled={!canSplit}
                    onClick={() => {
                      setInputError(null);
                      editor.split(index, (segment.start + segment.end) / 2);
                    }}
                  >
                    {t('editor.split')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-0 px-2 py-1 text-xs"
                    disabled={!canMerge}
                    onClick={() => {
                      setInputError(null);
                      editor.merge(index);
                    }}
                  >
                    {t('editor.merge')}
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="mt-3 font-mono text-[0.62rem] uppercase leading-relaxed tracking-[0.12em] text-ink3">
        {t('editor.minDuration', { seconds: MIN_SEGMENT_SECONDS })} {t('editor.minDurationTail')}
      </p>
    </section>
  );
}
