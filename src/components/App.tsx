import { useMemo } from 'preact/hooks';
import { useStore } from '../lib/store';
import { route, href } from '../lib/router';
import { recipes } from '../data/recipes';
import { theme, cycleTheme } from '../lib/theme';
import { TimerBar } from './TimerBar';
import { RecipeList } from './RecipeList';
import { RecipeView } from './RecipeView';
import { ImportView } from './ImportView';
import { InfoView } from './InfoView';
import { DriveView } from './DriveView';
import { SyncBadge } from './SyncStatus';
import { SplitView } from './SplitView';
import { CookMode } from './CookMode';
import { roomTemp, applyRoomTemp } from '../lib/roomTemp';
import { sessionKey } from '../lib/progress';
import { EMPTY_PANE } from '../lib/panes';

export function App() {
  const r = useStore(route);
  const raw = useStore(recipes);
  const t = useStore(theme);
  const temp = useStore(roomTemp);
  // Gehzeiten an die eingestellte Raumtemperatur anpassen (Zeitplan, Timer und Anzeige)
  const list = useMemo(() => raw.map((r) => applyRoomTemp(r, temp)), [raw, temp]);

  if (r.name === 'split') return <SplitView recipes={list} panes={r.panes} />;

  let page;
  if (r.name === 'recipe') {
    const recipe = list.find((x) => x.id === r.id);
    page = recipe ? <RecipeView recipe={recipe} /> : <NotFound />;
  } else if (r.name === 'cook') {
    const recipe = list.find((x) => x.id === r.id);
    // Kochmodus ohne Kopfzeile, Timerleiste bleibt
    if (recipe) return (<><TimerBar /><CookMode key={`${r.id}~${r.n}`} recipe={recipe} session={sessionKey(recipe.id, r.n)} n={r.n} /></>);
    page = <NotFound />;
  } else if (r.name === 'schedule') {
    const recipe = list.find((x) => x.id === r.id);
    page = recipe ? <RecipeView recipe={recipe} openPlanner /> : <NotFound />;
  } else if (r.name === 'import') page = <ImportView />;
  else if (r.name === 'info') page = <InfoView />;
  else if (r.name === 'drive') page = <DriveView />;
  else page = <RecipeList recipes={list} />;

  return (
    <>
      <TimerBar />
      <header class="topbar">
        <a class="brand" href={href.list()}>Rezepte</a>
        <nav>
          <SyncBadge />
          <a class="icon-btn split-link" href={href.split([EMPTY_PANE, EMPTY_PANE])} aria-label="Rezepte nebeneinander" title="Rezepte nebeneinander">◫</a>
          <a class="icon-btn" href={href.import()} aria-label="Rezept einfügen" title="Rezept einfügen">＋</a>
          <button class="icon-btn" onClick={cycleTheme} aria-label={`Farbschema: ${t}`} title={`Farbschema: ${t}`}>
            {t === 'auto' ? '◐' : t === 'dunkel' ? '☾' : '☀'}
          </button>
          <a class="icon-btn" href={href.info()} aria-label="Hinweise" title="Hinweise">ⓘ</a>
        </nav>
      </header>
      <main>{page}</main>
    </>
  );
}

function NotFound() {
  return (
    <section class="card">
      <h1>Rezept nicht gefunden</h1>
      <p><a class="btn" href={href.list()}>Zur Rezeptliste</a></p>
    </section>
  );
}
