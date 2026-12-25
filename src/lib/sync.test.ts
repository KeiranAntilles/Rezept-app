import { describe, expect, it, beforeEach } from 'vitest';
import { syncFolder, serializeRecipe, conflictStamp, type DriveApi, type LocalRecord, type LocalRepo, type RemoteFile } from './sync';
import { validateRecipe, type Recipe } from './schema';
import { forgetRemoteVersions } from '../data/recipes';
import { MemoryRepo as DeviceRepo } from './recipeDb';

/** Nachgebautes Drive: ein Ordner, Uhr wird von außen gestellt */
class FakeDrive implements DriveApi {
  files = new Map<string, { name: string; content: string; modifiedTime: string; trashed: boolean; folder: string }>();
  clock = Date.parse('2026-12-21T10:00:00Z');
  private n = 0;
  tick(min = 1) {
    this.clock += min * 60_000;
    return new Date(this.clock).toISOString();
  }
  put(name: string, content: string, folder = 'F'): string {
    const id = `f${++this.n}`;
    this.files.set(id, { name, content, modifiedTime: this.tick(), trashed: false, folder });
    return id;
  }
  edit(id: string, content: string) {
    const f = this.files.get(id)!;
    f.content = content;
    f.modifiedTime = this.tick();
  }
  async listFiles(folderId: string): Promise<RemoteFile[]> {
    return [...this.files.entries()]
      .filter(([, f]) => f.folder === folderId && !f.trashed && f.name.endsWith('.json'))
      .map(([id, f]) => ({ id, name: f.name, modifiedTime: f.modifiedTime }));
  }
  async download(id: string) {
    return this.files.get(id)!.content;
  }
  async create(folderId: string, name: string, content: string) {
    const id = this.put(name, content, folderId);
    return { id, name, modifiedTime: this.files.get(id)!.modifiedTime };
  }
  async update(id: string, content: string) {
    this.edit(id, content);
    const f = this.files.get(id)!;
    return { id, name: f.name, modifiedTime: f.modifiedTime };
  }
  async trash(id: string) {
    this.files.get(id)!.trashed = true;
  }
  live() {
    return [...this.files.values()].filter((f) => !f.trashed);
  }
}

class MemRepo implements LocalRepo {
  m = new Map<string, LocalRecord>();
  async all() {
    return [...this.m.values()].map((r) => ({ ...r }));
  }
  async get(id: string) {
    const r = this.m.get(id);
    return r && { ...r };
  }
  async put(r: LocalRecord) {
    this.m.set(r.id, { ...r });
  }
  async remove(id: string) {
    this.m.delete(id);
  }
}

function recipe(id: string, title = id, extra: Partial<Recipe> = {}): Recipe {
  const v = validateRecipe({
    id,
    title,
    base_servings: 2,
    ingredients: [{ id: '0001', name: 'Mehl', amount: 100, unit: 'g' }],
    steps: [{ title: 'Mischen', content: '{0001} sieben.' }],
    ...extra,
  });
  if (!v.ok) throw new Error(v.errors.join());
  return v.recipe!;
}

let drive: FakeDrive;
let repo: MemRepo;
const now = () => new Date(drive.clock);
const sync = () => syncFolder(drive, repo, 'F', now);

beforeEach(() => {
  drive = new FakeDrive();
  repo = new MemRepo();
});

function localNew(r: Recipe, at = new Date(drive.clock).toISOString()): LocalRecord {
  return { id: r.id, recipe: r, localModified: at, dirty: true };
}

