import { describe, expect, it } from 'vitest';
import { createMemoryStorage, KEYS } from '../src/storage/keys';
import { dismissSongGuide, loadOnboarding } from '../src/storage/onboarding';

describe('onboarding state', () => {
  it('starts with the song guide visible and remembers dismissal', () => {
    const storage = createMemoryStorage();
    expect(loadOnboarding(storage)).toEqual({ songGuideDismissed: false });

    dismissSongGuide(storage);
    expect(loadOnboarding(storage)).toEqual({ songGuideDismissed: true });
    expect(storage.getItem(KEYS.onboarding)).toContain('"songGuideDismissed":true');
  });

  it('ignores corrupt onboarding data', () => {
    const storage = createMemoryStorage();
    storage.setItem(KEYS.onboarding, '{broken');
    expect(loadOnboarding(storage)).toEqual({ songGuideDismissed: false });
  });
});
