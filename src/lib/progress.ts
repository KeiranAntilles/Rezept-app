/**
 * Kochfortschritt pro Kochdurchgang: abgehakte Schritte und aktueller Schritt im Kochmodus.
 * Liegt auf dem Gerät und wird, falls Drive verbunden ist, zwischen den eigenen Geräten
 * abgeglichen (siehe progressSync.ts). Dafür trägt jede Angabe den Zeitpunkt ihrer letzten
 * Änderung: So lassen sich zwei Stände zusammenführen, ohne dass Haken verloren gehen.
 *
 * Kochdurchgänge: Jedes Rezept kann mehrmals gleichzeitig laufen. Der erste Durchgang hat als
 * Schlüssel die Rezept-ID (so bleibt älterer Fortschritt gültig), weitere „<id>~2“, „<id>~3“ …
 */
import { createStore } from './store';

/** Letzter Tipp auf einen Schritt: abgehakt oder Haken entfernt */
export interface Mark {
  t: number;
  on: boolean;
}

export interface RecipeProgress {
  done: string[];
  current: number;
  updatedAt: number;
  /** Im Kochmodus gestartet (Epoch-ms). Fehlt bei Fortschritt, der nur durch Abhaken entstand. */
  startedAt?: number;
  /** Eigene Portionszahl dieses Durchgangs (nur ab Durchgang 2; Durchgang 1 nutzt die des Rezepts). */
  servings?: number;
  /** Letzter Tipp je Schritt. Fehlt bei Fortschritt aus älteren Fassungen der App. */
  marks?: Record<string, Mark>;
  /** Wann zuletzt geblättert wurde. Automatische Sprünge zählen nicht. */
  currentAt?: number;
  servingsAt?: number;
  /** Alles bis zu diesem Zeitpunkt gehört zu einem früheren, beendeten Durchgang. */
  since?: number;
  /** Wann der letzte Schritt abgehakt wurde. */
  finishedAt?: number;
}

export type ProgressMap = Record<string, RecipeProgress>;

export const STORAGE_KEY = 'rezept.progress.v1';
/** Fortschritt, der so lange nicht angefasst wurde, gilt als erledigt und wird verworfen. */
export const STALE_AFTER_MS = 14 * 24 * 3600 * 1000;

export function empty(now: number): RecipeProgress {
  return { done: [], current: 0, updatedAt: now };
}

/** Zeitstempel, der sicher nach allem liegt, was dieses Gerät kennt (auch wenn eine andere Uhr vorgeht). */
function after(now: number, ...known: (number | undefined)[]): number {
  return Math.max(now, ...known.map((k) => (k === undefined ? 0 : k + 1)));
}

/** Tipps je Schritt; Haken aus älteren Fassungen der App bekommen den Zeitpunkt der letzten Änderung. */
function marksOf(p: RecipeProgress): Record<string, Mark> {
  const marks = { ...p.marks };
  for (const d of p.done) if (!marks[d]?.on) marks[d] = { t: p.updatedAt, on: true };
  return marks;
}

export function toggleDone(p: RecipeProgress, stepId: string, now: number): RecipeProgress {
  const on = !p.done.includes(stepId);
  const done = on ? [...p.done, stepId] : p.done.filter((d) => d !== stepId);
  const marks = marksOf(p);
  marks[stepId] = { t: after(now, marks[stepId]?.t, p.since), on };
  return { ...p, done, marks, updatedAt: now };
}

export function setDone(p: RecipeProgress, stepId: string, value: boolean, now: number): RecipeProgress {
  const has = p.done.includes(stepId);
  if (has === value) return p;
  return toggleDone(p, stepId, now);
}

export function goTo(p: RecipeProgress, index: number, stepCount: number, now: number): RecipeProgress {
  const current = Math.max(0, Math.min(stepCount - 1, index));
  return current === p.current ? p : { ...p, current, currentAt: after(now, p.currentAt, p.since), updatedAt: now };
}

/**
 * Automatischer Sprung beim Öffnen. Bekommt keinen Zeitstempel, damit ein veralteter Stand auf
 * diesem Gerät nicht die Stelle überschreibt, an der auf einem anderen Gerät gekocht wird.
 */
export function jumpTo(p: RecipeProgress, index: number): RecipeProgress {
  return index === p.current ? p : { ...p, current: index };
}

/** Letzter Zeitpunkt, den dieses Gerät von dem Durchgang kennt */
function lastKnown(p: RecipeProgress): number {
  return Math.max(
    p.since ?? 0,
    p.currentAt ?? 0,
    p.finishedAt ?? 0,
    (p.startedAt ?? -1) + 1,
    (p.servingsAt ?? -1) + 1,
    ...Object.values(marksOf(p)).map((m) => m.t),
  );
}

