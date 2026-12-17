import { randomUUID } from 'node:crypto';
import type { Firestore } from '@google-cloud/firestore';
import { ApiError } from '../errors';

export interface CloudLibraryData {
  songs: Array<Record<string, unknown>>;
  setlists: Array<Record<string, unknown>>;
  /** Shared presentation preferences; absent for accounts that never saved them. */
  preferences?: Record<string, unknown>;
  /**
   * Opaque token for the stored snapshot. Empty when the user has never saved.
   * The route hands it to the client and requires it back on every write.
   */
  revision: string;
}

/** Thrown when a write carries a revision that is no longer current. */
export class CloudLibraryConflict extends Error {
  constructor(readonly current: CloudLibraryData) {
    super('The cloud library changed since it was read');
    this.name = 'CloudLibraryConflict';
  }
}

export interface CloudLibraryStore {
  load(uid: string): Promise<CloudLibraryData>;
  /**
   * Replaces the snapshot only when `baseRevision` matches the stored revision,
   * so a device that has not seen the latest write cannot overwrite it.
   */
  replace(
    uid: string,
    data: Pick<CloudLibraryData, 'songs' | 'setlists' | 'preferences'>,
    baseRevision: string,
  ): Promise<{ revision: string }>;
  clear(uid: string): Promise<{ songs: number; setlists: number }>;
}

const BATCH_LIMIT = 400;
const READ_ATTEMPTS = 5;

function emptyLibrary(): CloudLibraryData {
  return { songs: [], setlists: [], revision: '' };
}

export class MemoryCloudLibraryStore implements CloudLibraryStore {
  private readonly users = new Map<string, CloudLibraryData>();

  async load(uid: string): Promise<CloudLibraryData> {
    const data = this.users.get(uid);
    if (!data) return emptyLibrary();
    return {
      songs: [...data.songs],
      setlists: [...data.setlists],
      ...(data.preferences ? { preferences: { ...data.preferences } } : {}),
      revision: data.revision,
    };
  }

  async replace(
    uid: string,
    data: Pick<CloudLibraryData, 'songs' | 'setlists' | 'preferences'>,
    baseRevision: string,
  ): Promise<{ revision: string }> {
    const current = await this.load(uid);
    if (current.revision !== baseRevision) {
      throw new CloudLibraryConflict(current);
    }
    const revision = randomUUID();
    const preferences = data.preferences ?? current.preferences;
    this.users.set(uid, {
      songs: [...data.songs],
      setlists: [...data.setlists],
      ...(preferences ? { preferences: { ...preferences } } : {}),
      revision,
    });
    return { revision };
  }

  async clear(uid: string): Promise<{ songs: number; setlists: number }> {
    const data = this.users.get(uid);
    this.users.delete(uid);
    return { songs: data?.songs.length ?? 0, setlists: data?.setlists.length ?? 0 };
  }
}

export class FirestoreCloudLibraryStore implements CloudLibraryStore {
  constructor(
    private readonly firestore: Firestore,
    private readonly collection = 'chordifree_users',
  ) {}

  /**
   * Reads the root revision before and after the collections: if it moved in
   * between, the read is retried so the returned revision and items always
   * belong to the same snapshot.
   */
  async load(uid: string): Promise<CloudLibraryData> {
    for (let attempt = 0; attempt < READ_ATTEMPTS; attempt += 1) {
      const data = await this.loadOnce(uid);
      if (data) return data;
    }
    throw new ApiError('CONFLICT', 'The cloud library is changing. Retry the request.');
  }

  private async loadOnce(uid: string): Promise<CloudLibraryData | null> {
    const root = this.firestore.collection(this.collection).doc(uid);
    const beforeDoc = await root.get();
    const before = readRevision(beforeDoc);
    const [songs, setlists] = await Promise.all([
      root.collection('songs').get(),
      root.collection('setlists').get(),
    ]);
    const afterDoc = await root.get();
    const after = readRevision(afterDoc);
    if (before !== after) return null;
    const rawPreferences = afterDoc.get('preferences');
    const preferences =
      rawPreferences && typeof rawPreferences === 'object' && !Array.isArray(rawPreferences)
        ? (rawPreferences as Record<string, unknown>)
        : undefined;
    return {
      songs: readItems(songs, before),
      setlists: readItems(setlists, before),
      ...(preferences ? { preferences } : {}),
      revision: before,
    };
  }

