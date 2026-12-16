import type { CloudLibraryCurrent } from '@chordifree/contracts';

/**
 * Raised when the server revision moved since this device last read it. The
 * caller merges `current` with its own copy and retries; it never overwrites
 * another device's write.
 */
export class CloudLibraryConflictError extends Error {
  constructor(readonly current: CloudLibraryCurrent) {
    super('The cloud library changed on another device');
    this.name = 'CloudLibraryConflictError';
  }
}

export function isCloudLibraryConflict(error: unknown): error is CloudLibraryConflictError {
  return error instanceof CloudLibraryConflictError;
}
