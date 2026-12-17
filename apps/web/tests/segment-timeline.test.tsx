import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseChord, type ChordSegment } from '@chordifree/chords';
import { SegmentTimeline } from '../src/components/SegmentTimeline';

const segments: ChordSegment[] = [
  { start: 0, end: 4, chord: parseChord('C') },
  { start: 4, end: 8, chord: parseChord('G') },
];

function setup() {
  const onBoundaryChange = vi.fn();
  render(
    <SegmentTimeline
      segments={segments}
      duration={8}
      notation="english"
      accidental="sharp"
      onBoundaryChange={onBoundaryChange}
    />,
  );
  return { onBoundaryChange };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SegmentTimeline', () => {
  it('shows the chord of every segment and a handle per boundary', () => {
    setup();
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.getByText('G')).toBeInTheDocument();
    expect(screen.getByTestId('segment-boundary-0')).toHaveAccessibleName('Ajustar corte en 00:00');
    expect(screen.getByTestId('segment-boundary-1')).toHaveAccessibleName('Ajustar corte en 00:04');
    expect(screen.getByTestId('segment-boundary-2')).toHaveAccessibleName('Ajustar corte en 00:08');
  });

  it('moves a boundary with the keyboard in quarter-second steps', () => {
    const { onBoundaryChange } = setup();
    const handle = screen.getByTestId('segment-boundary-1');

    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onBoundaryChange).toHaveBeenLastCalledWith(0, 'end', 4.25);

    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    expect(onBoundaryChange).toHaveBeenLastCalledWith(0, 'end', 3.5);
  });

  it('does not move a boundary past the minimum segment duration', () => {
    const { onBoundaryChange } = setup();
    const handle = screen.getByTestId('segment-boundary-0');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onBoundaryChange).not.toHaveBeenCalled();

    const last = screen.getByTestId('segment-boundary-2');
    fireEvent.keyDown(last, { key: 'ArrowRight' });
    expect(onBoundaryChange).not.toHaveBeenCalled();
  });

  it('drags a boundary and commits one change on release', () => {
    const { onBoundaryChange } = setup();
    const track = screen.getByTestId('segment-timeline');
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 72,
      width: 800,
      height: 72,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    const handle = screen.getByTestId('segment-boundary-1');

    fireEvent.pointerDown(handle, { clientX: 400, pointerId: 1 });
    expect(onBoundaryChange).not.toHaveBeenCalled();

    fireEvent.pointerMove(handle, { clientX: 500, pointerId: 1 });
    expect(onBoundaryChange).not.toHaveBeenCalled();
    expect(handle).toHaveAttribute('data-dragging', 'true');

    fireEvent.pointerUp(handle, { clientX: 500, pointerId: 1 });
    expect(onBoundaryChange).toHaveBeenCalledTimes(1);
    expect(onBoundaryChange).toHaveBeenCalledWith(0, 'end', 5);
  });

  it('clamps a drag to the current segment limits', () => {
    const { onBoundaryChange } = setup();
    const track = screen.getByTestId('segment-timeline');
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 72,
      width: 800,
      height: 72,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    const handle = screen.getByTestId('segment-boundary-1');

    fireEvent.pointerDown(handle, { clientX: 400, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 790, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 790, pointerId: 1 });
    expect(onBoundaryChange).toHaveBeenLastCalledWith(0, 'end', 7.75);
  });
});
