import { fireEvent, render, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSongKeyboard, type SongKeyboardOptions } from '../src/hooks/useSongKeyboard';
import { FakePlayerAdapter } from '../src/player/fake';
import { PlaybackClock } from '../src/sync/clock';

const beats = Array.from({ length: 20 }, (_, index) => index);

function setup(time = 0, options: SongKeyboardOptions = {}, duration = 30) {
  const adapter = new FakePlayerAdapter(time, false);
  const clock = new PlaybackClock(adapter);
  const onLoopChange = vi.fn();
  const onMetronomeChange = vi.fn();
  const onRepeatBar = vi.fn();
  const onShowShortcuts = vi.fn();
  const value: SongKeyboardOptions = {
    beats,
    beatsPerBar: 4,
    loopA: null,
    loopB: null,
    loopEnabled: false,
    metronome: false,
    onLoopChange,
    onMetronomeChange,
    onRepeatBar,
    onShowShortcuts,
    ...options,
  };
  const rendered = renderHook(() => useSongKeyboard(adapter, clock, duration, value));
  return {
    adapter,
    clock,
    onLoopChange,
    onMetronomeChange,
    onRepeatBar,
    onShowShortcuts,
    value,
    ...rendered,
  };
}

describe('useSongKeyboard', () => {
  it('toggles playback with Space and ignores forms and modifiers', () => {
    const { adapter } = setup();
    const { getByTestId } = render(<input data-testid="title" />);

    fireEvent.keyDown(getByTestId('title'), { code: 'Space', key: ' ' });
    expect(adapter.isPlaying()).toBe(false);

    fireEvent.keyDown(window, { code: 'Space', key: ' ', ctrlKey: true });
    expect(adapter.isPlaying()).toBe(false);

    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(adapter.isPlaying()).toBe(true);

    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(adapter.isPlaying()).toBe(false);
  });

  it('seeks five seconds with arrows and moves a bar with Shift', () => {
    const { adapter } = setup(6);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(adapter.getCurrentTime()).toBe(11);

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(adapter.getCurrentTime()).toBe(6);

    fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true });
    expect(adapter.getCurrentTime()).toBe(8);

    fireEvent.keyDown(window, { key: 'ArrowLeft', shiftKey: true });
    expect(adapter.getCurrentTime()).toBe(4);

    fireEvent.keyDown(window, { key: 'Home' });
    expect(adapter.getCurrentTime()).toBe(0);
  });

  it('marks the loop on the current bar with brackets', () => {
    const { onLoopChange } = setup(5);

    fireEvent.keyDown(window, { key: '[' });
    expect(onLoopChange).toHaveBeenLastCalledWith({ loopA: 4, loopB: null });

    fireEvent.keyDown(window, { key: ']' });
    expect(onLoopChange).toHaveBeenLastCalledWith({ loopB: 8, loopA: 4 });
  });

  it('toggles the loop and jumps to A when the cursor is outside', () => {
    const { adapter, onLoopChange, rerender, value } = setup(12, {
      loopA: 4,
      loopB: 8,
    });

    fireEvent.keyDown(window, { key: 'l' });
    expect(adapter.getCurrentTime()).toBe(4);
    expect(onLoopChange).toHaveBeenLastCalledWith({ loopEnabled: true });

    rerender();
    value.loopEnabled = true;
    fireEvent.keyDown(window, { key: 'L' });
    expect(onLoopChange).toHaveBeenLastCalledWith({ loopEnabled: false });
  });

  it('starts play at A when Space is pressed outside the loop range', () => {
    const { adapter } = setup(12, { loopA: 4, loopB: 8, loopEnabled: true });

    fireEvent.keyDown(window, { code: 'Space', key: ' ' });

    expect(adapter.getCurrentTime()).toBe(4);
    expect(adapter.isPlaying()).toBe(true);
  });

  it('repeats the current bar with R', () => {
    const { onRepeatBar } = setup();

    fireEvent.keyDown(window, { key: 'r' });
    expect(onRepeatBar).toHaveBeenCalledTimes(1);
  });

  it('toggles the metronome with M and opens shortcuts with ?', () => {
    const { onMetronomeChange, onShowShortcuts } = setup();

    fireEvent.keyDown(window, { key: 'm' });
    expect(onMetronomeChange).toHaveBeenLastCalledWith(true);

    fireEvent.keyDown(window, { key: '?' });
    expect(onShowShortcuts).toHaveBeenCalledTimes(1);
  });

  it('does not toggle the metronome without audio duration', () => {
    const { onMetronomeChange } = setup(0, {}, 0);

    fireEvent.keyDown(window, { key: 'm' });
    expect(onMetronomeChange).not.toHaveBeenCalled();
  });
});
