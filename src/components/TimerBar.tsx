import { useStore } from '../lib/store';
import { timers, now, restart, remove, addMinute } from '../lib/timerStore';
import { sortForBar, remainingMs, isExpired, timerSession } from '../lib/timers';
import { goTo, parseSessionKey, updateProgress } from '../lib/progress';
import { formatClock } from '../lib/duration';
import { href, route } from '../lib/router';
import { recipes } from '../data/recipes';

export function TimerBar() {
  const list = useStore(timers);
  const n = useStore(now);
  if (!list.length) return null;
  // Bei Timern aus mehreren Rezepten oder Durchgängen den Rezeptnamen dazuschreiben
  const many = new Set(list.map(timerSession)).size > 1;
  return (
    <div class="timerbar" role="region" aria-label="Aktive Timer">
      {sortForBar(list).map((t) => {
        const done = isExpired(t, n);
        const pct = done ? 100 : Math.min(100, (100 * (n - t.startedAt)) / (t.endsAt - t.startedAt));
        return (
          <div class={`timer-chip ${done ? 'ringing' : ''}`} key={t.id}>
            <div class="timer-progress" style={{ width: `${pct}%` }} />
            <a class="timer-info" href={timerHref(t)} onClick={(e) => openTimer(e, t)}>
              <span class="timer-label">{t.label}{many && t.recipeTitle && <span class="timer-recipe"> · {t.recipeTitle}</span>}</span>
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

function timerHref(t: { recipeId: string; sessionKey?: string }): string {
  const { n } = parseSessionKey(timerSession(t));
  // weitere Durchgänge gibt es nur im Kochmodus
  return n > 1 ? href.cook(t.recipeId, n) : href.recipe(t.recipeId);
}

/** Ist das Rezept nebeneinander schon zu sehen, dort zum Schritt gehen statt die Ansicht zu verlassen. */
function openTimer(e: Event, t: { recipeId: string; sessionKey?: string; stepId: string }) {
  const r = route.get();
  if (r.name !== 'split') return scrollToStep(t.stepId);
  const session = timerSession(t);
  const pane = document.querySelector<HTMLElement>(`.pane[data-session="${CSS.escape(session)}"]`);
  if (!pane) return scrollToStep(t.stepId);
  e.preventDefault();
  pane.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  const step = pane.querySelector(`[id="${CSS.escape(`step-${t.stepId}`)}"]`);
  if (step) return step.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const ids = recipes.get().find((x) => x.id === t.recipeId)?.steps.map((s) => s.id) ?? [];
  const index = ids.indexOf(t.stepId);
  if (index >= 0) updateProgress(session, ids, (p) => goTo(p, index, ids.length, Date.now()));
}

function scrollToStep(stepId: string) {
  setTimeout(() => document.getElementById(`step-${stepId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
}