  /**
   * Writes the next snapshot under its own revision, then flips the root
   * pointer in a transaction only if `baseRevision` is still current. Readers
   * filter items by the root revision, so a snapshot is never visible until
   * every item exists, and a writer that loses the transaction leaves no
   * reachable change.
   */
  async replace(
    uid: string,
    data: Pick<CloudLibraryData, 'songs' | 'setlists' | 'preferences'>,
    baseRevision: string,
  ): Promise<{ revision: string }> {
    const root = this.firestore.collection(this.collection).doc(uid);
    const revision = randomUUID();
    const songs = normalizeItems(data.songs);
    const setlists = normalizeItems(data.setlists);

    try {
      await this.writeItems(root.collection('songs'), songs, revision);
      await this.writeItems(root.collection('setlists'), setlists, revision);
      await this.firestore.runTransaction(async (transaction) => {
        const meta = await transaction.get(root);
        if (readRevision(meta) !== baseRevision) {
          throw new StaleRevision();
        }
        transaction.set(
          root,
          {
            revision,
            updatedAt: new Date().toISOString(),
            ...(data.preferences !== undefined ? { preferences: data.preferences } : {}),
          },
          { merge: true },
        );
      });
    } catch (error) {
      await this.deleteRevision(root, revision).catch(() => undefined);
      if (error instanceof StaleRevision) {
        throw new CloudLibraryConflict(await this.load(uid));
      }
      throw error;
    }

    // The replaced snapshot is unreachable now; drop its documents.
    await this.deleteRevision(root, baseRevision).catch(() => undefined);
    return { revision };
  }

  async clear(uid: string): Promise<{ songs: number; setlists: number }> {
    const data = await this.load(uid);
    const root = this.firestore.collection(this.collection).doc(uid);
    await root.set(
      { revision: randomUUID(), updatedAt: new Date().toISOString() },
      { merge: true },
    );
    await this.deleteMatching(root.collection('songs'), () => true);
    await this.deleteMatching(root.collection('setlists'), () => true);
    return { songs: data.songs.length, setlists: data.setlists.length };
  }

  private async writeItems(
    collection: FirebaseFirestore.CollectionReference,
    values: Array<Record<string, unknown>>,
    revision: string,
  ): Promise<void> {
    for (let index = 0; index < values.length; index += BATCH_LIMIT) {
      const batch = this.firestore.batch();
      for (const value of values.slice(index, index + BATCH_LIMIT)) {
        batch.set(collection.doc(), {
          revision,
          data: value,
          updatedAt:
            typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
        });
      }
      await batch.commit();
    }
  }

  private async deleteRevision(
    root: FirebaseFirestore.DocumentReference,
    revision: string,
  ): Promise<void> {
    await this.deleteMatching(root.collection('songs'), (doc) => readRevision(doc) === revision);
    await this.deleteMatching(
      root.collection('setlists'),
      (doc) => readRevision(doc) === revision,
    );
  }

  private async deleteMatching(
    collection: FirebaseFirestore.CollectionReference,
    matches: (doc: FirebaseFirestore.DocumentSnapshot) => boolean,
  ): Promise<void> {
    const existing = await collection.get();
    const refs = existing.docs.filter(matches).map((doc) => doc.ref);
    for (let index = 0; index < refs.length; index += BATCH_LIMIT) {
      const batch = this.firestore.batch();
      for (const ref of refs.slice(index, index + BATCH_LIMIT)) batch.delete(ref);
      await batch.commit();
    }
  }
}

/** Internal marker: the transaction saw a revision different from `baseRevision`. */
class StaleRevision extends Error {}

function normalizeItems(
  values: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  const next = new Map<string, Record<string, unknown>>();
  for (const value of values) {
    const id = String(value.id ?? '');
    if (!id || id.includes('/')) {
      throw new ApiError('INVALID_REQUEST', 'Cloud items need a valid id');
    }
    next.set(id, value);
  }
  return [...next.values()];
}

function readItems(
  snapshot: FirebaseFirestore.QuerySnapshot,
  revision: string,
): Array<Record<string, unknown>> {
  return snapshot.docs
    .filter((doc) => readRevision(doc) === revision)
    .map((doc) => doc.get('data') as Record<string, unknown> | undefined)
    .filter((value): value is Record<string, unknown> => Boolean(value));
}

/** Items written before revisioning have no field; they belong to revision `""`. */
function readRevision(doc: FirebaseFirestore.DocumentSnapshot): string {
  const value = doc.get('revision');
  return typeof value === 'string' ? value : '';
}
