import { useEffect, useState } from 'preact/hooks';
import type { Ingredient, Recipe, RecipeSource } from '../lib/schema';
import { formatIngredientQuantity, scaleFactor } from '../lib/scale';
import { loadServings, saveServings } from '../data/recipes';
import { formatDurationRange } from '../lib/duration';
import { totalDuration } from '../lib/recipeStats';
import { StepCard } from './StepCard';
import { href } from '../lib/router';

export function RecipeView({ recipe }: { recipe: Recipe }) {
  const [servings, setServings] = useState(() => loadServings(recipe));
  useEffect(() => setServings(loadServings(recipe)), [recipe.id]);
  const factor = scaleFactor(recipe.base_servings, servings);
  const change = (v: number) => {
    const next = Math.max(1, Math.min(999, Math.round(v)));
    setServings(next);
    saveServings(recipe.id, next);
  };
  const total = totalDuration(recipe);
  const groups = groupIngredients(recipe.ingredients);

  return (
    <article class="recipe">
      <h1>{recipe.title}</h1>
      {recipe.description && <p class="lead">{recipe.description}</p>}
      {recipe.source && <SourceLine source={recipe.source} />}
      {total.min > 0 && <p class="muted">Gesamtzeit: {formatDurationRange(total.min, total.max)}</p>}
      {total.min > 0 && (
        <div class="step-actions">
          <a class="btn" href={href.schedule(recipe.id)}>🕒 Zeitplan</a>
        </div>
      )}

      <section class="card">
        <div class="servings">
          <button class="round-btn" onClick={() => change(servings - 1)} aria-label="Weniger" disabled={servings <= 1}>−</button>
          <label class="servings-value">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={servings}
              onChange={(e) => change(Number((e.target as HTMLInputElement).value) || recipe.base_servings)}
              aria-label={recipe.servings_unit}
            />
            <span>{recipe.servings_unit}</span>
          </label>
          <button class="round-btn" onClick={() => change(servings + 1)} aria-label="Mehr">+</button>
        </div>
        {servings !== recipe.base_servings && (
          <p class="servings-hint">
            Umgerechnet von {recipe.base_servings} {recipe.servings_unit}.{' '}
            <button class="link-btn" onClick={() => change(recipe.base_servings)}>Zurücksetzen</button>
          </p>
        )}

        <h2>Zutaten</h2>
        {groups.map(([group, items]) => (
          <div key={group || '_'}>
            {group && <h3 class="ing-group">{group}</h3>}
            <ul class="ingredients">
              {items.map((i) => (
                <li id={`ing-${i.id}`} key={i.id}>
                  <span class="ing-qty">{formatIngredientQuantity(i, factor)}</span>
                  <span class="ing-name">
                    {i.name}
                    {i.note && <span class="muted">, {i.note}</span>}
                    {i.scalable === false && factor !== 1 && <span class="muted"> (nicht umgerechnet)</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <h2>Zubereitung</h2>
      <ol class="steps">
        {recipe.steps.map((s, idx) => (
          <StepCard key={s.id} recipe={recipe} step={s} index={idx} factor={factor} />
        ))}
      </ol>

      {recipe.notes && recipe.notes.length > 0 && (
        <section class="card notes">
          <h2>Notizen und Tipps</h2>
          <ul>{recipe.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      )}
    </article>
  );
}

function groupIngredients(list: Ingredient[]): [string, Ingredient[]][] {
  const map = new Map<string, Ingredient[]>();
  for (const i of list) {
    const g = i.group ?? '';
    if (!map.has(g)) map.set(g, []);
    map.get(g)!.push(i);
  }
  return [...map.entries()];
}

export function sourceLabel(src: RecipeSource): string {
  if (src.name) return src.name;
  if (src.url) {
    try {
      return new URL(src.url).hostname.replace(/^www\./, '');
    } catch {
      return src.url;
    }
  }
  return src.author ?? '';
}

function SourceLine({ source }: { source: RecipeSource }) {
  const label = sourceLabel(source);
  return (
    <p class="source muted">
      Quelle:{' '}
      {source.url ? (
        <a href={source.url} target="_blank" rel="noopener noreferrer">{label}</a>
      ) : (
        <span>{label}</span>
      )}
      {source.author && source.author !== label && <>, {source.author}</>}
      {source.page && <>, S. {source.page}</>}
      {source.isbn && <>, ISBN {source.isbn}</>}
      {source.note && <> ({source.note})</>}
    </p>
  );
}
