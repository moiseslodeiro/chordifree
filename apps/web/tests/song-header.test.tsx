import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SongHeader } from '../src/components/SongHeader';
import { createDemoSong } from '../src/demo';
import { DEFAULT_PREFERENCES } from '../src/storage/preferences';

function setup(overrides: { reanalyzing?: boolean; reanalyzeProgress?: number | null } = {}) {
  const onCancelReanalyze = vi.fn();
  const song = createDemoSong(DEFAULT_PREFERENCES);
  render(
    <SongHeader
      song={song}
      sourceLabel="YouTube"
      saved
      dirty={false}
      editing={false}
      editingLyrics={false}
      performance={false}
      reanalyzing={overrides.reanalyzing ?? false}
      reanalyzeProgress={overrides.reanalyzeProgress ?? null}
      canCollaborate={false}
      hasPrintRows
      onBack={() => undefined}
      onOpenLibrary={() => undefined}
      onToggleEditing={() => undefined}
      onOpenDetails={() => undefined}
      onOpenSetlist={() => undefined}
      onTogglePerformance={() => undefined}
      onOpenShare={() => undefined}
      onShareNotice={() => undefined}
      onShareCollab={async () => null}
      onExportScore={() => undefined}
      onExportMidi={() => undefined}
      onExportChordPro={() => undefined}
      onReanalyze={() => undefined}
      onCancelReanalyze={onCancelReanalyze}
      onSave={() => undefined}
    />,
  );
  return { onCancelReanalyze };
}

describe('SongHeader', () => {
  it('shows reanalysis progress and lets the user cancel it', () => {
    const { onCancelReanalyze } = setup({ reanalyzing: true, reanalyzeProgress: 42 });

    expect(screen.getByRole('status')).toHaveTextContent('Reanalizando… 42%');
    expect(screen.getByRole('progressbar', { name: 'Progreso del análisis' })).toHaveAttribute(
      'aria-valuenow',
      '42',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancelReanalyze).toHaveBeenCalledTimes(1);
  });

  it('hides the progress block when the song is not reanalyzing', () => {
    setup();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  });
});
