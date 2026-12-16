import { useMemo, useState } from 'preact/hooks';
import type { Recipe } from '../lib/schema';
import { computeSchedule, isNight, isSpan, kitchenBlocks, scheduleToEvents, type ScheduleMode, type ScheduledStep } from '../lib/schedule';
import { defaultPrefs, loadSchedulePrefs, saveSchedulePrefs } from '../lib/schedulePrefs';
import { atDayTime, dayDiff, formatClockTime, formatDayTime, formatWindow, roundTo5Min, startOfDay } from '../lib/timefmt';
import { formatDuration, formatDurationRange } from '../lib/duration';
import { buildIcs, shareIcs } from '../lib/ics';
import { loadServings } from '../data/recipes';
import { scaleFactor } from '../lib/scale';
import { href } from '../lib/router';
import { useStore } from '../lib/store';
import { now as nowStore } from '../lib/timerStore';

export function ScheduleView({ recipe }: { recipe: Recipe }) {
  const tick = useStore(nowStore);
  // „jetzt“ nur minütlich ändern, damit die Liste nicht ständig neu rechnet
  const now = Math.floor(tick / 60_000) * 60_000;
  const [prefs, setPrefsState] = useState(() => loadSchedulePrefs(recipe.id) ?? defaultPrefs(recipe, Date.now()));
  const [onlyKitchen, setOnlyKitchen] = useState(false);
  const setPrefs = (p: { mode: ScheduleMode; anchor: number }) => {
    setPrefsState(p);
    saveSchedulePrefs(recipe.id, p);
  };

  const schedule = useMemo(() => computeSchedule(recipe, prefs.mode, prefs.anchor), [recipe, prefs.mode, prefs.anchor]);
  const blocks = useMemo(() => kitchenBlocks(schedule), [schedule]);
  const factor = scaleFactor(recipe.base_servings, loadServings(recipe));

  const dayOffset = dayDiff(now, prefs.anchor);
  const time = formatClockTime(prefs.anchor);
  const setDay = (d: number) => setPrefs({ ...prefs, anchor: atDayTime(now, d, time) });
  const setTime = (t: string) => t && setPrefs({ ...prefs, anchor: atDayTime(now, dayOffset, t) });
  const setDate = (v: string) => {
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return;
    const target = new Date(+m[1], +m[2] - 1, +m[3]).getTime();
    setPrefs({ ...prefs, anchor: atDayTime(now, dayDiff(now, target), time) });
  };

  const exportSteps = (ids?: string[]) => {
    const events = scheduleToEvents(recipe, schedule, factor, ids);
    const name = ids && ids.length === 1 ? `${recipe.id}-${ids[0]}.ics` : `${recipe.id}-zeitplan.ics`;
    void shareIcs(name, buildIcs(events));
  };

  const startLate = schedule.start.to < now - 60_000;
  const startEarlyPast = schedule.start.from < now - 60_000 && !startLate;
  const anchorDateValue = (() => {
    const d = new Date(prefs.anchor);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  let prevDay: number | undefined;

  return (
    <article class="schedule">
      <p><a href={href.recipe(recipe.id)}>← {recipe.title}</a></p>
      <h1>Zeitplan</h1>

      <section class="card">
        <div class="segmented" role="tablist" aria-label="Planungsart">
          <button role="tab" aria-selected={prefs.mode === 'ende'} class={prefs.mode === 'ende' ? 'on' : ''} onClick={() => setPrefs({ ...prefs, mode: 'ende' })}>
            Fertig sein um
          </button>
          <button role="tab" aria-selected={prefs.mode === 'start'} class={prefs.mode === 'start' ? 'on' : ''} onClick={() => setPrefs({ ...prefs, mode: 'start' })}>
            Anfangen um
          </button>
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
          {prefs.mode === 'start' && (
            <button class="btn" onClick={() => setPrefs({ ...prefs, anchor: roundTo5Min(Date.now()) })}>Jetzt</button>
          )}
        </div>
        <p class="anchor-label">{prefs.mode === 'ende' ? 'Fertig' : 'Start'}: <strong>{formatDayTime(prefs.anchor, now)}</strong></p>
      </section>

      <section class={`card summary ${startLate ? 'warn' : ''}`}>
        {prefs.mode === 'ende' ? (
          <>
            <p class="big">
              {isSpan(schedule.start) ? 'Anfangen zwischen ' : 'Anfangen um '}
              <strong>{formatWindow(schedule.start.from, schedule.start.to, now)}</strong>
            </p>
            {isSpan(schedule.start) && (
              <p class="muted">Früher anfangen gibt dir Puffer, falls die Gare lange braucht. Spätestens zur zweiten Uhrzeit, wenn alles zügig geht.</p>
            )}
            {startLate && <p class="warn-text">Das schaffst du nicht mehr: Der späteste Beginn ist schon vorbei. Wähle eine spätere Fertigzeit.</p>}
            {startEarlyPast && <p class="warn-text">Achtung, knapp: Der frühe Beginn ist schon vorbei. Ab jetzt geht es nur, wenn die Spannen eher kurz ausfallen.</p>}
          </>
        ) : (
          <p class="big">
            {isSpan(schedule.end) ? 'Fertig zwischen ' : 'Fertig um '}
            <strong>{formatWindow(schedule.end.from, schedule.end.to, now)}</strong>
          </p>
        )}
        <div class="split">
          <div><span class="badge aktiv">Aktiv</span> {formatDurationRange(schedule.activeSec.min, schedule.activeSec.max) || '–'}</div>
          <div><span class="badge warten">Warten</span> {formatDurationRange(schedule.waitSec.min, schedule.waitSec.max) || '–'}</div>
        </div>
      </section>

      <div class="segmented" role="tablist" aria-label="Ansicht">
        <button role="tab" aria-selected={!onlyKitchen} class={!onlyKitchen ? 'on' : ''} onClick={() => setOnlyKitchen(false)}>Alle Schritte</button>
        <button role="tab" aria-selected={onlyKitchen} class={onlyKitchen ? 'on' : ''} onClick={() => setOnlyKitchen(true)}>Nur Küchenzeiten</button>
      </div>

      {onlyKitchen ? (
        <ol class="timeline">
          {blocks.map((b, i) => {
            const label = formatWindow(b.start.from, b.start.to, now);
            return (
              <li key={i} class="tl-item type-aktiv">
                <div class="tl-time">{label}{isNight(b.start.from) && <span title="Nachts"> 🌙</span>}</div>
                <div class="tl-body">
                  <strong>In der Küche: {formatDurationRange(b.workMin, b.workMax)}</strong>
                  <div class="muted">{b.steps.map((s) => s.title).join(' · ')}</div>
                </div>
                <button class="icon-btn small" onClick={() => exportSteps(b.steps.map((s) => s.stepId))} aria-label="In den Kalender">📅</button>
              </li>
            );
          })}
        </ol>
      ) : (
        <ol class="timeline">
          {schedule.steps.map((s) => {
            const label = formatWindow(s.start.from, s.start.to, now, prevDay);
            prevDay = startOfDay(s.start.from);
            return <TimelineRow key={s.stepId} s={s} label={label} onExport={() => exportSteps([s.stepId])} />;
          })}
          <li class="tl-item tl-end">
            <div class="tl-time">{formatWindow(schedule.end.from, schedule.end.to, now, prevDay)}</div>
            <div class="tl-body"><strong>Fertig</strong></div>
          </li>
        </ol>
      )}

      <div class="step-actions">
        <button class="btn" onClick={() => exportSteps()}>📅 Ganzen Zeitplan in den Kalender</button>
      </div>
      <p class="muted small">
        Ein Kalendereintrag erinnert zuverlässig, auch wenn die App geschlossen ist. Bei Warteschritten liegt die Erinnerung am frühesten Ende der Wartezeit.
      </p>
    </article>
  );
}

function TimelineRow({ s, label, onExport }: { s: ScheduledStep; label: string; onExport: () => void }) {
  return (
    <li class={`tl-item type-${s.type}`}>
      <div class="tl-time">
        {label}
        {isNight(s.start.from) && <span title="Nachts"> 🌙</span>}
      </div>
      <div class="tl-body">
        <strong>{s.title}</strong>
        <div class="muted">
          <span class={`badge ${s.type}`}>{s.type === 'aktiv' ? 'Aktiv' : 'Warten'}</span>{' '}
          {s.hasDuration ? formatDurationRange(s.durMin, s.durMax) : 'ohne Dauer'}
          {s.repeat > 1 && ` (${s.repeat}× ${formatDuration(s.durMin / s.repeat)})`}
        </div>
      </div>
      {s.hasDuration && <button class="icon-btn small" onClick={onExport} aria-label={`${s.title} in den Kalender`}>📅</button>}
    </li>
  );
}
