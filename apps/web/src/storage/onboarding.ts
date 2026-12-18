import { readEnvelope, writeEnvelope } from './envelope';
import { KEYS, type StorageLike } from './keys';

export interface OnboardingState {
  songGuideDismissed: boolean;
}

const DEFAULT_ONBOARDING: OnboardingState = { songGuideDismissed: false };

function isOnboarding(value: unknown): value is Partial<OnboardingState> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.songGuideDismissed === undefined ||
    typeof candidate.songGuideDismissed === 'boolean'
  );
}

export function loadOnboarding(storage: StorageLike): OnboardingState {
  const stored = readEnvelope(storage, KEYS.onboarding, isOnboarding);
  return {
    songGuideDismissed: stored?.songGuideDismissed === true,
  };
}

export function dismissSongGuide(storage: StorageLike): OnboardingState {
  const next: OnboardingState = { ...DEFAULT_ONBOARDING, songGuideDismissed: true };
  writeEnvelope(storage, KEYS.onboarding, next);
  return next;
}
