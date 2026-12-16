import type { Recipe, StepType } from './schema';
import { stepRepeat } from './recipeStats';
import type { IcsEvent } from './ics';
import { renderContentText } from './scale';

/**
 * Zeitplanberechnung mit Spannen (Intervallrechnung).
 *
 * Jeder Schritt hat eine Dauer [min, max] (× repeat). Daraus ergibt sich für jeden Schritt
 * ein Zeitfenster für Beginn und Ende:
 *  - Modus "start": Du fängst zur Zeit T an. Beginn von Schritt i liegt zwischen
 *    T + Σmin(vorher) und T + Σmax(vorher). Die Spannen werden nach hinten breiter.
 *  - Modus "ende": Du willst zur Zeit E fertig sein. Beginn von Schritt i liegt zwischen
 *    E − Σmax(i..n) (frühestens, falls alles lange dauert) und E − Σmin(i..n) (spätestens).
 *    Die Spannen werden nach vorne breiter.
 */

export type ScheduleMode = 'start' | 'ende';

export interface Window {
  from: number; // Epoch-ms
  to: number;
}

export interface ScheduledStep {
  stepId: string;
  index: number;
  title: string;
  type: StepType;
  repeat: number;
  durMin: number; // Sekunden inkl. Wiederholungen
  durMax: number;
  hasDuration: boolean;
  start: Window;
  end: Window;
}

export interface Schedule {
  mode: ScheduleMode;
  anchor: number;
  steps: ScheduledStep[];
  start: Window;
  end: Window;
  activeSec: { min: number; max: number };
  waitSec: { min: number; max: number };
}

export function computeSchedule(recipe: Recipe, mode: ScheduleMode, anchor: number): Schedule {
  const durs = recipe.steps.map((s) => {
    const k = stepRepeat(s);
    const min = (s.duration_min ?? 0) * k;
    const max = (s.duration_max ?? s.duration_min ?? 0) * k;
    return { min, max };
  });
  const n = durs.length;
  const steps: ScheduledStep[] = [];
  const ms = 1000;

  if (mode === 'start') {
    let accMin = 0;
    let accMax = 0;
    recipe.steps.forEach((s, i) => {
      const start = { from: anchor + accMin * ms, to: anchor + accMax * ms };
      accMin += durs[i].min;
      accMax += durs[i].max;
      const end = { from: anchor + accMin * ms, to: anchor + accMax * ms };
      steps.push(mk(s, i, durs[i], start, end));
    });
  } else {
    // Summen von hinten
    const restMin = new Array<number>(n + 1).fill(0);
    const restMax = new Array<number>(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      restMin[i] = restMin[i + 1] + durs[i].min;
      restMax[i] = restMax[i + 1] + durs[i].max;
    }
    recipe.steps.forEach((s, i) => {
      const start = { from: anchor - restMax[i] * ms, to: anchor - restMin[i] * ms };
      const end = { from: anchor - restMax[i + 1] * ms, to: anchor - restMin[i + 1] * ms };
      steps.push(mk(s, i, durs[i], start, end));
    });
  }

  const sum = (t: StepType) =>
    steps.filter((s) => s.type === t).reduce((a, s) => ({ min: a.min + s.durMin, max: a.max + s.durMax }), { min: 0, max: 0 });

  return {
    mode,
    anchor,
    steps,
    start: steps.length ? steps[0].start : { from: anchor, to: anchor },
    end: steps.length ? steps[steps.length - 1].end : { from: anchor, to: anchor },
    activeSec: sum('aktiv'),
    waitSec: sum('warten'),
  };
}

function mk(
  s: Recipe['steps'][number],
  index: number,
  d: { min: number; max: number },
  start: Window,
  end: Window,
): ScheduledStep {
  return {
    stepId: s.id,
    index,
    title: s.title,
    type: s.type,
    repeat: stepRepeat(s),
    durMin: d.min,
    durMax: d.max,
    hasDuration: d.max > 0,
    start,
    end,
  };
}

export interface KitchenBlock {
  steps: ScheduledStep[];
  start: Window;
  end: Window;
  workMin: number;
  workMax: number;
}

