import type { AccidentalPreference, ChordSegment, Notation } from '@chordifree/chords';

export type AnalysisSource =
  | { type: 'youtube'; videoId: string; title?: string }
  | { type: 'upload'; filename: string }
  | { type: 'sheet'; filename: string };

export interface VocalRegion {
  start: number;
  end: number;
}

/** A named stretch of the timeline: intro, verse, chorus, bridge or custom. */
export interface SongSection {
  label: string;
  start: number;
  end: number;
}

export interface AnalysisResult {
  source: AnalysisSource;
  duration: number;
  segments: ChordSegment[];
  beats?: number[];
  beatsPerBar?: number;
  vocalRegions?: VocalRegion[];
  analyzerVersion: string;
  createdAt: string;
}

export type AnalysisStatus = 'queued' | 'processing' | 'done' | 'error';

export interface AnalysisView {
  id: string;
  status: AnalysisStatus;
  progress: number;
  source?: AnalysisSource;
  result?: AnalysisResult;
  error?: { code: string; message: string };
}

export interface Song {
  id: string;
  title: string;
  /** Optional artist, separate from the title once the user edits details. */
  artist?: string;
  source: AnalysisSource;
  duration: number;
  segments: ChordSegment[];
  detectedSegments: ChordSegment[];
  beats?: number[];
  beatsPerBar?: number;
  /** Detected regions with sung vocals, used to align the lyrics. */
  vocalRegions?: VocalRegion[];
  /** Named song sections, auto-detected and user editable. */
  sections?: SongSection[];
  /** Virtual capo: chords are shown transposed -capo semitones. */
  capo?: number;
  /** Optional plain-text lyrics, with significant line breaks. */
  lyrics?: string;
  /** Visual horizontal offsets for lyric chord labels, in em, keyed by segment index. */
  lyricChordOffsets?: Record<string, number>;
  /** Visual lyric line overrides, keyed by segment index. */
  lyricChordLines?: Record<string, number>;
  analyzerVersion: string;
  transpose: number;
  notation: Notation;
  accidentalPreference: AccidentalPreference;
  createdAt: string;
  updatedAt: string;
  /** Set when the song is shared for collaborative editing. */
  collabId?: string;
}

export interface UserProfile {
  nickname: string;
  /** False when the nickname still comes from the Google account. */
  custom: boolean;
}

export interface CollabRevisionSummary {
  id: string;
  authorUid: string;
  authorNickname: string;
  createdAt: string;
}

export interface CollabShare {
  id: string;
  songId: string;
  ownerUid: string;
  ownerNickname: string;
  currentRevisionId: string;
  createdAt: string;
  updatedAt: string;
  /** Newest first. */
  revisions: CollabRevisionSummary[];
}

export interface CollabRevision extends CollabRevisionSummary {
  song: Song;
}

/** One completed analysis, used by the administrator activity viewer. */
export interface AnalysisLogEntry {
  id: string;
  uid: string;
  email: string;
  nickname: string;
  kind: 'youtube' | 'upload' | 'sheet';
  videoId?: string;
  filename?: string;
  title?: string;
  duration: number;
  chords: number;
  analyzerVersion: string;
  createdAt: string;
}

export interface Setlist {
  id: string;
  name: string;
  songIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CloudLibrarySnapshot {
  songs: Song[];
  setlists: Setlist[];
  /** Presentation preferences shared across devices, when present. */
  preferences?: Record<string, unknown>;
  /** Opaque server revision; empty when the user has never saved. */
  revision: string;
  updatedAt?: string;
}

export interface CloudLibraryPayload {
  songs: Song[];
  setlists: Setlist[];
  preferences?: Record<string, unknown>;
  baseRevision: string;
}

export interface CloudLibraryCurrent {
  songs: Song[];
  setlists: Setlist[];
  preferences?: Record<string, unknown>;
  revision: string;
}

export interface YoutubeSearchResult {
  videoId: string;
  title: string;
  uploader?: string;
  duration?: number;
  thumbnail: string;
  analyzed?: boolean;
}

export interface LyricsResult {
  lyrics: string;
  syncedLyrics?: string;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  source: 'lrclib';
}

export interface AuthUser {
  uid: string;
  email: string;
  name?: string;
  picture?: string;
}

export interface AccessEntry {
  email: string;
  addedAt: string;
  addedBy?: string;
}

export interface AuthConfig {
  mode: 'none' | 'google';
  clientId?: string;
}

export interface AuthMe {
  user: AuthUser;
  allowed: boolean;
  admin: boolean;
}

export interface DeleteAccountResult {
  deleted: boolean;
  songs: number;
  setlists: number;
  accessRemoved: boolean;
}

export type YoutubeMode = 'direct' | 'extractor' | 'hosted';

export interface RuntimeConfig {
  features: {
    cloudLibrary: boolean;
    youtube: YoutubeMode;
  };
}
