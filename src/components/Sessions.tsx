import type { Recipe } from '../lib/schema';
import { useStore } from '../lib/store';
import { recipes, loadServings } from '../data/recipes';
import {
  progress,
  runningSessions,
  nextSessionNumber,
  resetProgress,
  sessionKey,
  startSession,
  type RunningSession,
} from '../lib/progress';
import { timers, now as nowStore } from '../lib/timerStore';
import { isExpired, timerSession } from '../lib/timers';
import { href } from '../lib/router';
import { panesForSessions } from '../lib/panes';
import { usePaneNav, type PaneNav } from '../lib/paneNav';

/** „Krapfen“ bzw. „Krapfen (2)“ */
export function sessionTitle(title: string, n: number): string {
  return n > 1 ? `${title} (${n})` : title;
}

/** Portionszahl eines Durchgangs: Durchgang 1 nutzt die Einstellung des Rezepts, weitere ihre eigene. */
export function sessionServings(recipe: Recipe, n: number, p?: { servings?: number }): number {
  if (n > 1 && p?.servings) return p.servings;
  return loadServings(recipe);
}

export function useRunningSessions(): { sessions: RunningSession[]; byId: Map<string, Recipe> } {
  useStore(progress);
  const list = useStore(recipes);
  const byId = new Map(list.map((r) => [r.id, r]));
  const sessions = runningSessions(progress.get(), (id) => byId.get(id)?.steps.map((s) => s.id));
  return { sessions, byId };
}

/** Startet einen weiteren Durchgang eines Rezepts und öffnet ihn im Kochmodus. */
export function startNewSession(recipe: Recipe, nav: PaneNav) {
  const ids = recipe.steps.map((s) => s.id);
  const n = nextSessionNumber(progress.get(), recipe.id, ids);
  startSession(sessionKey(recipe.id, n), ids, n > 1 ? loadServings(recipe) : undefined);
  location.hash = nav.cook(recipe.id, n);
}

/** Klingelt gerade ein Timer dieses Durchgangs? */
function useRinging(): Set<string> {
  const list = useStore(timers);
  const n = useStore(nowStore);
  return new Set(list.filter((t) => isExpired(t, n)).map(timerSession));
}

/** Umschaltleiste im Kochmodus, sobald mehr als ein Durchgang läuft. */
export function SessionSwitcher({ current }: { current: string }) {
  const { sessions, byId } = useRunningSessions();
  const ringing = useRinging();
  const others = sessions.filter((s) => s.key !== current);
  if (!others.length) return null;
  return (
    <nav class="session-switcher" aria-label="Laufende Rezepte">
      {sessions.map((s) => {
        const r = byId.get(s.recipeId)!;
        const done = s.progress.done.length;
        const twin = s.n > 1 || sessions.some((o) => o.recipeId === s.recipeId && o.key !== s.key);
        return (
          <a
            key={s.key}
            class={`session-chip ${s.key === current ? 'current' : ''} ${ringing.has(s.key) ? 'ringing' : ''}`}
            href={href.cook(s.recipeId, s.n)}
            aria-current={s.key === current ? 'page' : undefined}
          >
            <span class="session-chip-title">{ringing.has(s.key) ? '⏰ ' : ''}{r.title}</span>
            <span class="session-chip-meta">{twin ? `Nr. ${s.n} · ` : ''}{done}/{r.steps.length} erledigt</span>
          </a>
        );
      })}
      <a class="session-chip" href={href.split(panesForSessions(sessions, current))}>
        <span class="session-chip-title">◫ Nebeneinander</span>
      </a>
    </nav>
  );
}

/** „Läuft gerade“ auf der Startseite. */
export function RunningSessionsCard() {
  const { sessions, byId } = useRunningSessions();
  const ringing = useRinging();
  if (!sessions.length) return null;
  const end = (s: RunningSession, title: string) => {
    if (window.confirm(`„${title}“ beenden? Die abgehakten Schritte dieses Durchgangs werden gelöscht.`)) resetProgress(s.key);
  };
  return (
    <section class="card running">
      <h2>👩‍🍳 Läuft gerade</h2>
      <ul class="running-list">
        {sessions.map((s) => {
          const r = byId.get(s.recipeId)!;
          const title = sessionTitle(r.title, s.n);
          const step = r.steps[s.progress.current];
          return (
            <li key={s.key} class={ringing.has(s.key) ? 'ringing' : ''}>
              <a class="running-item" href={href.cook(s.recipeId, s.n)}>
                <span class="running-title">{ringing.has(s.key) ? '⏰ ' : ''}{title}</span>
                <span class="muted">
                  {s.progress.done.length} von {r.steps.length} erledigt{step ? ` · jetzt: ${step.title}` : ''}
                </span>
              </a>
              <button class="icon-btn small" onClick={() => end(s, title)} aria-label={`${title} beenden`} title="Beenden">✕</button>
            </li>
          );
        })}
      </ul>
      {sessions.length > 1 && (
        <div class="step-actions">
          <a class="btn" href={href.split(panesForSessions(sessions))}>◫ Nebeneinander anzeigen</a>
        </div>
      )}
    </section>
  );
}

/** Knöpfe „Kochmodus starten“ / „Weiterkochen“ / „Noch einmal parallel kochen“ in der Rezeptansicht. */
export function CookButtons({ recipe }: { recipe: Recipe }) {
  const nav = usePaneNav();
  const { sessions } = useRunningSessions();
  const mine = sessions.filter((s) => s.recipeId === recipe.id).sort((a, b) => a.n - b.n);
  const total = recipe.steps.length;
  if (!mine.length) {
    return (
      <div class="step-actions">
        <a class="btn primary cook-btn" href={nav.cook(recipe.id)} onClick={() => startSession(sessionKey(recipe.id), recipe.steps.map((s) => s.id))}>
          👩‍🍳 Kochmodus starten
        </a>
      </div>
    );
  }
  const several = mine.length > 1 || mine[0].n > 1;
  return (
    <div class="step-actions">
      {mine.map((s) => (
        <a key={s.key} class="btn primary cook-btn" href={nav.cook(recipe.id, s.n)}>
          👩‍🍳 Weiterkochen{several ? ` Nr. ${s.n}` : ''} ({s.progress.done.length}/{total})
        </a>
      ))}
      <button class="btn" onClick={() => startNewSession(recipe, nav)}>＋ Noch einmal parallel kochen</button>
    </div>
  );
}
