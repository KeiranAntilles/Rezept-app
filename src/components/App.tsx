import { useStore } from '../lib/store';
import { route, href } from '../lib/router';
import { recipes } from '../data/recipes';
import { theme, cycleTheme } from '../lib/theme';
import { TimerBar } from './TimerBar';
import { RecipeList } from './RecipeList';
import { RecipeView } from './RecipeView';
import { ImportView } from './ImportView';
import { InfoView } from './InfoView';
import { CookMode } from './CookMode';

export function App() {
  const r = useStore(route);
  const list = useStore(recipes);
  const t = useStore(theme);

  let page;
  if (r.name === 'recipe') {
    const recipe = list.find((x) => x.id === r.id);
    page = recipe ? <RecipeView recipe={recipe} /> : <NotFound />;
  } else if (r.name === 'cook') {
    const recipe = list.find((x) => x.id === r.id);
    // Kochmodus ohne Kopfzeile, Timerleiste bleibt
    if (recipe) return (<><TimerBar /><CookMode recipe={recipe} /></>);
    page = <NotFound />;
  } else if (r.name === 'schedule') {
    const recipe = list.find((x) => x.id === r.id);
    page = recipe ? <RecipeView recipe={recipe} openPlanner /> : <NotFound />;
  } else if (r.name === 'import') page = <ImportView />;
  else if (r.name === 'info') page = <InfoView />;
  else page = <RecipeList recipes={list} />;

  return (
    <>
      <TimerBar />
      <header class="topbar">
        <a class="brand" href={href.list()}>Rezepte</a>
        <nav>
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
