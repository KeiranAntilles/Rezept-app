/**
 * Abgleich des Kochfortschritts zwischen den eigenen Geräten über eine Datei in Google Drive.
 *
 * Jedes Gerät behält seinen vollständigen Stand und führt ihn mit der Datei zusammen. Speichern
 * zwei Geräte im selben Moment, überschreibt das eine kurz das andere; beim nächsten Abgleich
 * merkt das überschriebene Gerät, dass seine Änderung fehlt, und trägt sie nach.
 */
import { mergeMaps, parseMap, type ProgressMap } from './progress';
import { canonical } from './sync';

/** Portionszahl je Rezept mit dem Zeitpunkt der letzten Änderung */
export type ServingsMap = Record<string, { v: number; t: number }>;

export interface ProgressState {
  sessions: ProgressMap;
  servings: ServingsMap;
}

export interface ProgressFile {
  id: string;
  createdTime: string;
  modifiedTime: string;
  trashed?: boolean;
}

export interface ProgressApi {
  /** Fortschrittsdateien dieses Kontos (normalerweise eine) */
  find(): Promise<ProgressFile[]>;
  /** undefined, wenn die Datei gelöscht wurde */
  info(id: string): Promise<ProgressFile | undefined>;
  download(id: string): Promise<string>;
  create(content: string): Promise<{ id: string; modifiedTime: string }>;
  update(id: string, content: string): Promise<{ modifiedTime: string }>;
  trash(id: string): Promise<void>;
}

export interface ProgressLocal {
  read(): ProgressState;
  apply(next: ProgressState): void;
}

const VERSION = 1;

export function mergeServings(a: ServingsMap, b: ServingsMap): ServingsMap {
  const out: ServingsMap = { ...a };
  for (const [id, s] of Object.entries(b)) {
    const o = out[id];
    if (!o || s.t > o.t || (s.t === o.t && s.v > o.v)) out[id] = s;
  }
  return out;
}

export function mergeStates(a: ProgressState, b: ProgressState, now: number): ProgressState {
  return { sessions: mergeMaps(a.sessions, b.sessions, now), servings: mergeServings(a.servings, b.servings) };
}

export function serializeState(s: ProgressState): string {
  return JSON.stringify({ v: VERSION, hinweis: 'Wird von der Rezepte-App verwaltet.', ...s }) + '\n';
}

export function parseState(text: string, now: number): ProgressState {
  let data: { v?: unknown; sessions?: unknown; servings?: unknown } | null;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  // Nicht überschreiben, was eine neuere App-Fassung geschrieben hat
  if (typeof data?.v === 'number' && data.v > VERSION) {
    throw new Error('Der Kochfortschritt stammt aus einer neueren Fassung der App. Bitte die App auf diesem Gerät aktualisieren.');
  }
  const servings: ServingsMap = {};
  if (data?.servings && typeof data.servings === 'object') {
    for (const [id, s] of Object.entries(data.servings as Record<string, { v?: unknown; t?: unknown } | null>)) {
      if (typeof s?.v === 'number' && s.v > 0 && typeof s.t === 'number') servings[id] = { v: s.v, t: s.t };
    }
  }
  return { sessions: parseMap(data?.sessions, now), servings };
}

export class ProgressSync {
  private fileId?: string;
  /** Zuletzt gesehene Fassung der Datei; spart das Herunterladen, solange sie sich nicht ändert */
  private seen?: { modifiedTime: string; state: ProgressState };
  /** Beim nächsten Mal nach (doppelten) Dateien suchen */
  private search = true;

  constructor(
    private local: ProgressLocal,
    private now: () => number = Date.now,
  ) {}

  /** Ein Abgleich. true, wenn etwas hochgeladen wurde. */
  async sync(api: ProgressApi): Promise<boolean> {
    let file = this.fileId ? await api.info(this.fileId) : undefined;
    let extras: ProgressFile[] = [];
    if (!file || this.search) {
      // Haben zwei Geräte gleichzeitig eine Datei angelegt, gewinnt auf allen Geräten die ältere
      const byId = new Map([...(await api.find()), ...(file ? [file] : [])].map((f) => [f.id, f]));
      const all = [...byId.values()].sort((a, b) => a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id));
      if (!all.length) {
        const state = mergeStates(this.local.read(), { sessions: {}, servings: {} }, this.now());
        const created = await api.create(serializeState(state));
        this.fileId = created.id;
        this.seen = { modifiedTime: created.modifiedTime, state };
        this.search = true;
        return true;
      }
      [file, ...extras] = all;
    }
    if (file.id !== this.fileId) this.seen = undefined;
    this.fileId = file.id;

    if (!this.seen || this.seen.modifiedTime !== file.modifiedTime) {
      this.seen = { modifiedTime: file.modifiedTime, state: parseState(await api.download(file.id), this.now()) };
    }
    let remote = this.seen.state;
    for (const x of extras) remote = mergeStates(remote, parseState(await api.download(x.id), this.now()), this.now());

    // Erst jetzt den eigenen Stand lesen: Während des Ladens kann weiter abgehakt worden sein
    const mine = this.local.read();
    const merged = mergeStates(mine, remote, this.now());
    if (canonical(merged) !== canonical(mine)) this.local.apply(merged);

    let uploaded = false;
    if (canonical(merged) !== canonical(this.seen.state)) {
      const up = await api.update(file.id, serializeState(merged));
      this.seen = { modifiedTime: up.modifiedTime, state: merged };
      uploaded = true;
    }
    for (const x of extras) await api.trash(x.id);
    this.search = false;
    return uploaded;
  }
}
