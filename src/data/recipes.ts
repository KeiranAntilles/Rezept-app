import type { ServingsMap } from '../lib/progressSync';
import { createStore } from '../lib/store';
import { validateRecipe, type Recipe } from '../lib/schema';
import { openRepo, MemoryRepo } from '../lib/recipeDb';
import type { LocalRecord, LocalRepo } from '../lib/sync';
import krapfen from './krapfen.json';

/**
 * Rezepte liegen auf dem Gerät in IndexedDB und werden (falls eingerichtet) mit Google Drive
 * abgeglichen (siehe lib/driveSync.ts). Vor Etappe 4 lagen eingefügte Rezepte im localStorage;
 * die werden beim ersten Start einmalig übernommen.
 */
const LEGACY_KEY = 'rezept.local-recipes.v1';
const MIGRATED_KEY = 'rezept.recipes-migrated.v1';
const VIDEOS_KEY = 'rezept.videos-reload.v1';

export const builtin: Recipe[] = [krapfen].map((r) => {
  const v = validateRecipe(r);
  if (!v.ok || !v.recipe) throw new Error('Beispielrezept ungültig: ' + v.errors.join('; '));
  return v.recipe;
});

function loadLegacy(): Recipe[] {
  try {
    const arr = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '[]');
    if (!Array.isArray(arr)) return [];
    return arr.map((r) => validateRecipe(r)).filter((v) => v.ok).map((v) => v.recipe!);
  } catch {
    return [];
  }
}

/** Startbestand: bisher eingefügte Rezepte plus Beispielrezepte (sofern nicht ersetzt) */
export function initialRecords(legacy: Recipe[], examples: Recipe[], now: Date): LocalRecord[] {
  const ids = new Set(legacy.map((r) => r.id));
  const at = now.toISOString();
  return [...legacy, ...examples.filter((b) => !ids.has(b.id))].map((recipe) => ({ id: recipe.id, recipe, localModified: at, dirty: true }));
}

function sortRecipes(list: Recipe[]): Recipe[] {
  return [...list].sort((a, b) => a.title.localeCompare(b.title, 'de'));
}

let repo: LocalRepo = new MemoryRepo();
let ready: Promise<void> | undefined;

export const recipes = createStore<Recipe[]>([]);
/** Anzahl lokaler Änderungen, die noch nicht in Drive sind */
export const unsyncedCount = createStore(0);
/** false = Rezepte nur im Arbeitsspeicher (IndexedDB nicht verfügbar) */
export const storagePersistent = createStore(true);

const changeListeners = new Set<() => void>();
/** Wird nach jeder lokalen Änderung aufgerufen (für den automatischen Abgleich) */
export function onLocalChange(fn: () => void): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

export function initRecipes(): Promise<void> {
  // Sofort etwas anzeigen, bis die Datenbank offen ist
  recipes.set(sortRecipes(initialRecords(loadLegacy(), builtin, new Date()).map((r) => r.recipe)));
  ready ??= (async () => {
    const opened = await openRepo();
    repo = opened.repo;
    storagePersistent.set(opened.persistent);
    if (!opened.persistent || !localStorage.getItem(MIGRATED_KEY)) {
      if ((await repo.all()).length === 0) {
        for (const rec of initialRecords(loadLegacy(), builtin, new Date())) await repo.put(rec);
      }
      if (opened.persistent) localStorage.setItem(MIGRATED_KEY, new Date().toISOString());
    }
    if (!localStorage.getItem(VIDEOS_KEY)) {
      await forgetRemoteVersions(repo);
      localStorage.setItem(VIDEOS_KEY, new Date().toISOString());
    }
    await refreshRecipes();
  })();
  return ready;
}

/**
 * Ältere App-Fassungen kannten das Feld „videos“ nicht und haben es beim Abgleich weggelassen.
 * Deshalb nach dem Update einmal alles neu aus Drive laden. Offene lokale Änderungen bleiben unberührt.
 */
