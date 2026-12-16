import { useStore } from '../lib/store';
import { timers, now, restart, remove, addMinute } from '../lib/timerStore';
import { sortForBar, remainingMs, isExpired } from '../lib/timers';
import { formatClock } from '../lib/duration';
import { href } from '../lib/router';

export function TimerBar() {
  const list = useStore(timers);
  const n = useStore(now);
  if (!list.length) return null;
  return (
    <div class="timerbar" role="region" aria-label="Aktive Timer">
      {sortForBar(list).map((t) => {
        const done = isExpired(t, n);
        const pct = done ? 100 : Math.min(100, (100 * (n - t.startedAt)) / (t.endsAt - t.startedAt));
        return (
          <div class={`timer-chip ${done ? 'ringing' : ''}`} key={t.id}>
            <div class="timer-progress" style={{ width: `${pct}%` }} />
            <a class="timer-info" href={`${href.recipe(t.recipeId)}`} onClick={() => scrollToStep(t.stepId)}>
              <span class="timer-label">{t.label}</span>
              <span class="timer-time" aria-live={done ? 'assertive' : 'off'}>
                {done ? 'Fertig!' : formatClock(remainingMs(t, n))}
              </span>
            </a>
            <div class="timer-actions">
              {done ? (
                <>
                  <button class="chip-btn" onClick={() => restart(t.id)} aria-label="Neu starten">↻</button>
                  <button class="chip-btn primary" onClick={() => remove(t.id)}>Aus</button>
                </>
              ) : (
                <>
                  <button class="chip-btn" onClick={() => addMinute(t.id)} aria-label="Eine Minute mehr">+1</button>
                  <button class="chip-btn" onClick={() => restart(t.id)} aria-label="Neu starten">↻</button>
                  <button class="chip-btn" onClick={() => remove(t.id)} aria-label="Timer löschen">✕</button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function scrollToStep(stepId: string) {
  setTimeout(() => document.getElementById(`step-${stepId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
}
