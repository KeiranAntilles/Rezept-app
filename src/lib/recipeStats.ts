import type { Recipe, Step } from './schema';

export function stepRepeat(s: Step): number {
  return s.repeat && s.repeat > 1 ? s.repeat : 1;
}

/** Gesamtdauer (min/max in Sekunden) inkl. Wiederholungen; max = min, wenn keine Spannen vorkommen. */
export function totalDuration(r: Recipe): { min: number; max: number } {
  let min = 0;
  let max = 0;
  for (const s of r.steps) {
    const k = stepRepeat(s);
    min += (s.duration_min ?? 0) * k;
    max += (s.duration_max ?? s.duration_min ?? 0) * k;
  }
  return { min, max };
}
