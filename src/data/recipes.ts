import { createStore } from '../lib/store';
import { validateRecipe, type Recipe } from '../lib/schema';
import krapfen from './krapfen.json';

/**
 * Etappe 1: mitgelieferte Beispiele + eingefügte Rezepte im localStorage.
 * In Etappe 4 wird das durch IndexedDB-Cache + Google-Drive-Sync ersetzt.
 */
const LOCAL_KEY = 'rezept.local-recipes.v1';

const builtin: Recipe[] = [krapfen].map((r) => {
  const v = validateRecipe(r);
  if (!v.ok || !v.recipe) throw new Error('Beispielrezept ungültig: ' + v.errors.join('; '));
  return v.recipe;
});

function loadLocal(): Recipe[] {
  try {
    const arr = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
    if (!Array.isArray(arr)) return [];
    return arr.map((r) => validateRecipe(r)).filter((v) => v.ok).map((v) => v.recipe!);
  } catch {
    return [];
  }
}

function merge(local: Recipe[]): Recipe[] {
  const ids = new Set(local.map((r) => r.id));
  return [...local, ...builtin.filter((b) => !ids.has(b.id))].sort((a, b) => a.title.localeCompare(b.title, 'de'));
}

export const recipes = createStore<Recipe[]>([]);

export function initRecipes() {
  recipes.set(merge(loadLocal()));
}

export function saveLocalRecipe(r: Recipe) {
  const local = loadLocal().filter((x) => x.id !== r.id);
  local.push(r);
  localStorage.setItem(LOCAL_KEY, JSON.stringify(local));
  recipes.set(merge(local));
}

export function isBuiltin(id: string): boolean {
  return builtin.some((b) => b.id === id) && !loadLocal().some((l) => l.id === id);
}

// ---- Portionen pro Rezept (nur lokal) ----
const SERVINGS_KEY = 'rezept.servings.v1';
export function loadServings(recipe: Recipe): number {
  try {
    const map = JSON.parse(localStorage.getItem(SERVINGS_KEY) ?? '{}');
    const v = map[recipe.id];
    return typeof v === 'number' && v > 0 ? v : recipe.base_servings;
  } catch {
    return recipe.base_servings;
  }
}
export function saveServings(recipeId: string, servings: number) {
  try {
    const map = JSON.parse(localStorage.getItem(SERVINGS_KEY) ?? '{}');
    map[recipeId] = servings;
    localStorage.setItem(SERVINGS_KEY, JSON.stringify(map));
  } catch {
    /* ignorieren */
  }
}
