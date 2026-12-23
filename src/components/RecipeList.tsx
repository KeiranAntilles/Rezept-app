import { useState } from 'preact/hooks';
import type { Recipe } from '../lib/schema';
import { href } from '../lib/router';
import { formatDurationRange } from '../lib/duration';
import { totalDuration } from '../lib/recipeStats';
import { groupByCategory, recipeCategory } from '../lib/category';
import { RunningSessionsCard } from './Sessions';
import { SyncHomeCard } from './SyncStatus';

const FILTER_KEY = 'rezept.listfilter.v1';

function loadFilter(): string {
  try {
    return sessionStorage.getItem(FILTER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function RecipeList({ recipes }: { recipes: Recipe[] }) {
  const [q, setQ] = useState('');
  const [filter, setFilterState] = useState(loadFilter);
  const setFilter = (f: string) => {
    setFilterState(f);
    try {
      sessionStorage.setItem(FILTER_KEY, f);
    } catch {
      /* ignorieren */
    }
  };
  const needle = q.trim().toLowerCase();
  const found = needle
    ? recipes.filter((r) => {
        const c = recipeCategory(r);
        return [r.title, r.description ?? '', ...(r.tags ?? []), c.category, c.subcategory ?? '', ...r.ingredients.map((i) => i.name)]
          .join(' ')
          .toLowerCase()
          .includes(needle);
      })
    : recipes;
  const allGroups = groupByCategory(recipes);
  const active = allGroups.some((g) => g.category === filter) ? filter : '';
  const groups = groupByCategory(found).filter((g) => !active || g.category === active);
  const showHeadings = allGroups.length > 1 || allGroups.some((g) => g.subs.length > 1);

  return (
    <section>
      <SyncHomeCard />
      <RunningSessionsCard />
      <input
        class="search"
        type="search"
        placeholder="Rezept suchen …"
        value={q}
        onInput={(e) => setQ((e.target as HTMLInputElement).value)}
        aria-label="Rezepte durchsuchen"
      />
      {allGroups.length > 1 && (
        <div class="category-filter" role="tablist" aria-label="Kategorie">
          <button role="tab" aria-selected={!active} class={`chip-btn ${!active ? 'primary' : ''}`} onClick={() => setFilter('')}>Alle</button>
          {allGroups.map((g) => (
            <button
              role="tab"
              key={g.category}
              aria-selected={active === g.category}
              class={`chip-btn ${active === g.category ? 'primary' : ''}`}
              onClick={() => setFilter(active === g.category ? '' : g.category)}
            >
              {g.category} <span class="count">{g.count}</span>
            </button>
          ))}
        </div>
      )}
      {groups.map((g) => (
        <div key={g.category} class="category-group">
          {showHeadings && <h2 class="category-head">{g.category}</h2>}
          {g.subs.map((s) => (
            <div key={s.subcategory || '_'}>
              {showHeadings && s.subcategory && <h3 class="subcategory-head">{s.subcategory}</h3>}
              <ul class="recipe-list">
                {s.recipes.map((r) => (
                  <RecipeItem key={r.id} r={r} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
      {!groups.length && <p class="muted">Keine Rezepte gefunden.</p>}
    </section>
  );
}

function RecipeItem({ r }: { r: Recipe }) {
  const d = totalDuration(r);
  return (
    <li>
      <a class="recipe-item" href={href.recipe(r.id)}>
        <span class="recipe-item-title">{r.title}</span>
        <span class="recipe-item-meta">
          {r.base_servings} {r.servings_unit}
          {d.min ? ` · ${formatDurationRange(d.min, d.max)}` : ''}
        </span>
      </a>
    </li>
  );
}
