import { randomUUID } from 'node:crypto';
import type { Firestore } from '@google-cloud/firestore';
import { ApiError } from '../errors';

export interface CloudLibraryData {
  songs: Array<Record<string, unknown>>;
  setlists: Array<Record<string, unknown>>;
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
    data: Pick<CloudLibraryData, 'songs' | 'setlists'>,
    baseRevision: string,
  ): Promise<{ revision: string }>;
  clear(uid: string): Promise<{ songs: number; setlists: number }>;
}

function emptyLibrary(): CloudLibraryData {
  return { songs: [], setlists: [], revision: '' };
}

export class MemoryCloudLibraryStore implements CloudLibraryStore {
  private readonly users = new Map<string, CloudLibraryData>();

  async load(uid: string): Promise<CloudLibraryData> {
    const data = this.users.get(uid);
    return data
      ? { songs: [...data.songs], setlists: [...data.setlists], revision: data.revision }
      : emptyLibrary();
  }

  async replace(
    uid: string,
    data: Pick<CloudLibraryData, 'songs' | 'setlists'>,
    baseRevision: string,
  ): Promise<{ revision: string }> {
    const current = await this.load(uid);
    if (current.revision !== baseRevision) {
      throw new CloudLibraryConflict(current);
    }
    const revision = randomUUID();
    this.users.set(uid, {
      songs: [...data.songs],
      setlists: [...data.setlists],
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

  async load(uid: string): Promise<CloudLibraryData> {
    const root = this.firestore.collection(this.collection).doc(uid);
    const [meta, songs, setlists] = await Promise.all([
      root.get(),
      root.collection('songs').get(),
      root.collection('setlists').get(),
    ]);
    return {
      songs: this.readItems(songs),
      setlists: this.readItems(setlists),
      revision: readRevision(meta),
    };
  }

  async replace(
    uid: string,
    data: Pick<CloudLibraryData, 'songs' | 'setlists'>,
    baseRevision: string,
  ): Promise<{ revision: string }> {
    const root = this.firestore.collection(this.collection).doc(uid);
    const revision = randomUUID();

    try {
      // The transaction is the concurrency gate: only one writer can move the
      // revision from `baseRevision` to its own. The data batches below run
      // after it, as they already did before this change.
      await this.firestore.runTransaction(async (transaction) => {
        const meta = await transaction.get(root);
        if (readRevision(meta) !== baseRevision) {
          throw new StaleRevision();
        }
        transaction.set(
          root,
          { revision, updatedAt: new Date().toISOString() },
          { merge: true },
        );
      });
    } catch (error) {
      if (error instanceof StaleRevision) {
        throw new CloudLibraryConflict(await this.load(uid));
      }
      throw error;
    }

    await this.replaceCollection(root.collection('songs'), data.songs);
    await this.replaceCollection(root.collection('setlists'), data.setlists);
    return { revision };
  }

  async clear(uid: string): Promise<{ songs: number; setlists: number }> {
    const data = await this.load(uid);
    const root = this.firestore.collection(this.collection).doc(uid);
    await this.replaceCollection(root.collection('songs'), []);
    await this.replaceCollection(root.collection('setlists'), []);
    await root.delete().catch(() => undefined);
    return { songs: data.songs.length, setlists: data.setlists.length };
  }

  private readItems(
    snapshot: FirebaseFirestore.QuerySnapshot,
  ): Array<Record<string, unknown>> {
    return snapshot.docs
      .map((doc) => doc.get('data') as Record<string, unknown> | undefined)
      .filter((value): value is Record<string, unknown> => Boolean(value));
  }

  private async replaceCollection(
    collection: FirebaseFirestore.CollectionReference,
    values: Array<Record<string, unknown>>,
  ): Promise<void> {
    const next = new Map<string, Record<string, unknown>>();
    for (const value of values) {
      const id = String(value.id ?? '');
      if (!id || id.includes('/')) {
        throw new ApiError('INVALID_REQUEST', 'Cloud items need a valid id');
      }
      next.set(id, value);
    }

    const existing = await collection.get();
    const deletes = existing.docs.filter((doc) => !next.has(doc.id)).map((doc) => doc.ref);
    const writes = [...next.values()];

    // Firestore batches are limited to 500 writes.
    for (let index = 0; index < deletes.length; index += 400) {
      const batch = this.firestore.batch();
      for (const ref of deletes.slice(index, index + 400)) batch.delete(ref);
      await batch.commit();
    }
    for (let index = 0; index < writes.length; index += 400) {
      const batch = this.firestore.batch();
      for (const value of writes.slice(index, index + 400)) {
        const id = String(value.id);
        batch.set(collection.doc(id), {
          data: value,
          updatedAt:
            typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
        });
      }
      await batch.commit();
    }
  }
}

/** Internal marker: the transaction saw a revision different from `baseRevision`. */
class StaleRevision extends Error {}

function readRevision(doc: FirebaseFirestore.DocumentSnapshot): string {
  const value = doc.get('revision');
  return typeof value === 'string' ? value : '';
}
