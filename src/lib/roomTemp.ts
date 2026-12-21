/**
 * Gehzeit nach Raumtemperatur. Faustregel: Je 5 °C wärmer halbiert sich die Gehzeit, je 5 °C
 * kälter verdoppelt sie sich. Stufenlos gerechnet: Faktor = 2^((Bezug − Raum) / 5).
 *
 * Welche Schritte betroffen sind:
 *  - Schritte mit "room_temp_ref": Zahl (Bezugstemperatur) im Rezept.
 *  - Ohne Angabe erkennt die App Gehschritte selbst: Hefe-Rezept (Tag oder Zutat mit „Hefe“),
 *    Schritt „warten“, im Titel oder Text steht „Raumtemperatur“ und nicht „Kühlschrank“.
 *    Bezug ist dann 22 °C.
 *  - "room_temp_ref": false schaltet die Anpassung für einen Schritt ab.
 */
import type { Recipe, Step } from './schema';
import { createStore } from './store';

export const DEFAULT_REF_TEMP = 22;
export const DEFAULT_ROOM_TEMP = 22;
export const MIN_ROOM_TEMP = 10;
export const MAX_ROOM_TEMP = 35;

export function proofFactor(roomTemp: number, refTemp: number): number {
  return Math.pow(2, (refTemp - roomTemp) / 5);
}

export function isYeastRecipe(r: Recipe): boolean {
  return (r.tags ?? []).some((t) => /hefe/i.test(t)) || r.ingredients.some((i) => /hefe/i.test(i.name));
}

/** Bezugstemperatur eines Schritts oder null, wenn die Dauer nicht von der Raumtemperatur abhängt. */
export function stepRefTemp(recipe: Recipe, step: Step, yeast = isYeastRecipe(recipe)): number | null {
  if (step.room_temp_ref === false) return null;
  if (typeof step.room_temp_ref === 'number') return step.room_temp_ref;
  if (!yeast || step.type !== 'warten' || !step.duration_min) return null;
  const text = `${step.title} ${step.content}`;
  if (!/raumtemperatur/i.test(text) || /kühlschrank|kuehlschrank/i.test(text)) return null;
  return DEFAULT_REF_TEMP;
}

export function hasTempSteps(recipe: Recipe): boolean {
  const yeast = isYeastRecipe(recipe);
  return recipe.steps.some((s) => stepRefTemp(recipe, s, yeast) !== null);
}

/** Rundet angepasste Dauern: unter einer Stunde auf ganze Minuten, darüber auf 5 Minuten. */
export function roundDuration(sec: number): number {
  const unit = sec >= 3600 ? 300 : 60;
  return Math.max(60, Math.round(sec / unit) * unit);
}

/**
 * Liefert das Rezept mit an die Raumtemperatur angepassten Dauern. Betroffene Schritte bekommen
 * `temp` mit den Originaldauern. Ohne betroffene Schritte kommt dasselbe Objekt zurück.
 */
export function applyRoomTemp(recipe: Recipe, roomTemp: number): Recipe {
  const yeast = isYeastRecipe(recipe);
  let changed = false;
  const steps = recipe.steps.map((s) => {
    const ref = stepRefTemp(recipe, s, yeast);
    if (ref === null || !s.duration_min) return s;
    changed = true;
    const factor = proofFactor(roomTemp, ref);
    const same = Math.abs(factor - 1) < 1e-9;
    const min = same ? s.duration_min : roundDuration(s.duration_min * factor);
    let max = s.duration_max ? (same ? s.duration_max : roundDuration(s.duration_max * factor)) : undefined;
    if (max !== undefined && max <= min) max = undefined;
    return {
      ...s,
      duration_min: min,
      ...(max !== undefined ? { duration_max: max } : { duration_max: undefined }),
      temp: { ref, room: roomTemp, factor, orig_min: s.duration_min, orig_max: s.duration_max },
    };
  });
  return changed ? { ...recipe, steps } : recipe;
}

/** „halb so lang“, „1,5× so lang“ … für die Anzeige. */
export function describeFactor(f: number): string {
  if (Math.abs(f - 1) < 0.02) return 'unverändert';
  if (Math.abs(f - 0.5) < 0.02) return 'halb so lang';
  if (Math.abs(f - 2) < 0.02) return 'doppelt so lang';
  const pct = Math.round(Math.abs(f - 1) * 100);
  return f < 1 ? `${pct} % kürzer` : `${pct} % länger`;
}

// ---------- Einstellung (pro Gerät) ----------

const KEY = 'rezept.roomtemp.v1';

export function clampRoomTemp(t: number): number {
  if (!Number.isFinite(t)) return DEFAULT_ROOM_TEMP;
  return Math.max(MIN_ROOM_TEMP, Math.min(MAX_ROOM_TEMP, Math.round(t * 2) / 2));
}

export const roomTemp = createStore<number>(DEFAULT_ROOM_TEMP);

export function initRoomTemp() {
  try {
    const v = Number(localStorage.getItem(KEY));
    if (localStorage.getItem(KEY) !== null && Number.isFinite(v)) roomTemp.set(clampRoomTemp(v));
  } catch {
    /* ignorieren */
  }
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue !== null) roomTemp.set(clampRoomTemp(Number(e.newValue)));
  });
}

export function setRoomTemp(t: number) {
  const v = clampRoomTemp(t);
  roomTemp.set(v);
  try {
    localStorage.setItem(KEY, String(v));
  } catch {
    /* ignorieren */
  }
}
