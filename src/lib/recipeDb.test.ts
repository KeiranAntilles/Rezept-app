import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openRepo } from './recipeDb';
import { initialRecords, builtin } from '../data/recipes';

describe('Gerätespeicher', () => {
  it('speichert, liest und löscht Rezepte in IndexedDB', async () => {
    const { repo, persistent } = await openRepo();
    expect(persistent).toBe(true);
    const [rec] = initialRecords([], builtin, new Date('2026-12-21T10:00:00Z'));
    await repo.put(rec);
    expect((await repo.get(rec.id))?.recipe.title).toBe(builtin[0].title);
    expect(await repo.all()).toHaveLength(1);
    await repo.remove(rec.id);
    expect(await repo.all()).toEqual([]);
  });
});

describe('initialRecords (Umzug aus dem alten Speicher)', () => {
  it('übernimmt eingefügte Rezepte und ergänzt Beispiele, die nicht ersetzt wurden', () => {
    const own = { ...builtin[0], title: 'Meine Krapfen' };
    const recs = initialRecords([own], builtin, new Date());
    expect(recs).toHaveLength(1);
    expect(recs[0].recipe.title).toBe('Meine Krapfen');
    expect(recs[0].dirty).toBe(true);
    expect(initialRecords([], builtin, new Date())).toHaveLength(builtin.length);
  });
});
