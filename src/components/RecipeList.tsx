import { useState } from 'preact/hooks';
import type { Recipe } from '../lib/schema';
import { href } from '../lib/router';
import { formatDurationRange } from '../lib/duration';
import { totalDuration } from '../lib/recipeStats';

export function RecipeList({ recipes }: { recipes: Recipe[] }) {
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? recipes.filter((r) =>
        [r.title, r.description ?? '', ...(r.tags ?? []), ...r.ingredients.map((i) => i.name)]
          .join(' ')
          .toLowerCase()
          .includes(needle),
      )
    : recipes;
  return (
    <section>
      <input
        class="search"
        type="search"
        placeholder="Rezept suchen …"
        value={q}
        onInput={(e) => setQ((e.target as HTMLInputElement).value)}
        aria-label="Rezepte durchsuchen"
      />
      <ul class="recipe-list">
        {shown.map((r) => {
          const d = totalDuration(r);
          return (
            <li key={r.id}>
              <a class="recipe-item" href={href.recipe(r.id)}>
                <span class="recipe-item-title">{r.title}</span>
                <span class="recipe-item-meta">
                  {r.base_servings} {r.servings_unit}
                  {d.min ? ` · ${formatDurationRange(d.min, d.max)}` : ''}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {!shown.length && <p class="muted">Keine Rezepte gefunden.</p>}
    </section>
  );
}