/**
 * Fasst aufeinanderfolgende aktive Schritte zu „Küchenblöcken“ zusammen: die Zeiten, in denen
 * du wirklich in der Küche sein musst. Wartezeiten trennen die Blöcke.
 */
export function kitchenBlocks(schedule: Schedule): KitchenBlock[] {
  const blocks: KitchenBlock[] = [];
  let cur: ScheduledStep[] = [];
  const flush = () => {
    if (!cur.length) return;
    blocks.push({
      steps: cur,
      start: cur[0].start,
      end: cur[cur.length - 1].end,
      workMin: cur.reduce((a, s) => a + s.durMin, 0),
      workMax: cur.reduce((a, s) => a + s.durMax, 0),
    });
    cur = [];
  };
  for (const s of schedule.steps) {
    if (s.type === 'aktiv') cur.push(s);
    else if (s.hasDuration) flush();
    // wartende Schritte ohne Dauer unterbrechen keinen Block
  }
  flush();
  return blocks;
}

/** true, wenn ein Zeitpunkt in die Nacht fällt (22–6 Uhr Ortszeit). */
export function isNight(ms: number): boolean {
  const h = new Date(ms).getHours();
  return h >= 22 || h < 6;
}

/** Ob ein Zeitfenster eine echte Spanne ist (mehr als eine Minute Unterschied). */
export function isSpan(w: Window): boolean {
  return w.to - w.from >= 60_000;
}

// ---------- Kalenderexport ----------

/**
 * Wandelt Schritte in Kalendereinträge um. Die Einträge sind bewusst kurz, damit der Kalender
 * nicht mit stundenlangen Blöcken zugestellt wird; die Spannen stehen in der Beschreibung.
 *  - aktive Schritte: Eintrag ab frühestem Beginn, so lang wie der Schritt höchstens dauert.
 *  - Warteschritte: 15-Minuten-Eintrag zum frühesten Ende der Wartezeit, denn dann musst du
 *    wieder ran.
 * Jeder Eintrag erinnert zu seinem Beginn.
 */
export function scheduleToEvents(
  recipe: Recipe,
  schedule: Schedule,
  factor: number,
  stepIds?: string[],
  fmt: (from: number, to: number) => string = defaultWindowText,
): IcsEvent[] {
  const pick = stepIds ? new Set(stepIds) : null;
  const out: IcsEvent[] = [];
  schedule.steps.forEach((s, i) => {
    if (pick && !pick.has(s.stepId)) return;
    const step = recipe.steps[s.index];
    const text = renderContentText(step.content, recipe.ingredients, factor);
    const next = schedule.steps[i + 1];
    const uid = `${recipe.id}-${s.stepId}-${schedule.anchor}@rezepte`;
    if (s.type === 'warten' && s.hasDuration) {
      const window = isSpan(s.end) ? `\n\nWeiter zwischen ${fmt(s.end.from, s.end.to)}.` : '';
      out.push({
        uid,
        start: s.end.from,
        end: s.end.from + 15 * 60_000,
        title: `${recipe.title}: ${s.title} vorbei${next ? ` → ${next.title}` : ''}`,
        description: `${s.title}: ${text}${window}${next ? `\n\nDanach: ${next.title}` : ''}`,
        alarms: [{ related: 'start', minutesBefore: 0 }],
      });
    } else {
      const window = isSpan(s.start) ? `\n\nBeginn zwischen ${fmt(s.start.from, s.start.to)}.` : '';
      out.push({
        uid,
        start: s.start.from,
        end: s.start.from + Math.max(s.durMax * 1000, 5 * 60_000),
        title: `${recipe.title}: ${s.title}`,
        description: text + window,
        alarms: [{ related: 'start', minutesBefore: 0 }],
      });
    }
  });
  return out;
}

function defaultWindowText(from: number, to: number): string {
  const f = (ms: number) => {
    const d = new Date(ms);
    return `${d.getDate()}.${d.getMonth() + 1}. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  return `${f(from)} und ${f(to)}`;
}
