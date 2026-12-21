/**
 * Kochfortschritt pro Kochdurchgang: abgehakte Schritte und aktueller Schritt im Kochmodus.
 * Bleibt nur auf diesem Gerät (wird nicht synchronisiert).
 *
 * Kochdurchgänge: Jedes Rezept kann mehrmals gleichzeitig laufen. Der erste Durchgang hat als
 * Schlüssel die Rezept-ID (so bleibt älterer Fortschritt gültig), weitere „<id>~2“, „<id>~3“ …
 */
import { createStore } from './store';

export interface RecipeProgress {
  done: string[];
  current: number;
  updatedAt: number;
  /** Im Kochmodus gestartet (Epoch-ms). Fehlt bei Fortschritt, der nur durch Abhaken entstand. */
  startedAt?: number;
  /** Eigene Portionszahl dieses Durchgangs (nur ab Durchgang 2; Durchgang 1 nutzt die des Rezepts). */
  servings?: number;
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
        ...(typeof p.startedAt === 'number' ? { startedAt: p.startedAt } : {}),
        ...(typeof p.servings === 'number' && p.servings > 0 ? { servings: p.servings } : {}),
      };
    }
    return out;
  } catch {
    return {};
  }
}

// ---------- Kochdurchgänge ----------

export function sessionKey(recipeId: string, n = 1): string {
  return n <= 1 ? recipeId : `${recipeId}~${n}`;
}

export function parseSessionKey(key: string): { recipeId: string; n: number } {
  const m = key.match(/^(.*)~(\d+)$/);
  return m && +m[2] > 1 ? { recipeId: m[1], n: +m[2] } : { recipeId: key, n: 1 };
}

/** Läuft der Durchgang noch? Begonnen (Kochmodus geöffnet oder etwas abgehakt) und nicht alles erledigt. */
export function isRunning(p: RecipeProgress, stepIds: string[]): boolean {
  const done = p.done.filter((d) => stepIds.includes(d)).length;
  return (p.startedAt !== undefined || done > 0) && done < stepIds.length;
}

/** Kleinste freie Durchgangsnummer für ein Rezept (laufende Durchgänge zählen als belegt). */
export function nextSessionNumber(map: ProgressMap, recipeId: string, stepIds: string[]): number {
  const used = new Set<number>();
  for (const [key, p] of Object.entries(map)) {
    const k = parseSessionKey(key);
    if (k.recipeId === recipeId && isRunning(p, stepIds)) used.add(k.n);
  }
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

export interface RunningSession {
  key: string;
  recipeId: string;
  n: number;
  progress: RecipeProgress;
}

/** Alle laufenden Durchgänge, für die es das Rezept noch gibt. Zuletzt benutzte zuerst. */
export function runningSessions(map: ProgressMap, stepIdsOf: (recipeId: string) => string[] | undefined): RunningSession[] {
  const out: RunningSession[] = [];
  for (const [key, p] of Object.entries(map)) {
    const { recipeId, n } = parseSessionKey(key);
    const ids = stepIdsOf(recipeId);
    if (!ids || !isRunning(p, ids)) continue;
    out.push({ key, recipeId, n, progress: reconcile(p, ids) });
  }
  return out.sort((a, b) => (a.progress.startedAt ?? a.progress.updatedAt) - (b.progress.startedAt ?? b.progress.updatedAt));
}

/** Gibt es von diesem Rezept noch weitere laufende Durchgänge außer Nr. 1? */
export function sessionsOfRecipe(sessions: RunningSession[], recipeId: string): RunningSession[] {
  return sessions.filter((s) => s.recipeId === recipeId);
}

// ---------- Speicher für die Oberfläche ----------

export const progress = createStore<ProgressMap>({});

export function initProgress() {
  progress.set(deserialize(localStorage.getItem(STORAGE_KEY), Date.now()));
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) progress.set(deserialize(e.newValue, Date.now()));
  });
}

/** Durchgang anlegen bzw. als im Kochmodus gestartet markieren. */
export function startSession(key: string, stepIds: string[], servings?: number) {
  const p = progress.get()[key];
  if (p && p.startedAt !== undefined && isRunning(p, stepIds)) return;
  // fertig oder neu: frisch anfangen; nur abgehakt (ohne Kochmodus): Fortschritt behalten
  const base = p && isRunning(p, stepIds) ? p : empty(Date.now());
  save({ ...progress.get(), [key]: { ...base, startedAt: Date.now(), ...(servings ? { servings } : {}) } });
}

export function setSessionServings(key: string, stepIds: string[], servings: number) {
  updateProgress(key, stepIds, (p) => ({ ...p, servings, updatedAt: Date.now() }));
}

function save(map: ProgressMap) {
  progress.set(map);
  try {
    localStorage.setItem(STORAGE_KEY, serialize(map));
  } catch {
    /* ignorieren */
  }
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
