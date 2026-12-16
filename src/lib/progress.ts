/**
 * Kochfortschritt pro Rezept: abgehakte Schritte und aktueller Schritt im Kochmodus.
 * Bleibt nur auf diesem Gerät (wird nicht synchronisiert).
 */
import { createStore } from './store';

export interface RecipeProgress {
  done: string[];
  current: number;
  updatedAt: number;
}

export type ProgressMap = Record<string, RecipeProgress>;

export const STORAGE_KEY = 'rezept.progress.v1';
/** Fortschritt, der so lange nicht angefasst wurde, gilt als erledigt und wird verworfen. */
export const STALE_AFTER_MS = 14 * 24 * 3600 * 1000;

export function empty(now: number): RecipeProgress {
  return { done: [], current: 0, updatedAt: now };
}

export function toggleDone(p: RecipeProgress, stepId: string, now: number): RecipeProgress {
  const done = p.done.includes(stepId) ? p.done.filter((d) => d !== stepId) : [...p.done, stepId];
  return { ...p, done, updatedAt: now };
}

export function setDone(p: RecipeProgress, stepId: string, value: boolean, now: number): RecipeProgress {
  const has = p.done.includes(stepId);
  if (has === value) return p;
  return toggleDone(p, stepId, now);
}

export function goTo(p: RecipeProgress, index: number, stepCount: number, now: number): RecipeProgress {
  const current = Math.max(0, Math.min(stepCount - 1, index));
  return current === p.current ? p : { ...p, current, updatedAt: now };
}

/** Erster noch nicht erledigter Schritt ab `from` (sonst der letzte). */
export function nextOpenIndex(stepIds: string[], done: string[], from = 0): number {
  for (let i = from; i < stepIds.length; i++) if (!done.includes(stepIds[i])) return i;
  for (let i = 0; i < from; i++) if (!done.includes(stepIds[i])) return i;
  return Math.max(0, stepIds.length - 1);
}

/**
 * Passt gespeicherten Fortschritt an das aktuelle Rezept an: entfernt abgehakte Schritte, die es
 * nicht mehr gibt (Rezept wurde geändert), und hält den aktuellen Schritt im gültigen Bereich.
 */
export function reconcile(p: RecipeProgress, stepIds: string[]): RecipeProgress {
  const valid = new Set(stepIds);
  const done = p.done.filter((d) => valid.has(d));
  const current = Math.max(0, Math.min(stepIds.length - 1, p.current));
  if (done.length === p.done.length && current === p.current) return p;
  return { ...p, done, current };
}

export function serialize(m: ProgressMap): string {
  return JSON.stringify({ v: 1, recipes: m });
}

export function deserialize(raw: string | null, now: number): ProgressMap {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw)?.recipes;
    if (!data || typeof data !== 'object') return {};
    const out: ProgressMap = {};
    for (const [id, v] of Object.entries(data as Record<string, unknown>)) {
      const p = v as Partial<RecipeProgress>;
      if (!Array.isArray(p.done) || typeof p.updatedAt !== 'number') continue;
      if (now - p.updatedAt > STALE_AFTER_MS) continue;
      out[id] = {
        done: p.done.filter((d): d is string => typeof d === 'string'),
        current: typeof p.current === 'number' && p.current >= 0 ? Math.floor(p.current) : 0,
        updatedAt: p.updatedAt,
      };
    }
    return out;
  } catch {
    return {};
  }
}

// ---------- Speicher für die Oberfläche ----------

export const progress = createStore<ProgressMap>({});

export function initProgress() {
  progress.set(deserialize(localStorage.getItem(STORAGE_KEY), Date.now()));
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) progress.set(deserialize(e.newValue, Date.now()));
  });
}

export function getProgress(recipeId: string, stepIds: string[]): RecipeProgress {
  const p = progress.get()[recipeId];
  return p ? reconcile(p, stepIds) : empty(Date.now());
}

export function updateProgress(recipeId: string, stepIds: string[], fn: (p: RecipeProgress) => RecipeProgress) {
  const next = fn(getProgress(recipeId, stepIds));
  const map = { ...progress.get(), [recipeId]: next };
  progress.set(map);
  try {
    localStorage.setItem(STORAGE_KEY, serialize(map));
  } catch {
    /* ignorieren */
  }
}

export function resetProgress(recipeId: string) {
  const map = { ...progress.get() };
  delete map[recipeId];
  progress.set(map);
  try {
    localStorage.setItem(STORAGE_KEY, serialize(map));
  } catch {
    /* ignorieren */
  }
}
