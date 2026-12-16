/**
 * Steckplatz für System-Timer. Die Web-App selbst kann keinen Alarm beim Betriebssystem
 * hinterlegen; Plattformen, die das können, registrieren hier eine Umsetzung:
 *  - iPad/iPhone: Kurzbefehle-App (shortcut.ts)
 *  - später Android-App (Capacitor): AlarmManager / System-Timer
 * Der Timer-Speicher (timerStore.ts) ruft schedule/cancel auf, ohne die Plattform zu kennen.
 */
import type { Timer } from './timers';

export interface SystemTimerBackend {
  name: string;
  /** Ob die Umsetzung gerade aktiv ist (z. B. vom Nutzer eingeschaltet). */
  isEnabled(): boolean;
  schedule(timer: Timer): void;
  cancel(timerId: string): void;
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