/** Leerer Durchgang, der den alten ablöst. Er bleibt gespeichert, damit andere Geräte davon erfahren. */
function replaced(now: number, since: number): RecipeProgress {
  return { ...empty(now), since };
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

// ---------- Zusammenführen zweier Geräte ----------

/**
 * Führt zwei Stände desselben Durchgangs zusammen. Pro Schritt gilt der letzte Tipp. Das Ergebnis
 * hängt nicht von der Reihenfolge ab, deshalb landen alle Geräte beim selben Stand.
 */
export function mergeProgress(a: RecipeProgress, b: RecipeProgress): RecipeProgress {
  let since = Math.max(a.since ?? 0, b.since ?? 0);
  // Auf einem Gerät fertig gekocht und danach auf dem anderen neu begonnen: Es gilt der neue Durchgang
  for (const [x, y] of [[a, b], [b, a]]) {
    if (x.finishedAt !== undefined && y.startedAt !== undefined && y.startedAt > x.finishedAt) since = Math.max(since, x.finishedAt);
  }

  const marks: Record<string, Mark> = {};
  for (const [id, m] of [...Object.entries(marksOf(a)), ...Object.entries(marksOf(b))]) {
    if (m.t <= since) continue;
    const other = marks[id];
    if (!other || m.t > other.t || (m.t === other.t && m.on)) marks[id] = m;
  }

  const newest = (va: number | undefined, ta: number | undefined, vb: number | undefined, tb: number | undefined) => {
    const list = [{ v: va, t: ta ?? 0 }, { v: vb, t: tb ?? 0 }].filter((x) => x.v !== undefined && (since === 0 || x.t > since));
    list.sort((x, y) => y.t - x.t || y.v! - x.v!);
    return list[0];
  };
  const current = newest(a.current, a.currentAt, b.current, b.currentAt);
  const servings = newest(a.servings, a.servingsAt, b.servings, b.servingsAt);
  const started = [a.startedAt, b.startedAt].filter((t): t is number => t !== undefined && t >= since);
  const finishedAt = Math.max(a.finishedAt ?? 0, b.finishedAt ?? 0);

  return {
    done: Object.keys(marks).filter((id) => marks[id].on).sort(),
    current: current?.v ?? 0,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
    marks,
    ...(current?.t ? { currentAt: current.t } : {}),
    ...(started.length ? { startedAt: Math.max(...started) } : {}),
    ...(servings ? { servings: servings.v } : {}),
    ...(servings?.t ? { servingsAt: servings.t } : {}),
    ...(since ? { since } : {}),
    ...(finishedAt > since ? { finishedAt } : {}),
  };
}

export function mergeMaps(a: ProgressMap, b: ProgressMap, now: number): ProgressMap {
  const out: ProgressMap = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const merged = mergeProgress(a[key] ?? b[key], b[key] ?? a[key]);
    if (now - merged.updatedAt <= STALE_AFTER_MS) out[key] = merged;
  }
  return out;
}

export function serialize(m: ProgressMap): string {
  return JSON.stringify({ v: 1, recipes: m });
}

export function deserialize(raw: string | null, now: number): ProgressMap {
  if (!raw) return {};
  try {
    return parseMap(JSON.parse(raw)?.recipes, now);
  } catch {
    return {};
  }
}

/** Liest gespeicherten Fortschritt und lässt Kaputtes und Altes weg */
export function parseMap(data: unknown, now: number): ProgressMap {
  if (!data || typeof data !== 'object') return {};
  const out: ProgressMap = {};
  for (const [id, v] of Object.entries(data as Record<string, unknown>)) {
    const p = (v ?? {}) as Partial<RecipeProgress>;
    if (!Array.isArray(p.done) || typeof p.updatedAt !== 'number') continue;
    if (now - p.updatedAt > STALE_AFTER_MS) continue;
    const marks = p.marks && typeof p.marks === 'object'
      ? Object.fromEntries(
          Object.entries(p.marks)
            .filter(([, m]) => typeof m?.t === 'number' && typeof m.on === 'boolean')
            .map(([step, m]) => [step, { t: m.t, on: m.on }]),
        )
      : undefined;
    out[id] = {
      done: p.done.filter((d): d is string => typeof d === 'string'),
      current: typeof p.current === 'number' && p.current >= 0 ? Math.floor(p.current) : 0,
      updatedAt: p.updatedAt,
      ...(typeof p.startedAt === 'number' ? { startedAt: p.startedAt } : {}),
      ...(typeof p.servings === 'number' && p.servings > 0 ? { servings: p.servings } : {}),
      ...(marks ? { marks } : {}),
      ...(typeof p.currentAt === 'number' ? { currentAt: p.currentAt } : {}),
      ...(typeof p.servingsAt === 'number' ? { servingsAt: p.servingsAt } : {}),
      ...(typeof p.since === 'number' ? { since: p.since } : {}),
      ...(typeof p.finishedAt === 'number' ? { finishedAt: p.finishedAt } : {}),
    };
  }
  return out;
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
  // (nur ablösen, was dieses Gerät kennt: auf einem anderen läuft vielleicht schon der nächste Durchgang)
  const now = Date.now();
  const base = !p ? empty(now) : isRunning(p, stepIds) ? p : replaced(now, lastKnown(p));
  const at = after(now, base.since);
  saveProgress({ ...progress.get(), [key]: { ...base, startedAt: at, updatedAt: now, ...(servings ? { servings, servingsAt: at } : {}) } });
}

export function setSessionServings(key: string, stepIds: string[], servings: number) {
  updateProgress(key, stepIds, (p) => ({ ...p, servings, servingsAt: after(Date.now(), p.servingsAt, p.since), updatedAt: Date.now() }));
}

export function saveProgress(map: ProgressMap) {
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
  const allDone = stepIds.length > 0 && stepIds.every((id) => next.done.includes(id));
  const finished = allDone ? { finishedAt: Math.max(...Object.values(marksOf(next)).map((m) => m.t)) } : {};
  saveProgress({ ...progress.get(), [recipeId]: { ...next, ...finished } });
}

export function resetProgress(recipeId: string) {
  const p = progress.get()[recipeId];
  if (!p) return;
  const now = Date.now();
  saveProgress({ ...progress.get(), [recipeId]: replaced(now, Math.max(now, lastKnown(p))) });
}
