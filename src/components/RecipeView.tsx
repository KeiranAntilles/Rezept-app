import { useEffect } from 'preact/hooks';
import type { Ingredient, Recipe, RecipeSource } from '../lib/schema';
import { formatIngredientQuantity, scaleFactor } from '../lib/scale';
import { loadServings, saveServings, servingsVersion, recipes, deleteRecipe } from '../data/recipes';
import { exportRecipe } from '../lib/exportFile';
import { href } from '../lib/router';
import { EMPTY_PANE } from '../lib/panes';
import { usePaneNav } from '../lib/paneNav';
import { driveState } from '../lib/driveSync';
import { formatDurationRange } from '../lib/duration';
import { totalDuration } from '../lib/recipeStats';
import { StepCard } from './StepCard';
import { SchedulePlanner, useSchedule, exportSchedule } from './SchedulePlanner';
import { formatWindow, startOfDay } from '../lib/timefmt';
import { isSpan } from '../lib/schedule';
import { useStore } from '../lib/store';
import { progress, getProgress, updateProgress, resetProgress, toggleDone } from '../lib/progress';
import { CookButtons } from './Sessions';
import { RoomTempControl } from './RoomTempControl';
import { CategoryLine } from './CategoryEditor';
import { ProgressSyncHint } from './SyncStatus';
import { Videos } from './Videos';
import { useScreenOn } from '../lib/wakeLock';

export function RecipeView({ recipe, openPlanner = false }: { recipe: Recipe; openPlanner?: boolean }) {
  const nav = usePaneNav();
  useScreenOn();
  useStore(servingsVersion);
  const servings = loadServings(recipe);
  const factor = scaleFactor(recipe.base_servings, servings);
  const change = (v: number) => {
    saveServings(recipe.id, Math.max(1, Math.min(999, Math.round(v))));
  };
  const total = totalDuration(recipe);
  const hasTimes = total.min > 0;
  const { now, prefs, setPrefs, schedule } = useSchedule(recipe);
  useEffect(() => {
    if (openPlanner) setTimeout(() => document.getElementById('zeitplan')?.scrollIntoView({ block: 'start' }), 50);
  }, [openPlanner, recipe.id]);
  let prevDay: number | undefined;
  useStore(progress);
  const stepIds = recipe.steps.map((x) => x.id);
  const prog = getProgress(recipe.id, stepIds);
  const doneCount = prog.done.length;
  const groups = groupIngredients(recipe.ingredients);

  return (
    <article class="recipe">
      <h1>{recipe.title}</h1>
      <ProgressSyncHint />
      {recipe.description && <p class="lead">{recipe.description}</p>}
      {recipe.source && <SourceLine source={recipe.source} />}
      <CategoryLine recipeId={recipe.id} />
      <Videos key={recipe.id} recipeId={recipe.id} videos={recipe.videos} editable />
      <CookButtons recipe={recipe} />
      {!nav.inPane && (
        <div class="step-actions">
          <a class="btn split-btn" href={href.split([{ view: 'recipe', id: recipe.id }, EMPTY_PANE])}>◫ Neben anderem Rezept anzeigen</a>
        </div>
      )}
      {total.min > 0 && <p class="muted">Gesamtzeit: {formatDurationRange(total.min, total.max)}</p>}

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
      {doneCount > 0 && (
        <p class="muted">
          {doneCount} von {stepIds.length} Schritten erledigt.{' '}
          <button class="link-btn" onClick={() => resetProgress(recipe.id)}>Abhaken zurücksetzen</button>
        </p>
      )}
      <RoomTempControl recipe={recipe} />
      {hasTimes && (
        <SchedulePlanner
          key={recipe.id}
          recipe={recipe}
          factor={factor}
          now={now}
          prefs={prefs}
          setPrefs={setPrefs}
          schedule={schedule}
          initiallyOpen={openPlanner}
        />
      )}
      <ol class="steps">
        {recipe.steps.map((s, idx) => {
          const slot = hasTimes ? schedule.steps[idx] : undefined;
          const when = slot ? formatWindow(slot.start.from, slot.start.to, now, prevDay) : undefined;
          if (slot) prevDay = startOfDay(slot.start.from);
          return (
            <StepCard
              key={s.id}
              recipe={recipe}
              step={s}
              index={idx}
              factor={factor}
              slot={slot}
              when={when}
              onExport={slot?.hasDuration ? () => exportSchedule(recipe, schedule, factor, [s.id]) : undefined}
              done={prog.done.includes(s.id)}
              onToggleDone={() => updateProgress(recipe.id, stepIds, (p) => toggleDone(p, s.id, Date.now()))}
            />
          );
        })}
      </ol>
      {hasTimes && (
        <p class="finish-line">
          🏁 Fertig {isSpan(schedule.end) ? 'zwischen ' : 'um '}
          <strong>{formatWindow(schedule.end.from, schedule.end.to, now, prevDay)}</strong>
        </p>
      )}

      {recipe.notes && recipe.notes.length > 0 && (
        <section class="card notes">
          <h2>Notizen und Tipps</h2>
          <ul>{recipe.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </section>
      )}
      <RecipeActions id={recipe.id} />
    </article>
  );
}

/** Export und Löschen; nutzt die unveränderte Fassung (ohne Raumtemperatur-Anpassung) */
function RecipeActions({ id }: { id: string }) {
  const drive = useStore(driveState);
  const nav = usePaneNav();
  const raw = () => recipes.get().find((r) => r.id === id);
  const remove = async () => {
    const r = raw();
    if (!r) return;
    const inDrive = drive.status !== 'off' && drive.status !== 'signed-out';
    const msg = inDrive
      ? `„${r.title}“ löschen? Die Datei kommt in den Google-Drive-Papierkorb und lässt sich dort 30 Tage lang wiederherstellen.`
      : `„${r.title}“ von diesem Gerät löschen?`;
    if (!window.confirm(msg)) return;
    await deleteRecipe(id);
    location.hash = nav.leave();
  };
  return (
    <div class="step-actions recipe-actions">
      <button class="btn" onClick={() => { const r = raw(); if (r) void exportRecipe(r); }}>⤓ Als Datei exportieren</button>
      <button class="btn danger" onClick={() => void remove()}>🗑 Löschen</button>
    </div>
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
