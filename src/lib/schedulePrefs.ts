import { createStore } from './store';
import type { ScheduleMode } from './schedule';
import type { Recipe } from './schema';
import { totalDuration } from './recipeStats';
import { atDayTime, roundTo5Min } from './timefmt';

const KEY = 'rezept.schedule.v1';
/** Zählt bei jeder Änderung hoch, damit alle offenen Ansichten eines Rezepts denselben Plan zeigen */
export const schedulePrefsVersion = createStore(0);

export interface SchedulePrefs {
  mode: ScheduleMode;
  anchor: number;
}

export function loadSchedulePrefs(recipeId: string): SchedulePrefs | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')[recipeId];
    if (v && (v.mode === 'start' || v.mode === 'ende') && typeof v.anchor === 'number') return v;
  } catch {
    /* ignorieren */
  }
  return null;
}

export function saveSchedulePrefs(recipeId: string, p: SchedulePrefs) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    all[recipeId] = p;
    localStorage.setItem(KEY, JSON.stringify(all));
    schedulePrefsVersion.set((v) => v + 1);
  } catch {
    /* ignorieren */
  }
}

/** Lange Rezepte: „fertig um 12:00“ am ersten Tag, an dem das noch zu schaffen ist. Sonst: ab jetzt. */
export function defaultPrefs(recipe: Recipe, now: number): { mode: ScheduleMode; anchor: number } {
  const total = totalDuration(recipe);
  if (total.max <= 8 * 3600) return { mode: 'start', anchor: roundTo5Min(now) };
  for (let d = 0; d < 7; d++) {
    const anchor = atDayTime(now, d, '12:00');
    if (anchor - total.min * 1000 >= now) return { mode: 'ende', anchor };
  }
  return { mode: 'start', anchor: roundTo5Min(now) };
}

