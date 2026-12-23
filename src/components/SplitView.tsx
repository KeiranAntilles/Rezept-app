import { useMemo, useState } from 'preact/hooks';
import type { Recipe } from '../lib/schema';
import { href } from '../lib/router';
import { EMPTY_PANE, MAX_PANES, paneKeys, replacePane, type Pane } from '../lib/panes';
import { PaneNavContext, type PaneNav } from '../lib/paneNav';
import { sessionKey } from '../lib/progress';
import { RecipeView } from './RecipeView';
import { CookMode } from './CookMode';
import { TimerBar } from './TimerBar';
import { sessionTitle, useRunningSessions } from './Sessions';

/** Mehrere Rezepte nebeneinander, jede Spalte scrollt für sich. */
export function SplitView({ recipes, panes }: { recipes: Recipe[]; panes: Pane[] }) {
  const keys = paneKeys(panes);
  const close = (i: number) => {
    const rest = panes.filter((_, j) => j !== i);
    const last = rest.length === 1 ? rest[0] : undefined;
    // bleibt nur eine Spalte übrig, geht es in der normalen Ansicht weiter
    if (!last) location.hash = href.split(rest);
    else if (last.view === 'cook') location.hash = href.cook(last.id, last.n);
    else location.hash = last.view === 'recipe' ? href.recipe(last.id) : href.list();
  };
  return (
    <div class="split-screen">
      <TimerBar />
      <header class="split-top">
        <a class="brand" href={href.list()}>‹ Rezepte</a>
        {panes.length < MAX_PANES && <a class="btn" href={href.split([...panes, EMPTY_PANE])}>＋ Rezept dazu</a>}
      </header>
      <div class={`panes count-${panes.length}`}>
        {panes.map((p, i) => (
          <PaneView key={keys[i]} recipes={recipes} panes={panes} index={i} pane={p} onClose={() => close(i)} />
        ))}
      </div>
    </div>
  );
}

function PaneView({ recipes, panes, index, pane, onClose }: { recipes: Recipe[]; panes: Pane[]; index: number; pane: Pane; onClose: () => void }) {
  const nav = useMemo<PaneNav>(() => {
    const to = (p: Pane) => href.split(replacePane(panes, index, p));
    return {
      inPane: true,
      recipe: (id) => to({ view: 'recipe', id }),
      cook: (id, n = 1) => to({ view: 'cook', id, n }),
      leave: () => to(EMPTY_PANE),
    };
  }, [panes, index]);
  const recipe = pane.view === 'empty' ? undefined : recipes.find((r) => r.id === pane.id);
  const n = pane.view === 'cook' ? pane.n : 1;
  const title = recipe ? sessionTitle(recipe.title, n) : 'Rezept wählen';

  return (
    <PaneNavContext.Provider value={nav}>
      {/* tabIndex: ein Klick in die Spalte macht sie zum Ziel der Pfeiltasten */}
      <section class="pane" tabIndex={-1} aria-label={title} data-session={recipe && sessionKey(recipe.id, n)}>
        <header class="pane-head">
          <h2>{title}</h2>
          {recipe && <a class="icon-btn small" href={nav.leave()} aria-label="Anderes Rezept wählen" title="Anderes Rezept wählen">⇄</a>}
          <button class="icon-btn small" onClick={onClose} aria-label="Spalte schließen" title="Spalte schließen (der Fortschritt bleibt erhalten)">✕</button>
        </header>
        <div class="pane-body">
          {!recipe ? (
            <PanePicker recipes={recipes} panes={panes} nav={nav} />
          ) : pane.view === 'cook' ? (
            <CookMode recipe={recipe} session={sessionKey(recipe.id, n)} n={n} />
          ) : (
            <RecipeView recipe={recipe} />
          )}
        </div>
      </section>
    </PaneNavContext.Provider>
  );
}

/** Auswahl für eine leere Spalte: laufende Durchgänge zuerst, dann alle Rezepte, die noch nicht zu sehen sind. */
function PanePicker({ recipes, panes, nav }: { recipes: Recipe[]; panes: Pane[]; nav: PaneNav }) {
  const [q, setQ] = useState('');
  const { sessions, byId } = useRunningSessions();
  const needle = q.trim().toLowerCase();
  const matches = (title: string) => title.toLowerCase().includes(needle);
  const shown = new Set(panes.map((p) => (p.view === 'empty' ? '' : p.id)));
  const shownRuns = new Set(panes.map((p) => (p.view === 'cook' ? sessionKey(p.id, p.n) : '')));
  const running = sessions.filter((s) => !shownRuns.has(s.key) && matches(byId.get(s.recipeId)!.title));
  const others = recipes.filter((r) => !shown.has(r.id) && matches(r.title));

  return (
    <div class="pane-picker">
      <input class="search" type="search" placeholder="Rezept suchen …" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Rezepte durchsuchen" />
      {running.length > 0 && (
        <>
          <h3>👩‍🍳 Läuft gerade</h3>
          <ul class="recipe-list">
            {running.map((s) => {
              const r = byId.get(s.recipeId)!;
              return (
                <li key={s.key}>
                  <a class="recipe-item" href={nav.cook(s.recipeId, s.n)}>
                    <span class="recipe-item-title">{sessionTitle(r.title, s.n)}</span>
                    <span class="recipe-item-meta">{s.progress.done.length} von {r.steps.length} erledigt</span>
                  </a>
                </li>
              );
            })}
          </ul>
          {others.length > 0 && <h3>Alle Rezepte</h3>}
        </>
      )}
      <ul class="recipe-list">
        {others.map((r) => (
          <li key={r.id}>
            <a class="recipe-item" href={nav.recipe(r.id)}>
              <span class="recipe-item-title">{r.title}</span>
              <span class="recipe-item-meta">{r.base_servings} {r.servings_unit}</span>
            </a>
          </li>
        ))}
      </ul>
      {!running.length && !others.length && <p class="muted">{needle ? 'Keine Rezepte gefunden.' : 'Alle Rezepte sind schon zu sehen.'}</p>}
    </div>
  );
}
