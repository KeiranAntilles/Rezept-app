/**
 * Abgleich der lokalen Rezepte mit einem Google-Drive-Ordner.
 *
 * Bewusst ohne Browser- und Netzwerkabhängigkeiten: Drive und der lokale Speicher kommen
 * über Schnittstellen herein, damit der Ablauf mit einem nachgebauten Drive getestet werden kann.
 *
 * Regeln:
 * - Jede Rezeptdatei im Ordner ist ein Rezept (`<id>.json`); fremd angelegte .json-Dateien zählen mit.
 * - Nur eine Seite geändert: diese Fassung gilt.
 * - Beide Seiten geändert: die neuere Fassung gewinnt. Die andere bleibt als eigenes Rezept
 *   „Titel (Konflikt JJJJ-MM-TT HH-MM)“ erhalten (auch als Datei im Ordner) und es gibt einen Hinweis.
 * - Lokal gelöscht: Datei wandert in den Drive-Papierkorb. Wurde sie zwischenzeitlich in Drive
 *   geändert, bleibt sie erhalten (kein Datenverlust).
 * - In Drive entfernt: lokal ebenfalls entfernt, außer es gibt lokale, noch nicht hochgeladene Änderungen.
 */
import { validateRecipe, type Recipe } from './schema';

export interface RemoteFile {
  id: string;
  name: string;
  /** RFC-3339-Zeitstempel von Drive */
  modifiedTime: string;
}

export interface DriveApi {
  /** Alle nicht gelöschten .json-Dateien direkt im Ordner */
  listFiles(folderId: string): Promise<RemoteFile[]>;
  download(fileId: string): Promise<string>;
  create(folderId: string, name: string, content: string): Promise<RemoteFile>;
  update(fileId: string, content: string): Promise<RemoteFile>;
  trash(fileId: string): Promise<void>;
}

export interface LocalRecord {
  /** = recipe.id */
  id: string;
  recipe: Recipe;
  /** Drive-Datei, zu der das Rezept gehört (fehlt, solange es nie hochgeladen wurde) */
  fileId?: string;
  /** modifiedTime der Drive-Fassung beim letzten Abgleich */
  remoteModified?: string;
  /** Zeitpunkt der letzten Änderung auf diesem Gerät (ISO) */
  localModified: string;
  /** lokal geändert und noch nicht hochgeladen */
  dirty: boolean;
  /** lokal gelöscht, Papierkorb in Drive steht noch aus */
  deleted?: boolean;
}

