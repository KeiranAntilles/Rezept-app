/**
 * Rezepte auf dem Gerät (IndexedDB). Dient als Offline-Speicher und als lokale Seite des Drive-Abgleichs.
 * Ohne IndexedDB (z. B. manche private Fenster) wird nur im Arbeitsspeicher gehalten.
 */
import { openDB, type IDBPDatabase } from 'idb';
import type { LocalRecord, LocalRepo } from './sync';

const DB_NAME = 'rezepte';
const STORE = 'recipes';

export class MemoryRepo implements LocalRepo {
  private m = new Map<string, LocalRecord>();
  async all() {
    return [...this.m.values()].map((r) => structuredClone(r));
  }
  async get(id: string) {
    const r = this.m.get(id);
    return r && structuredClone(r);
  }
  async put(r: LocalRecord) {
    this.m.set(r.id, structuredClone(r));
  }
  async remove(id: string) {
    this.m.delete(id);
  }
}

export class IdbRepo implements LocalRepo {
  constructor(private db: IDBPDatabase) {}
  all() {
    return this.db.getAll(STORE) as Promise<LocalRecord[]>;
  }
  get(id: string) {
    return this.db.get(STORE, id) as Promise<LocalRecord | undefined>;
  }
  async put(r: LocalRecord) {
    await this.db.put(STORE, r);
  }
  async remove(id: string) {
    await this.db.delete(STORE, id);
  }
}

export async function openRepo(): Promise<{ repo: LocalRepo; persistent: boolean }> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('kein IndexedDB');
    const db = await openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { keyPath: 'id' });
      },
    });
    // Browser bitten, die Daten nicht bei Speicherknappheit zu löschen
    void navigator.storage?.persist?.().catch(() => undefined);
    return { repo: new IdbRepo(db), persistent: true };
  } catch {
    return { repo: new MemoryRepo(), persistent: false };
  }
}