export async function forgetRemoteVersions(db: LocalRepo) {
  for (const r of await db.all()) if (r.fileId && !r.dirty && !r.deleted) await db.put({ ...r, remoteModified: undefined });
}

export async function getRepo(): Promise<LocalRepo> {
  await (ready ?? initRecipes());
  return repo;
}

export async function refreshRecipes() {
  const all = await repo.all();
  recipes.set(sortRecipes(all.filter((r) => !r.deleted).map((r) => r.recipe)));
  unsyncedCount.set(all.filter((r) => r.dirty).length);
}

async function changed() {
  await refreshRecipes();
  changeListeners.forEach((fn) => fn());
}

export async function saveRecipe(r: Recipe) {
  const db = await getRepo();
  const prev = await db.get(r.id);
  await db.put({ ...prev, id: r.id, recipe: r, localModified: new Date().toISOString(), dirty: true, deleted: false });
  await changed();
}

/** Löschen: in Drive landet die Datei im Papierkorb (beim nächsten Abgleich) */
export async function deleteRecipe(id: string) {
  const db = await getRepo();
  const prev = await db.get(id);
  if (!prev) return;
  if (prev.fileId) await db.put({ ...prev, deleted: true, dirty: true, localModified: new Date().toISOString() });
  else await db.remove(id);
  await changed();
}

// ---- Portionen pro Rezept (Abgleich zwischen eigenen Geräten: lib/progressSync.ts) ----
const SERVINGS_KEY = 'rezept.servings.v1';
/** Wann die Portionszahl je Rezept zuletzt geändert wurde */
const SERVINGS_AT_KEY = 'rezept.servings-at.v1';

function readNumbers(key: string): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
/** Zählt bei jeder Änderung hoch, damit alle offenen Ansichten eines Rezepts neu rechnen */
export const servingsVersion = createStore(0);
export function loadServings(recipe: Recipe): number {
  try {
    const map = JSON.parse(localStorage.getItem(SERVINGS_KEY) ?? '{}');
    const v = map[recipe.id];
    return typeof v === 'number' && v > 0 ? v : recipe.base_servings;
  } catch {
    return recipe.base_servings;
  }
}
export function saveServings(recipeId: string, servings: number) {
  try {
    const map = readNumbers(SERVINGS_KEY);
    const at = readNumbers(SERVINGS_AT_KEY);
    map[recipeId] = servings;
    at[recipeId] = Math.max(Date.now(), (at[recipeId] ?? 0) + 1);
    localStorage.setItem(SERVINGS_KEY, JSON.stringify(map));
    localStorage.setItem(SERVINGS_AT_KEY, JSON.stringify(at));
    servingsVersion.set((v) => v + 1);
  } catch {
    /* ignorieren */
  }
}

/** Portionszahlen samt Zeitpunkt. Ältere ohne Zeitpunkt bleiben auf dem Gerät, bis sie geändert werden. */
export function servingsWithTime(): ServingsMap {
  const map = readNumbers(SERVINGS_KEY);
  const out: ServingsMap = {};
  for (const [id, t] of Object.entries(readNumbers(SERVINGS_AT_KEY))) if (map[id] > 0) out[id] = { v: map[id], t };
  return out;
}
/** Abgeglichene Portionszahlen übernehmen */
export function applyServings(next: ServingsMap) {
  try {
    const map = readNumbers(SERVINGS_KEY);
    const at = readNumbers(SERVINGS_AT_KEY);
    for (const [id, s] of Object.entries(next)) {
      map[id] = s.v;
      at[id] = s.t;
    }
    localStorage.setItem(SERVINGS_KEY, JSON.stringify(map));
    localStorage.setItem(SERVINGS_AT_KEY, JSON.stringify(at));
    servingsVersion.set((v) => v + 1);
  } catch {
    /* ignorieren */
  }
}
