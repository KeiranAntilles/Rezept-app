/**
 * Steckplatz für System-Timer. Die Web-App selbst kann keinen Alarm beim Betriebssystem
 * hinterlegen; Plattformen, die das können, registrieren hier eine Umsetzung:
 *  - iPad/iPhone: Kurzbefehle-App (shortcut.ts)
 *  - Android-App (Capacitor): Wecker des Systems (androidAlarm.ts)
 * Der Timer-Speicher (timerStore.ts) ruft schedule/cancel auf, ohne die Plattform zu kennen.
 */
import type { Timer } from './timers';

export interface SystemTimerBackend {
  name: string;
  /** Ob die Umsetzung gerade aktiv ist (z. B. vom Nutzer eingeschaltet). */
  isEnabled(): boolean;
  schedule(timer: Timer): void;
  cancel(timerId: string): void;
  /** Endzeit verschoben (+1 Min.). Fehlt, wenn die Plattform das nicht kann. */
  reschedule?(timer: Timer): void;
  /** Beim App-Start alle Timer mit dem System abgleichen. */
  sync?(timers: Timer[]): void;
  /** true, wenn das System selbst klingelt. Dann bleibt der Ton der Web-App aus. */
  rings?(): boolean;
}

const backends: SystemTimerBackend[] = [];

export function registerSystemTimer(b: SystemTimerBackend) {
  backends.push(b);
}

export function scheduleSystemTimer(t: Timer) {
  for (const b of backends) if (b.isEnabled()) b.schedule(t);
}

export function cancelSystemTimer(id: string) {
  for (const b of backends) if (b.isEnabled()) b.cancel(id);
}

export function rescheduleSystemTimer(t: Timer) {
  for (const b of backends) if (b.isEnabled()) b.reschedule?.(t);
}

export function syncSystemTimers(list: Timer[]) {
  for (const b of backends) if (b.isEnabled()) b.sync?.(list);
}

export function systemRings(): boolean {
  return backends.some((b) => b.isEnabled() && b.rings?.() === true);
}