export interface LocalRepo {
  all(): Promise<LocalRecord[]>;
  get(id: string): Promise<LocalRecord | undefined>;
  put(rec: LocalRecord): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface SyncNotice {
  kind: 'conflict' | 'invalid' | 'error';
  text: string;
  /** betroffenes Rezept (z. B. die Konfliktkopie) */
  recipeId?: string;
}

export interface SyncResult {
  uploaded: number;
  downloaded: number;
  trashed: number;
  removedLocally: number;
  notices: SyncNotice[];
}

export function fileNameFor(recipe: Recipe): string {
  return `${recipe.id}.json`;
}

export function serializeRecipe(recipe: Recipe): string {
  // Laufzeitfelder (z. B. Raumtemperatur-Anpassung) gehören nicht in die Datei
  const clean = {
    ...recipe,
    steps: recipe.steps.map(({ temp: _t, ...s }) => s),
  };
  return JSON.stringify(clean, null, 2) + '\n';
}

/** Vergleich unabhängig von Formatierung und Schlüsselreihenfolge */
export function sameRecipe(a: Recipe, b: Recipe): boolean {
  return canonical(a) === canonical(b);
}

export function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.keys(val).sort().map((k) => [k, (val as Record<string, unknown>)[k]]))
      : val,
  );
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** „2026-12-21 18-05“ in der lokalen Zeitzone */
export function conflictStamp(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}`;
}

export function conflictCopy(recipe: Recipe, when: Date, takenIds: Set<string>): Recipe {
  const stamp = conflictStamp(when);
  let id = `${recipe.id}-konflikt-${stamp.replace(/[^0-9]/g, '')}`;
  for (let i = 2; takenIds.has(id); i++) id = `${recipe.id}-konflikt-${stamp.replace(/[^0-9]/g, '')}-${i}`;
  takenIds.add(id);
  return { ...recipe, id, title: `${recipe.title} (Konflikt ${stamp})` };
}

function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  taken.add(id);
  return id;
}

function parseRemote(text: string): Recipe | undefined {
  try {
    const v = validateRecipe(JSON.parse(text));
    return v.ok ? v.recipe : undefined;
  } catch {
    return undefined;
  }
}

function newer(isoA: string, isoB: string): boolean {
  return Date.parse(isoA) > Date.parse(isoB);
}

export async function syncFolder(drive: DriveApi, repo: LocalRepo, folderId: string, now: () => Date = () => new Date()): Promise<SyncResult> {
  const res: SyncResult = { uploaded: 0, downloaded: 0, trashed: 0, removedLocally: 0, notices: [] };
  const remote = await drive.listFiles(folderId);
  const locals = await repo.all();
  const byFile = new Map(locals.filter((l) => l.fileId).map((l) => [l.fileId!, l]));
  const takenIds = new Set(locals.map((l) => l.id));
  const seenFiles = new Set<string>();

  /** Fassung hochladen; berücksichtigt Änderungen, die während des Abgleichs passiert sind */
  const commit = async (snap: LocalRecord, patch: Partial<LocalRecord>) => {
    const cur = await repo.get(snap.id);
    if (cur && cur.localModified !== snap.localModified) {
      // Während des Abgleichs erneut bearbeitet: Dateizuordnung übernehmen, Änderung bleibt offen
      await repo.put({ ...cur, fileId: patch.fileId ?? cur.fileId, remoteModified: patch.remoteModified ?? cur.remoteModified, dirty: true });
    } else {
      await repo.put({ ...snap, ...patch });
    }
  };

  const saveConflictCopy = async (loser: Recipe) => {
    const copy = conflictCopy(loser, now(), takenIds);
    const file = await drive.create(folderId, fileNameFor(copy), serializeRecipe(copy));
    await repo.put({ id: copy.id, recipe: copy, fileId: file.id, remoteModified: file.modifiedTime, localModified: now().toISOString(), dirty: false });
    res.uploaded++;
    res.notices.push({
      kind: 'conflict',
      recipeId: copy.id,
      text: `„${loser.title}“ wurde auf zwei Geräten geändert. Die neuere Fassung gilt, die andere ist als „${copy.title}“ gespeichert.`,
    });
  };

  // 1. Dateien im Ordner durchgehen
  for (const f of remote) {
    seenFiles.add(f.id);
    const rec = byFile.get(f.id);

    if (rec) {
      const remoteChanged = rec.remoteModified !== f.modifiedTime;
      if (!remoteChanged) {
        if (rec.deleted) {
          await drive.trash(f.id);
          await repo.remove(rec.id);
          res.trashed++;
        } else if (rec.dirty) {
          const up = await drive.update(f.id, serializeRecipe(rec.recipe));
          await commit(rec, { remoteModified: up.modifiedTime, dirty: false });
          res.uploaded++;
        }
        continue;
      }
      // In Drive geändert
      const text = await drive.download(f.id);
      const theirs = parseRemote(text);
      if (!theirs) {
        res.notices.push({ kind: 'invalid', text: `Die Datei „${f.name}“ ist kein gültiges Rezept und wurde übersprungen.` });
        // Lokale Fassung behalten; bei lokalen Änderungen nicht überschreiben
        continue;
      }
      const fromDrive = { ...theirs, id: rec.id };
      if (rec.deleted || !rec.dirty) {
        // Nur Drive geändert (oder lokal gelöscht, aber in Drive weiterbearbeitet: behalten)
        if (rec.deleted) {
          res.notices.push({ kind: 'conflict', recipeId: rec.id, text: `„${fromDrive.title}“ wurde hier gelöscht, aber in Drive inzwischen geändert. Es bleibt deshalb erhalten.` });
        }
        await commit(rec, { recipe: fromDrive, remoteModified: f.modifiedTime, dirty: false, deleted: false });
        res.downloaded++;
        continue;
      }
      // Beide Seiten geändert
      if (sameRecipe(rec.recipe, fromDrive)) {
        await commit(rec, { remoteModified: f.modifiedTime, dirty: false });
        continue;
      }
      if (newer(rec.localModified, f.modifiedTime)) {
        await saveConflictCopy(fromDrive);
        const up = await drive.update(f.id, serializeRecipe(rec.recipe));
        await commit(rec, { remoteModified: up.modifiedTime, dirty: false });
        res.uploaded++;
      } else {
        await saveConflictCopy(rec.recipe);
        await commit(rec, { recipe: fromDrive, remoteModified: f.modifiedTime, dirty: false });
        res.downloaded++;
      }
      continue;
    }

    // Neue Datei im Ordner (von einem anderen Gerät oder von Hand angelegt)
    const text = await drive.download(f.id);
    const theirs = parseRemote(text);
    if (!theirs) {
      res.notices.push({ kind: 'invalid', text: `Die Datei „${f.name}“ ist kein gültiges Rezept und wurde übersprungen.` });
      continue;
    }
    const sameIdLocal = locals.find((l) => l.id === theirs.id);
    if (sameIdLocal && !sameIdLocal.fileId) {
      // Gleiches Rezept wurde hier angelegt, aber noch nie hochgeladen: zusammenführen
      byFile.set(f.id, sameIdLocal);
      sameIdLocal.fileId = f.id;
      if (sameIdLocal.deleted) {
        await repo.put({ ...sameIdLocal, recipe: theirs, remoteModified: f.modifiedTime, dirty: false, deleted: false });
        res.downloaded++;
      } else if (sameRecipe(sameIdLocal.recipe, theirs)) {
        await commit(sameIdLocal, { fileId: f.id, remoteModified: f.modifiedTime, dirty: false });
      } else if (newer(sameIdLocal.localModified, f.modifiedTime)) {
        await saveConflictCopy(theirs);
        const up = await drive.update(f.id, serializeRecipe(sameIdLocal.recipe));
        await commit(sameIdLocal, { fileId: f.id, remoteModified: up.modifiedTime, dirty: false });
        res.uploaded++;
      } else {
        await saveConflictCopy(sameIdLocal.recipe);
        await commit(sameIdLocal, { fileId: f.id, recipe: theirs, remoteModified: f.modifiedTime, dirty: false });
        res.downloaded++;
      }
      continue;
    }
    // Rezept-ID schon vergeben (z. B. Datei kopiert): lokal eindeutig machen
    const id = uniqueId(theirs.id, takenIds);
    const recipe = id === theirs.id ? theirs : { ...theirs, id };
    await repo.put({ id, recipe, fileId: f.id, remoteModified: f.modifiedTime, localModified: f.modifiedTime, dirty: false });
    res.downloaded++;
  }

  // 2. Lokale Rezepte, deren Datei fehlt oder die noch nie hochgeladen wurden
  for (const rec of locals) {
    if (rec.fileId && seenFiles.has(rec.fileId)) continue;
    if (rec.deleted) {
      await repo.remove(rec.id);
      continue;
    }
    if (rec.fileId && !rec.dirty) {
      // In Drive gelöscht oder verschoben
      await repo.remove(rec.id);
      res.removedLocally++;
      continue;
    }
    // Neu oder lokal geändert, aber in Drive verschwunden: als neue Datei anlegen
    const file = await drive.create(folderId, fileNameFor(rec.recipe), serializeRecipe(rec.recipe));
    await commit(rec, { fileId: file.id, remoteModified: file.modifiedTime, dirty: false });
    res.uploaded++;
  }

  return res;
}
