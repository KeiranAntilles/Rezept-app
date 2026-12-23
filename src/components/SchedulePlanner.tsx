import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Recipe } from '../lib/schema';
import { computeSchedule, isNight, isSpan, kitchenBlocks, scheduleToEvents, type Schedule, type ScheduleMode } from '../lib/schedule';
import { defaultPrefs, loadSchedulePrefs, saveSchedulePrefs, schedulePrefsVersion, type SchedulePrefs } from '../lib/schedulePrefs';
import { atDayTime, dayDiff, formatClockTime, formatDayTime, formatWindow, roundTo5Min } from '../lib/timefmt';
import { formatDurationRange } from '../lib/duration';
import { buildIcs, shareIcs } from '../lib/ics';
import { useStore } from '../lib/store';
import { now as nowStore } from '../lib/timerStore';

/** Zeitplan-Zustand eines Rezepts (pro Gerät gemerkt). */
export function useSchedule(recipe: Recipe, key: string = recipe.id) {
  const tick = useStore(nowStore);
  // „jetzt“ nur minütlich ändern, damit nicht ständig neu gerechnet wird
  const now = Math.floor(tick / 60_000) * 60_000;
  const [prefs, setPrefsState] = useState<SchedulePrefs>(() => loadSchedulePrefs(key) ?? defaultPrefs(recipe, Date.now()));
  const version = useStore(schedulePrefsVersion);
  useEffect(() => {
    const saved = loadSchedulePrefs(key);
    if (saved) setPrefsState(saved);
  }, [version, key]);
  const setPrefs = (p: SchedulePrefs) => {
    setPrefsState(p);
    saveSchedulePrefs(key, p);
  };
  const schedule = useMemo(() => computeSchedule(recipe, prefs.mode, prefs.anchor), [recipe, prefs.mode, prefs.anchor]);
  return { now, prefs, setPrefs, schedule };
}

export function exportSchedule(recipe: Recipe, schedule: Schedule, factor: number, ids?: string[]) {
  const events = scheduleToEvents(recipe, schedule, factor, ids);
  const name = ids && ids.length === 1 ? `${recipe.id}-${ids[0]}.ics` : `${recipe.id}-zeitplan.ics`;
  void shareIcs(name, buildIcs(events));
}

interface Props {
  recipe: Recipe;
  factor: number;
  now: number;
  prefs: SchedulePrefs;
  setPrefs: (p: SchedulePrefs) => void;
  schedule: Schedule;
  initiallyOpen?: boolean;
}

