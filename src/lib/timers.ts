/**
 * Timer-Logik. Es wird nie heruntergezählt: Jeder Timer speichert seine Endzeit (Epoch-ms),
 * die Restzeit ergibt sich immer aus endsAt - jetzt. So überleben Timer Neuladen, Hintergrund
 * und Gerätesperre; nach der Rückkehr stimmt die Anzeige sofort.
 */

export interface Timer {
  id: string;
  recipeId: string;
  recipeTitle: string;
  /** Kochdurchgang (siehe progress.ts). Fehlt bei älteren Timern = Durchgang 1 (Rezept-ID). */
  sessionKey?: string;
  stepId: string;
  label: string;
  durationSec: number;
  startedAt: number;
  endsAt: number;
  /** Zeitpunkt, zu dem der Alarm ausgelöst wurde (null = noch nicht). */
  firedAt: number | null;
  /** Vom Nutzer bestätigt (Alarm aus). Bestätigte, abgelaufene Timer werden entfernt. */
  acknowledged: boolean;
}

export interface StartArgs {
  recipeId: string;
  recipeTitle: string;
  sessionKey?: string;
  stepId: string;
  label: string;
  durationSec: number;
}

let counter = 0;
export function newId(now: number): string {
  counter = (counter + 1) % 1e6;
  return `t${now.toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Startet einen neuen Timer. Mehrere Timer pro Schritt sind erlaubt (z. B. mehrere Ladungen). */
export function startTimer(list: Timer[], args: StartArgs, now: number): Timer[] {
  const t: Timer = {
    id: newId(now),
    ...args,
    startedAt: now,
    endsAt: now + args.durationSec * 1000,
    firedAt: null,
    acknowledged: false,
  };
  return [...list, t];
}

/** Startet einen bestehenden Timer neu (gleiche Dauer, ab jetzt). */
export function restartTimer(list: Timer[], id: string, now: number): Timer[] {
  return list.map((t) =>
    t.id === id ? { ...t, startedAt: now, endsAt: now + t.durationSec * 1000, firedAt: null, acknowledged: false } : t,
  );
}

export function addTime(list: Timer[], id: string, sec: number, now: number): Timer[] {
  return list.map((t) => {
    if (t.id !== id) return t;
    const base = Math.max(t.endsAt, now);
    return { ...t, endsAt: base + sec * 1000, firedAt: null, acknowledged: false };
  });
}

/** Zu welchem Kochdurchgang ein Timer gehört. */
export function timerSession(t: Pick<Timer, 'recipeId' | 'sessionKey'>): string {
  return t.sessionKey ?? t.recipeId;
}

export function removeTimer(list: Timer[], id: string): Timer[] {
  return list.filter((t) => t.id !== id);
}

export function remainingMs(t: Timer, now: number): number {
  return Math.max(0, t.endsAt - now);
}

export function isExpired(t: Timer, now: number): boolean {
  return t.endsAt <= now;
}

/** Timer, die abgelaufen sind, aber noch nicht gemeldet wurden. */
export function dueTimers(list: Timer[], now: number): Timer[] {
  return list.filter((t) => isExpired(t, now) && t.firedAt === null);
}

export function markFired(list: Timer[], ids: string[], now: number): Timer[] {
  const set = new Set(ids);
  return list.map((t) => (set.has(t.id) ? { ...t, firedAt: now } : t));
}

/** Klingelnde Timer: abgelaufen, gemeldet, noch nicht bestätigt. */
export function ringingTimers(list: Timer[], now: number): Timer[] {
  return list.filter((t) => isExpired(t, now) && t.firedAt !== null && !t.acknowledged);
}

/** Bestätigt (Alarm aus) und entfernt abgelaufene Timer. */
export function acknowledge(list: Timer[], id: string): Timer[] {
  return list.filter((t) => t.id !== id);
}

/** Sortiert für die Leiste: klingelnde zuerst, dann nach Endzeit. */
export function sortForBar(list: Timer[]): Timer[] {
  return [...list].sort((a, b) => a.endsAt - b.endsAt);
}

// ---------- Persistenz ----------

export const STORAGE_KEY = 'rezept.timers.v1';
/** Abgelaufene, unbestätigte Timer nach so langer Zeit verwerfen. */
export const STALE_AFTER_MS = 24 * 3600 * 1000;

export function serialize(list: Timer[]): string {
  return JSON.stringify({ v: 1, timers: list });
}

function isTimer(x: unknown): x is Timer {
  if (typeof x !== 'object' || x === null) return false;
  const t = x as Record<string, unknown>;
  return (
    typeof t.id === 'string' &&
    typeof t.recipeId === 'string' &&
    typeof t.stepId === 'string' &&
    typeof t.label === 'string' &&
    typeof t.durationSec === 'number' &&
    typeof t.startedAt === 'number' &&
    typeof t.endsAt === 'number' &&
    Number.isFinite(t.endsAt)
  );
}

/**
 * Stellt Timer aus dem Speicher wieder her. Kaputte Einträge werden ignoriert, sehr alte abgelaufene
 * Timer verworfen. Timer, die während der Abwesenheit abgelaufen sind, behalten firedAt = null und
 * werden dadurch beim nächsten Tick sofort gemeldet.
 */
export function deserialize(raw: string | null, now: number): Timer[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const arr = (data as { timers?: unknown })?.timers;
  if (!Array.isArray(arr)) return [];
  return arr
    .filter(isTimer)
    .map((t) => ({
      ...t,
      recipeTitle: typeof t.recipeTitle === 'string' ? t.recipeTitle : '',
      ...(typeof t.sessionKey === 'string' && t.sessionKey ? { sessionKey: t.sessionKey } : { sessionKey: undefined }),
      firedAt: typeof t.firedAt === 'number' ? t.firedAt : null,
      acknowledged: t.acknowledged === true,
    }))
    .filter((t) => !t.acknowledged && now - t.endsAt < STALE_AFTER_MS);
}
