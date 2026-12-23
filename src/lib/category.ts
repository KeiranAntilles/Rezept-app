/**
 * Kategorien für die Rezeptliste. Ein Rezept hat eine Kategorie (z. B. „Backen“) und optional eine
 * Unterkategorie (z. B. „Kuchen“). Fehlt die Angabe, rät die App sie aus Tags und Titel.
 */
import type { Recipe } from './schema';

export const OTHER = 'Sonstiges';

/** Reihenfolge der bekannten Kategorien in der Liste; alle anderen folgen alphabetisch, „Sonstiges“ zuletzt. */
export const CATEGORY_ORDER = ['Kochen', 'Backen', 'Dessert', 'Eis', 'Getränke'];

export interface RecipeCategory {
  category: string;
  subcategory?: string;
  /** true, wenn die App die Kategorie geraten hat */
  guessed?: boolean;
}

/** Stichwort (Tag oder Wort im Titel) → Kategorie. Reihenfolge = Vorrang. */
const RULES: [RegExp, string, string?][] = [
  [/\beis\b|sorbet|gelato|parfait/i, 'Eis'],
  [/kuchen|torte|muffin|tarte|strudel|cheesecake/i, 'Backen', 'Kuchen'],
  [/brot|brötchen|semmel|baguette|sauerteig|focaccia|zopf/i, 'Backen', 'Brot'],
  [/plätzchen|kekse?\b|cookies|lebkuchen|stollen|weihnachtsgebäck/i, 'Backen', 'Plätzchen'],
  [/krapfen|berliner|donut|gebäck|hefeteig|blätterteig|croissant|schnecken/i, 'Backen', 'Gebäck'],
  [/pizza|quiche|flammkuchen/i, 'Backen', 'Herzhaft'],
  [/\bbacken\b/i, 'Backen'],
  [/dessert|nachtisch|pudding|creme|mousse|tiramisu|kompott/i, 'Dessert'],
  [/getränk|cocktail|likör|smoothie|punsch|limonade|sirup/i, 'Getränke'],
  [/suppe|eintopf|soße|sauce|braten|fleisch|fisch|gemüse|nudel|pasta|reis|salat|auflauf|curry|lasagne|gulasch|knödel|risotto|hauptgericht|beilage|kochen/i, 'Kochen'],
];

export function recipeCategory(r: Recipe): RecipeCategory {
  if (r.category) return { category: r.category, ...(r.subcategory ? { subcategory: r.subcategory } : {}) };
  const words = [...(r.tags ?? []), r.title];
  for (const [re, category, subcategory] of RULES) {
    if (words.some((w) => re.test(w))) return { category, ...(subcategory ? { subcategory } : {}), guessed: true };
  }
  return { category: OTHER, guessed: true };
}

export function categoryLabel(c: { category: string; subcategory?: string }): string {
  return c.subcategory ? `${c.category} › ${c.subcategory}` : c.category;
}

export function compareCategories(a: string, b: string): number {
  if (a === b) return 0;
  if (a === OTHER) return 1;
  if (b === OTHER) return -1;
  const ia = CATEGORY_ORDER.indexOf(a);
  const ib = CATEGORY_ORDER.indexOf(b);
  if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  return a.localeCompare(b, 'de');
}

export interface CategoryGroup {
  category: string;
  /** Unterkategorien; '' = ohne Unterkategorie (steht zuerst) */
  subs: { subcategory: string; recipes: Recipe[] }[];
  count: number;
}

/** Gruppiert Rezepte nach Kategorie und Unterkategorie, jeweils sortiert. */
export function groupByCategory(list: Recipe[]): CategoryGroup[] {
  const map = new Map<string, Map<string, Recipe[]>>();
  for (const r of list) {
    const c = recipeCategory(r);
    if (!map.has(c.category)) map.set(c.category, new Map());
    const subs = map.get(c.category)!;
    const key = c.subcategory ?? '';
    if (!subs.has(key)) subs.set(key, []);
    subs.get(key)!.push(r);
  }
  return [...map.entries()]
    .sort(([a], [b]) => compareCategories(a, b))
    .map(([category, subs]) => {
      const sorted = [...subs.entries()]
        .sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b, 'de')))
        .map(([subcategory, recipes]) => ({
          subcategory,
          recipes: [...recipes].sort((x, y) => x.title.localeCompare(y.title, 'de')),
        }));
      return { category, subs: sorted, count: sorted.reduce((a, s) => a + s.recipes.length, 0) };
    });
}

/** Alle vorkommenden Kategorien (inkl. der Standardliste) für Vorschläge beim Bearbeiten. */
export function knownCategories(list: Recipe[]): { categories: string[]; subcategories: Record<string, string[]> } {
  const cats = new Set<string>(CATEGORY_ORDER);
  const subs: Record<string, Set<string>> = { Backen: new Set(['Kuchen', 'Brot', 'Gebäck', 'Plätzchen']) };
  for (const r of list) {
    const c = recipeCategory(r);
    if (c.category === OTHER) continue;
    cats.add(c.category);
    if (c.subcategory) (subs[c.category] ??= new Set()).add(c.subcategory);
  }
  return {
    categories: [...cats].sort(compareCategories),
    subcategories: Object.fromEntries(Object.entries(subs).map(([k, v]) => [k, [...v].sort((a, b) => a.localeCompare(b, 'de'))])),
  };
}