/** Zeitplan direkt in der Rezeptansicht: zugeklappt nur die Zusammenfassung, aufgeklappt die Einstellungen. */
export function SchedulePlanner({ recipe, factor, now, prefs, setPrefs, schedule, initiallyOpen = false }: Props) {
  const [open, setOpen] = useState(initiallyOpen);
  const [showKitchen, setShowKitchen] = useState(false);
  const blocks = useMemo(() => kitchenBlocks(schedule), [schedule]);

  const dayOffset = dayDiff(now, prefs.anchor);
  const time = formatClockTime(prefs.anchor);
  const setMode = (mode: ScheduleMode) => setPrefs({ ...prefs, mode });
  const setDay = (d: number) => setPrefs({ ...prefs, anchor: atDayTime(now, d, time) });
  const setTime = (t: string) => t && setPrefs({ ...prefs, anchor: atDayTime(now, dayOffset, t) });
  const setDate = (v: string) => {
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return;
    const target = new Date(+m[1], +m[2] - 1, +m[3]).getTime();
    setPrefs({ ...prefs, anchor: atDayTime(now, dayDiff(now, target), time) });
  };
  const anchorDateValue = (() => {
    const d = new Date(prefs.anchor);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const startLate = prefs.mode === 'ende' && schedule.start.to < now - 60_000;
  const startEarlyPast = prefs.mode === 'ende' && schedule.start.from < now - 60_000 && !startLate;

  const headline =
    prefs.mode === 'ende' ? (
      <>
        Fertig {formatDayTime(prefs.anchor, now)} · Anfangen {isSpan(schedule.start) ? 'zwischen ' : 'um '}
        <strong>{formatWindow(schedule.start.from, schedule.start.to, now)}</strong>
      </>
    ) : (
      <>
        Start {formatDayTime(prefs.anchor, now)} · Fertig {isSpan(schedule.end) ? 'zwischen ' : 'um '}
        <strong>{formatWindow(schedule.end.from, schedule.end.to, now)}</strong>
      </>
    );

  return (
    <section class={`card planner ${startLate ? 'warn' : ''}`} id="zeitplan">
      <button class="planner-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span class="planner-title">🕒 Zeitplan</span>
        <span class="planner-summary">{headline}</span>
        <span class="planner-toggle" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {startLate && <p class="warn-text">Das schaffst du nicht mehr: Der späteste Beginn ist schon vorbei. Wähle eine spätere Fertigzeit.</p>}

      {open && (
        <div class="planner-body">
          <div class="segmented" role="tablist" aria-label="Planungsart">
            <button role="tab" aria-selected={prefs.mode === 'ende'} class={prefs.mode === 'ende' ? 'on' : ''} onClick={() => setMode('ende')}>Fertig sein um</button>
            <button role="tab" aria-selected={prefs.mode === 'start'} class={prefs.mode === 'start' ? 'on' : ''} onClick={() => setMode('start')}>Anfangen um</button>
          </div>
          <div class="day-chips">
            {['Heute', 'Morgen', 'Übermorgen'].map((label, d) => (
              <button key={d} class={`chip-btn ${dayOffset === d ? 'primary' : ''}`} onClick={() => setDay(d)}>{label}</button>
            ))}
            <label class={`chip-btn date-chip ${dayOffset < 0 || dayOffset > 2 ? 'primary' : ''}`}>
              📅 Anderes Datum
              <input type="date" value={anchorDateValue} onChange={(e) => setDate((e.target as HTMLInputElement).value)} aria-label="Anderes Datum" />
            </label>
          </div>
          <div class="time-row">
            <input class="time-input" type="time" value={time} step={300} onChange={(e) => setTime((e.target as HTMLInputElement).value)} aria-label="Uhrzeit" />
            {prefs.mode === 'start' && <button class="btn" onClick={() => setPrefs({ ...prefs, anchor: roundTo5Min(Date.now()) })}>Jetzt</button>}
          </div>

          {prefs.mode === 'ende' && isSpan(schedule.start) && (
            <p class="muted">Früher anfangen gibt dir Puffer, falls die Gare lange braucht. Spätestens zur zweiten Uhrzeit, wenn alles zügig geht.</p>
          )}
          {startEarlyPast && <p class="warn-text">Achtung, knapp: Der frühe Beginn ist schon vorbei. Ab jetzt geht es nur, wenn die Spannen eher kurz ausfallen.</p>}
          <div class="split">
            <div><span class="badge aktiv">Aktiv</span> {formatDurationRange(schedule.activeSec.min, schedule.activeSec.max) || '–'}</div>
            <div><span class="badge warten">Warten</span> {formatDurationRange(schedule.waitSec.min, schedule.waitSec.max) || '–'}</div>
          </div>

          <div class="step-actions">
            <button class="btn" onClick={() => setShowKitchen(!showKitchen)} aria-expanded={showKitchen}>
              {showKitchen ? 'Küchenzeiten ausblenden' : '👩‍🍳 Wann muss ich in die Küche?'}
            </button>
            <button class="btn" onClick={() => exportSchedule(recipe, schedule, factor)}>📅 Alles in den Kalender</button>
          </div>

          {showKitchen && (
            <ol class="timeline">
              {blocks.map((b, i) => (
                <li key={i} class="tl-item type-aktiv">
                  <div class="tl-time">
                    {formatWindow(b.start.from, b.start.to, now)}
                    {isNight(b.start.from) && <span title="Nachts"> 🌙</span>}
                  </div>
                  <div class="tl-body">
                    <strong>In der Küche: {formatDurationRange(b.workMin, b.workMax)}</strong>
                    <div class="muted">{b.steps.map((s) => s.title).join(' · ')}</div>
                  </div>
                  <button class="icon-btn small" onClick={() => exportSchedule(recipe, schedule, factor, b.steps.map((s) => s.stepId))} aria-label="In den Kalender">📅</button>
                </li>
              ))}
            </ol>
          )}
          <p class="muted small">Die Uhrzeiten stehen bei jedem Schritt unten. Ein Kalendereintrag (📅) erinnert zuverlässig, auch wenn die App geschlossen ist.</p>
        </div>
      )}
    </section>
  );
}
