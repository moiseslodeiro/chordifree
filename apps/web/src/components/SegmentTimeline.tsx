import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  formatChordOrSilence,
  formatTime,
  type Accidental,
  type ChordSegment,
  type Notation,
} from '@chordifree/chords';
import { MIN_SEGMENT_SECONDS } from '../editor/operations';
import { useT } from '../i18n';

interface Boundary {
  segmentIndex: number;
  edge: 'start' | 'end';
  time: number;
  min: number;
  max: number;
}

interface SegmentTimelineProps {
  segments: ChordSegment[];
  duration: number;
  notation: Notation;
  accidental: Accidental;
  onBoundaryChange: (segmentIndex: number, edge: 'start' | 'end', time: number) => void;
}

interface DragState {
  boundary: Boundary;
  time: number;
  pointerId: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTime(value: number): number {
  return Math.round(value * 100) / 100;
}

function boundaryFor(
  segments: ChordSegment[],
  duration: number,
  segmentIndex: number,
  edge: 'start' | 'end',
): Boundary | null {
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (!first || !last || segmentIndex < 0 || segmentIndex >= segments.length) return null;
  const segment = segments[segmentIndex]!;
  if (edge === 'start') {
    if (segmentIndex !== 0) return null;
    return {
      segmentIndex,
      edge,
      time: segment.start,
      min: 0,
      max: Math.max(0, segment.end - MIN_SEGMENT_SECONDS),
    };
  }
  const following = segments[segmentIndex + 1];
  const max = following ? following.end - MIN_SEGMENT_SECONDS : duration;
  return {
    segmentIndex,
    edge,
    time: segment.end,
    min: segment.start + MIN_SEGMENT_SECONDS,
    max: Math.max(segment.start + MIN_SEGMENT_SECONDS, max),
  };
}

function boundariesFor(segments: ChordSegment[], duration: number): Boundary[] {
  if (segments.length === 0) return [];
  const boundaries: Boundary[] = [];
  const first = boundaryFor(segments, duration, 0, 'start');
  if (first) boundaries.push(first);
  for (let index = 0; index < segments.length; index += 1) {
    const boundary = boundaryFor(segments, duration, index, 'end');
    if (boundary) boundaries.push(boundary);
  }
  return boundaries;
}

function applyBoundary(
  segments: ChordSegment[],
  boundary: Boundary,
  time: number,
): ChordSegment[] {
  return segments.map((segment, index) => {
    if (index === boundary.segmentIndex) {
      return boundary.edge === 'start' ? { ...segment, start: time } : { ...segment, end: time };
    }
    if (boundary.edge === 'end' && index === boundary.segmentIndex + 1) {
      return { ...segment, start: time };
    }
    return segment;
  });
}

/**
 * Proportional segment strip for editing boundaries directly: drag a divider
 * or focus it and use the arrow keys. One drag commits one undo step.
 */
export function SegmentTimeline({
  segments,
  duration,
  notation,
  accidental,
  onBoundaryChange,
}: SegmentTimelineProps) {
  const t = useT();
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const boundaries = useMemo(() => boundariesFor(segments, duration), [segments, duration]);
  const preview = useMemo(
    () => (drag ? applyBoundary(segments, drag.boundary, drag.time) : segments),
    [segments, drag],
  );
  const previewBoundaries = useMemo(
    () => boundariesFor(preview, duration),
    [preview, duration],
  );

  const timeAtPointer = (event: PointerEvent<HTMLButtonElement>): number | null => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || duration <= 0) return null;
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    return roundTime(ratio * duration);
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, boundary: Boundary) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture is a convenience; dragging still works without it.
    }
    const time = clamp(timeAtPointer(event) ?? boundary.time, boundary.min, boundary.max);
    setDrag({ boundary, time: roundTime(time), pointerId: event.pointerId });
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const pointerTime = timeAtPointer(event);
    if (pointerTime === null) return;
    const time = roundTime(clamp(pointerTime, drag.boundary.min, drag.boundary.max));
    if (time !== drag.time) setDrag({ ...drag, time });
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    try {
      event.currentTarget.releasePointerCapture?.(drag.pointerId);
    } catch {
      // Capture may already be released.
    }
    const pointerTime = timeAtPointer(event);
    const time = roundTime(
      clamp(pointerTime ?? drag.time, drag.boundary.min, drag.boundary.max),
    );
    setDrag(null);
    if (Math.abs(time - drag.boundary.time) > 0.001) {
      onBoundaryChange(drag.boundary.segmentIndex, drag.boundary.edge, time);
    }
  };

  const nudge = (event: KeyboardEvent<HTMLButtonElement>, boundary: Boundary) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.shiftKey ? 0.5 : 0.25;
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const next = roundTime(clamp(boundary.time + direction * step, boundary.min, boundary.max));
    if (Math.abs(next - boundary.time) > 0.001) {
      onBoundaryChange(boundary.segmentIndex, boundary.edge, next);
    }
  };

  if (segments.length === 0 || duration <= 0) return null;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="eyebrow">{t('editor.timeline')}</span>
        <span className="text-xs text-ink3">{t('editor.timelineHint')}</span>
      </div>
      <div
        ref={trackRef}
        data-testid="segment-timeline"
        className="segment-timeline mt-2"
        role="group"
        aria-label={t('editor.timelineAria')}
      >
        {preview.map((segment, index) => {
          const left = (segment.start / duration) * 100;
          const width = ((segment.end - segment.start) / duration) * 100;
          return (
            <div
              key={`${index}-${segment.start}`}
              className="segment-timeline-block"
              style={{ left: `${left}%`, width: `${width}%` }}
              title={`${formatTime(segment.start)}–${formatTime(segment.end)}`}
            >
              <span className="segment-timeline-chord">
                {formatChordOrSilence(segment.chord, notation, accidental)}
              </span>
              <span className="segment-timeline-time">{formatTime(segment.start)}</span>
            </div>
          );
        })}
        {boundaries.map((boundary, boundaryIndex) => {
          const time = previewBoundaries[boundaryIndex]?.time ?? boundary.time;
          const dragging =
            drag !== null &&
            drag.boundary.segmentIndex === boundary.segmentIndex &&
            drag.boundary.edge === boundary.edge;
          return (
            <button
              key={`${boundary.segmentIndex}-${boundary.edge}`}
              type="button"
              className="segment-timeline-handle"
              style={{ left: `${(time / duration) * 100}%` }}
              data-testid={`segment-boundary-${boundaryIndex}`}
              data-dragging={dragging ? 'true' : undefined}
              aria-label={t('editor.timelineHandle', { time: formatTime(time) })}
              title={t('editor.timelineHint')}
              onPointerDown={(event) => startDrag(event, boundary)}
              onPointerMove={moveDrag}
              onPointerUp={finishDrag}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(event) => nudge(event, boundary)}
            />
          );
        })}
      </div>
    </div>
  );
}