describe('syncFolder', () => {
  it('lädt neue lokale Rezepte hoch', async () => {
    await repo.put(localNew(recipe('kuchen')));
    const res = await sync();
    expect(res.uploaded).toBe(1);
    expect(drive.live().map((f) => f.name)).toEqual(['kuchen.json']);
    const rec = (await repo.get('kuchen'))!;
    expect(rec.dirty).toBe(false);
    expect(rec.fileId).toBeTruthy();
  });

  it('holt fremd angelegte Dateien, ignoriert andere Ordner und ungültige Dateien mit Hinweis', async () => {
    drive.put('irgendwas.json', serializeRecipe(recipe('brot', 'Brot')));
    drive.put('woanders.json', serializeRecipe(recipe('x')), 'G');
    drive.put('kaputt.json', '{ nicht json');
    drive.put('notiz.txt', 'hallo');
    const res = await sync();
    expect(res.downloaded).toBe(1);
    expect((await repo.all()).map((r) => r.id)).toEqual(['brot']);
    expect(res.notices).toHaveLength(1);
    expect(res.notices[0].kind).toBe('invalid');
  });

  it('übernimmt Änderungen aus Drive, wenn lokal nichts geändert wurde', async () => {
    await repo.put(localNew(recipe('kuchen', 'Kuchen')));
    await sync();
    const fileId = (await repo.get('kuchen'))!.fileId!;
    drive.edit(fileId, serializeRecipe(recipe('kuchen', 'Kuchen neu')));
    const res = await sync();
    expect(res.downloaded).toBe(1);
    expect((await repo.get('kuchen'))!.recipe.title).toBe('Kuchen neu');
  });

  it('lädt lokale Änderungen hoch, wenn Drive unverändert ist', async () => {
    await repo.put(localNew(recipe('kuchen', 'Kuchen')));
    await sync();
    const rec = (await repo.get('kuchen'))!;
    await repo.put({ ...rec, recipe: recipe('kuchen', 'Kuchen lokal'), dirty: true, localModified: drive.tick() });
    const res = await sync();
    expect(res.uploaded).toBe(1);
    expect(JSON.parse(drive.files.get(rec.fileId!)!.content).title).toBe('Kuchen lokal');
  });

  it('Konflikt: neuere Drive-Fassung gewinnt, lokale bleibt als Konfliktkopie', async () => {
    await repo.put(localNew(recipe('kuchen', 'Kuchen')));
    await sync();
    const rec = (await repo.get('kuchen'))!;
    await repo.put({ ...rec, recipe: recipe('kuchen', 'Kuchen lokal'), dirty: true, localModified: drive.tick() });
    drive.edit(rec.fileId!, serializeRecipe(recipe('kuchen', 'Kuchen Drive'))); // später
    const stamp = conflictStamp(now());
    const res = await sync();
    expect((await repo.get('kuchen'))!.recipe.title).toBe('Kuchen Drive');
    const all = await repo.all();
    const copy = all.find((r) => r.id !== 'kuchen')!;
    expect(copy.recipe.title).toBe(`Kuchen lokal (Konflikt ${stamp})`);
    expect(copy.id).toMatch(/^kuchen-konflikt-\d{12}$/);
    expect(copy.dirty).toBe(false);
    expect(drive.live().map((f) => JSON.parse(f.content).title).sort()).toEqual(['Kuchen Drive', copy.recipe.title].sort());
    expect(res.notices[0]).toMatchObject({ kind: 'conflict', recipeId: copy.id });
  });

  it('Konflikt: neuere lokale Fassung gewinnt, Drive-Fassung bleibt als Konfliktkopie', async () => {
    await repo.put(localNew(recipe('kuchen', 'Kuchen')));
    await sync();
    const rec = (await repo.get('kuchen'))!;
    drive.edit(rec.fileId!, serializeRecipe(recipe('kuchen', 'Kuchen Drive')));
    await repo.put({ ...rec, recipe: recipe('kuchen', 'Kuchen lokal'), dirty: true, localModified: drive.tick() }); // später
    await sync();
    expect((await repo.get('kuchen'))!.recipe.title).toBe('Kuchen lokal');
    expect(JSON.parse(drive.files.get(rec.fileId!)!.content).title).toBe('Kuchen lokal');
    const titles = drive.live().map((f) => JSON.parse(f.content).title);
    expect(titles.some((t) => t.startsWith('Kuchen Drive (Konflikt '))).toBe(true);
  });

  it('beide Seiten gleich geändert: kein Konflikt', async () => {
    await repo.put(localNew(recipe('kuchen', 'Kuchen')));
    await sync();
    const rec = (await repo.get('kuchen'))!;
    drive.edit(rec.fileId!, serializeRecipe(recipe('kuchen', 'Neu')));
    await repo.put({ ...rec, recipe: recipe('kuchen', 'Neu'), dirty: true, localModified: drive.tick() });
    const res = await sync();
    expect(res.notices).toEqual([]);
    expect(drive.live()).toHaveLength(1);
  });

  it('lokal gelöscht: Datei in den Papierkorb', async () => {
    await repo.put(localNew(recipe('kuchen')));
    await sync();
    const rec = (await repo.get('kuchen'))!;
    await repo.put({ ...rec, deleted: true, dirty: true, localModified: drive.tick() });
    const res = await sync();
    expect(res.trashed).toBe(1);
    expect(drive.live()).toHaveLength(0);
    expect(await repo.all()).toEqual([]);
  });

  it('lokal gelöscht, aber in Drive geändert: bleibt erhalten', async () => {
    await repo.put(localNew(recipe('kuchen', 'Kuchen')));
    await sync();
    const rec = (await repo.get('kuchen'))!;
    await repo.put({ ...rec, deleted: true, dirty: true, localModified: drive.tick() });
    drive.edit(rec.fileId!, serializeRecipe(recipe('kuchen', 'Kuchen Drive')));
    const res = await sync();
    const now = (await repo.get('kuchen'))!;
    expect(now.deleted).toBe(false);
    expect(now.recipe.title).toBe('Kuchen Drive');
    expect(drive.live()).toHaveLength(1);
    expect(res.notices).toHaveLength(1);
  });

  it('in Drive gelöscht: lokal entfernt, außer bei lokalen Änderungen', async () => {
    await repo.put(localNew(recipe('a')));
    await repo.put(localNew(recipe('b')));
    await sync();
    const a = (await repo.get('a'))!;
    const b = (await repo.get('b'))!;
    await drive.trash(a.fileId!);
    await drive.trash(b.fileId!);
    await repo.put({ ...b, recipe: recipe('b', 'B geändert'), dirty: true, localModified: drive.tick() });
    const res = await sync();
    expect(res.removedLocally).toBe(1);
    expect(await repo.get('a')).toBeUndefined();
    expect((await repo.get('b'))!.fileId).not.toBe(b.fileId);
    expect(drive.live().map((f) => JSON.parse(f.content).title)).toEqual(['B geändert']);
  });

  it('gleiches Beispielrezept auf zwei Geräten: wird zusammengeführt statt doppelt angelegt', async () => {
    const other = new MemRepo();
    await other.put(localNew(recipe('krapfen')));
    await syncFolder(drive, other, 'F', now);
    await repo.put(localNew(recipe('krapfen')));
    const res = await sync();
    expect(res.notices).toEqual([]);
    expect(drive.live()).toHaveLength(1);
    expect((await repo.get('krapfen'))!.fileId).toBe((await other.get('krapfen'))!.fileId);
  });

  it('zwei Dateien mit derselben Rezept-ID: zweite bekommt eine eigene ID', async () => {
    drive.put('brot.json', serializeRecipe(recipe('brot', 'Brot')));
    drive.put('brot (1).json', serializeRecipe(recipe('brot', 'Brot Kopie')));
    await sync();
    const ids = (await repo.all()).map((r) => r.id).sort();
    expect(ids).toEqual(['brot', 'brot-2']);
  });

  it('Änderung während des Abgleichs geht nicht verloren', async () => {
    await repo.put(localNew(recipe('kuchen', 'v1')));
    const origCreate = drive.create.bind(drive);
    drive.create = async (...args) => {
      const r = await origCreate(...args);
      const cur = (await repo.get('kuchen'))!;
      await repo.put({ ...cur, recipe: recipe('kuchen', 'v2'), localModified: '2026-12-21T12:00:00.000Z', dirty: true });
      return r;
    };
    await sync();
    const rec = (await repo.get('kuchen'))!;
    expect(rec.recipe.title).toBe('v2');
    expect(rec.dirty).toBe(true);
    expect(rec.fileId).toBeTruthy();
  });

  it('schreibt keine Laufzeitfelder in die Datei', () => {
    const r = recipe('x');
    r.steps[0].temp = { ref: 22, room: 20, factor: 1.3 };
    expect(serializeRecipe(r)).not.toContain('temp');
  });
});

describe('Videos nach dem App-Update', () => {
  it('holt Felder nach, die eine ältere Fassung beim Laden weggelassen hat', async () => {
    const videos = [{ url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE' }];
    const full = validateRecipe({ title: 'Baguette', base_servings: 1, ingredients: [], videos, steps: [{ title: 'Formen', content: '' }] }).recipe!;
    const drive = new FakeDrive();
    const file = drive.put('baguette.json', serializeRecipe(full));
    const { videos: _v, ...old } = full;
    const db = new DeviceRepo();
    const rec = { id: full.id, recipe: old, fileId: file, remoteModified: drive.files.get(file)!.modifiedTime, localModified: '2026-12-21T10:00:00Z', dirty: false };
    await db.put(rec);
    await db.put({ ...rec, id: 'offen', fileId: 'x', remoteModified: 'alt', dirty: true });
    await forgetRemoteVersions(db);
    expect((await db.get('offen'))?.remoteModified).toBe('alt');
    await db.remove('offen');
    await syncFolder(drive, db, 'F');
    expect((await db.get(full.id))?.recipe.videos).toEqual(videos);
    expect((await db.all()).length).toBe(1);
  });
});
