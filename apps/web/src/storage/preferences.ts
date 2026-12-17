import type { GridView, Instrument, Language, Preferences, Theme } from '../types';
import { readEnvelope, writeEnvelope } from './envelope';
import { KEYS, type StorageLike } from './keys';

export const DEFAULT_PREFERENCES: Preferences = {
  notation: 'english',
  accidentalPreference: 'auto',
  transpose: 0,
  simplifyChords: false,
  reduceChords: false,
  reduceChordsMax: false,
  instrument: 'guitar',
  gridView: 'beats',
  theme: 'light',
  language: 'en',
};

const INSTRUMENTS: Instrument[] = ['guitar', 'piano', 'ukelele'];
const GRID_VIEWS: GridView[] = ['beats', 'list', 'bars', 'lyrics'];
const THEMES: Theme[] = ['light', 'dark'];
const LANGUAGES: Language[] = ['en', 'es'];
const NOTATIONS: Preferences['notation'][] = ['english', 'spanish'];
const ACCIDENTAL_PREFERENCES: Preferences['accidentalPreference'][] = ['auto', 'sharp', 'flat'];

function clampTranspose(value: number): number {
  return Math.max(-11, Math.min(11, Math.trunc(value)));
}

function isOptionalOneOf(value: unknown, allowed: readonly unknown[]): boolean {
  return value === undefined || allowed.includes(value);
}

function hasValidCoreFields(candidate: Record<string, unknown>): boolean {
  return (
    isOptionalOneOf(candidate.notation, NOTATIONS) &&
    isOptionalOneOf(candidate.accidentalPreference, ACCIDENTAL_PREFERENCES) &&
    (candidate.transpose === undefined || typeof candidate.transpose === 'number') &&
    (candidate.simplifyChords === undefined || typeof candidate.simplifyChords === 'boolean') &&
    (candidate.reduceChords === undefined || typeof candidate.reduceChords === 'boolean') &&
    (candidate.reduceChordsMax === undefined || typeof candidate.reduceChordsMax === 'boolean')
  );
}

function hasValidOptionFields(candidate: Record<string, unknown>): boolean {
  return (
    isOptionalOneOf(candidate.instrument, INSTRUMENTS) &&
    isOptionalOneOf(candidate.gridView, GRID_VIEWS) &&
    isOptionalOneOf(candidate.theme, THEMES) &&
    isOptionalOneOf(candidate.language, LANGUAGES)
  );
}

function isPreferences(value: unknown): value is Partial<Preferences> {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return hasValidCoreFields(candidate) && hasValidOptionFields(candidate);
}

function validNotation(value: unknown): Preferences['notation'] | undefined {
  return value === 'english' || value === 'spanish' ? value : undefined;
}

function validAccidental(value: unknown): Preferences['accidentalPreference'] | undefined {
  return value === 'auto' || value === 'sharp' || value === 'flat' ? value : undefined;
}

function applyTypedPreferences(
  candidate: Partial<Preferences>,
  result: Partial<Preferences>,
): void {
  if (typeof candidate.transpose === 'number') result.transpose = clampTranspose(candidate.transpose);
  if (typeof candidate.simplifyChords === 'boolean') result.simplifyChords = candidate.simplifyChords;
  if (typeof candidate.reduceChords === 'boolean') result.reduceChords = candidate.reduceChords;
  if (typeof candidate.reduceChordsMax === 'boolean')
    result.reduceChordsMax = candidate.reduceChordsMax;
  if (result.reduceChords === false) result.reduceChordsMax = false;
}

/** Validates the preference fields present in an unknown object, such as a cloud snapshot. */
export function parsePreferences(value: unknown): Partial<Preferences> {
  if (!isPreferences(value)) return {};
  const result: Partial<Preferences> = {};
  const notation = validNotation(value.notation);
  if (notation) result.notation = notation;
  const accidental = validAccidental(value.accidentalPreference);
  if (accidental) result.accidentalPreference = accidental;
  applyTypedPreferences(value, result);
  if (value.instrument) result.instrument = value.instrument;
  if (value.gridView) result.gridView = value.gridView;
  if (value.theme) result.theme = value.theme;
  if (value.language) result.language = value.language;
  return result;
}

export function loadPreferences(storage: StorageLike): Preferences {
  const stored = readEnvelope(storage, KEYS.preferences, isPreferences);
  if (!stored) return { ...DEFAULT_PREFERENCES };
  return {
    notation: stored.notation === 'spanish' ? 'spanish' : 'english',
    accidentalPreference:
      stored.accidentalPreference === 'sharp' || stored.accidentalPreference === 'flat'
        ? stored.accidentalPreference
        : 'auto',
    transpose: typeof stored.transpose === 'number' ? clampTranspose(stored.transpose) : 0,
    simplifyChords: stored.simplifyChords === true,
    reduceChords: stored.reduceChords === true,
    reduceChordsMax: stored.reduceChords === true && stored.reduceChordsMax === true,
    instrument: stored.instrument ?? DEFAULT_PREFERENCES.instrument,
    gridView: stored.gridView ?? DEFAULT_PREFERENCES.gridView,
    theme: stored.theme ?? DEFAULT_PREFERENCES.theme,
    language: stored.language === 'es' ? 'es' : 'en',
  };
}

export function savePreferences(storage: StorageLike, preferences: Preferences): void {
  writeEnvelope(storage, KEYS.preferences, preferences);
}
