/**
 * Optional für iPad/iPhone: Beim Timerstart zusätzlich den System-Timer über die
 * Kurzbefehle-App stellen. Der System-Timer klingelt auch, wenn die Web-App im Hintergrund ist.
 * Einrichtung: siehe README, Abschnitt „iPad: System-Timer über Kurzbefehle“.
 */
import { createStore } from './store';
import { registerSystemTimer } from './systemTimer';

export interface ShortcutSettings {
  enabled: boolean;
  name: string;
}

const KEY = 'rezept.shortcut.v1';
export const DEFAULT_SHORTCUT_NAME = 'Rezept-Timer';

export const shortcutSettings = createStore<ShortcutSettings>({ enabled: false, name: DEFAULT_SHORTCUT_NAME });

export function initShortcutSettings() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v && typeof v.enabled === 'boolean') {
      shortcutSettings.set({ enabled: v.enabled, name: typeof v.name === 'string' && v.name.trim() ? v.name : DEFAULT_SHORTCUT_NAME });
    }
  } catch {
    /* ignorieren */
  }
  shortcutSettings.subscribe((s) => localStorage.setItem(KEY, JSON.stringify(s)));
  registerShortcutTimer();
}

/** URL, die den Kurzbefehl mit der Dauer in Sekunden als Texteingabe startet. */
export function buildShortcutUrl(name: string, durationSec: number): string {
  const n = encodeURIComponent(name.trim() || DEFAULT_SHORTCUT_NAME);
  return `shortcuts://run-shortcut?name=${n}&input=text&text=${Math.round(durationSec)}`;
}

/** iPad meldet sich in Safari als „Macintosh“, hat aber einen Touchscreen. */
export function isAppleTouchDevice(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0): boolean {
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

/** Kurzbefehle als System-Timer-Umsetzung anmelden. Abbrechen ist über Kurzbefehle nicht möglich. */
export function registerShortcutTimer() {
  registerSystemTimer({
    name: 'kurzbefehle',
    isEnabled: () => shortcutSettings.get().enabled,
    schedule: (t) => {
      window.location.href = buildShortcutUrl(shortcutSettings.get().name, Math.max(1, (t.endsAt - Date.now()) / 1000));
    },
    cancel: () => {},
  });
}
