/**
 * Rezeptformat (Version 1). Ausführliche Beschreibung: docs/rezeptformat.md
 */
import { normalizeVideos, type RecipeVideo } from './video';

export type StepType = 'aktiv' | 'warten';

export interface Ingredient {
  /** Kurze, im Rezept eindeutige Kennung, z. B. "0001". Wird im Schritttext als {0001} referenziert. */
  id: string;
  name: string;
  /** Menge bezogen auf base_servings. null = „nach Bedarf“ (keine Mengenangabe). */
  amount: number | null;
  /** Einheit, z. B. "g", "ml", "EL", "Päckchen". Leerer String für Stückzahlen ohne Einheit. */
  unit: string;
  /** Optionaler Zusatz, z. B. "kalt" oder "weich". */
  note?: string;
  /** false = Menge wird beim Portionsregler nicht umgerechnet (z. B. Frittieröl). Standard: true. */
  scalable?: boolean;
  /** Optionale Gruppe, z. B. "Teig" oder "Füllung". */
  group?: string;
}

export interface Step {
  id: string;
  title: string;
  /** Beschreibung mit Platzhaltern: {0001}, {0001:menge}, {~14 Stück}. */
  content: string;
  /** Dauer in Sekunden (bei Spannen: untere Grenze). */
  duration_min?: number;
  /** Obere Grenze der Dauer in Sekunden (nur bei Spannen). */
  duration_max?: number;
  type: StepType;
  /** Wie oft der Schritt wiederholt wird (z. B. 3 Ladungen frittieren). Standard: 1. */
  repeat?: number;
  /**
   * Gehzeit hängt von der Raumtemperatur ab: Bezugstemperatur in °C, für die die Dauer gilt
   * (je 5 °C wärmer halb so lang, je 5 °C kälter doppelt so lang). false = nie anpassen,
   * auch wenn die App den Schritt sonst selbst als Gehzeit erkennen würde.
   */
  room_temp_ref?: number | false;
  /** Videos zu diesem Schritt, z. B. wie man den Teig formt. */
  videos?: RecipeVideo[];
  /** Nur zur Laufzeit: Angaben zur Anpassung an die Raumtemperatur (siehe lib/roomTemp.ts). */
  temp?: StepTempInfo;
}

export interface StepTempInfo {
  /** Bezugstemperatur in °C */
  ref: number;
  /** eingestellte Raumtemperatur in °C */
  room: number;
  /** Faktor auf die Dauer (1 = unverändert) */
  factor: number;
  /** ursprüngliche Dauern aus dem Rezept */
  orig_min?: number;
  orig_max?: number;
}

export interface Recipe {
  schema_version: 1;
  id: string;
  title: string;
  description?: string;
  base_servings: number;
  /** z. B. "Stück", "Portionen". Standard: "Portionen". */
  servings_unit?: string;
  tags?: string[];
  /** Art des Rezepts für die Liste, z. B. "Backen", "Kochen", "Eis". Frei wählbar. */
  category?: string;
  /** Optionale Unterteilung, z. B. "Kuchen" oder "Brot" bei "Backen". */
  subcategory?: string;
  /** Herkunft des Rezepts. */
  source?: RecipeSource;
  /** Videos zum ganzen Rezept. */
  videos?: RecipeVideo[];
  ingredients: Ingredient[];
  steps: Step[];
  notes?: string[];
}

export interface RecipeSource {
  /** z. B. Buch-, Blog- oder Kanalname */
  name?: string;
  url?: string;
  author?: string;
  /** Bei Büchern: ISBN (10 oder 13 Stellen, Bindestriche erlaubt) */
  isbn?: string;
  /** Bei Büchern: Seite, z. B. 112 oder "112–113" */
  page?: string;
  /** z. B. „leicht abgewandelt: weniger Zucker“ */
  note?: string;
}

/** Akzeptiert die Quelle als Objekt oder als einfachen Text (URL oder Name). */
export function normalizeSource(v: unknown): RecipeSource | undefined {
  if (isNonEmptyStr(v)) {
    const t = v.trim();
    return /^https?:\/\//i.test(t) ? { url: t } : { name: t };
  }
  if (!isObj(v)) return undefined;
  const out: RecipeSource = {};
  for (const k of ['name', 'url', 'author', 'isbn', 'note'] as const) if (isNonEmptyStr(v[k])) out[k] = (v[k] as string).trim();
  if (typeof v.isbn === 'number') out.isbn = String(v.isbn);
  if (typeof v.page === 'number' || isNonEmptyStr(v.page)) out.page = String(v.page).trim();
  if (out.url && !/^https?:\/\//i.test(out.url)) delete out.url;
  if (out.isbn && !/^[0-9Xx][0-9Xx\s-]{8,16}$/.test(out.isbn)) delete out.isbn;
  return Object.keys(out).length ? out : undefined;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  /** Normalisiertes Rezept (nur wenn ok). */
  recipe?: Recipe;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isPosNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'rezept';
}

/** Findet alle Zutaten-Platzhalter {xxxx} bzw. {xxxx:menge} in einem Text. */
export function referencedIngredientIds(content: string): string[] {
  const ids: string[] = [];
  for (const m of content.matchAll(/\{([^{}~:]+)(?::menge)?\}/g)) ids.push(m[1].trim());
  return ids;
}

/**
 * Prüft ein (z. B. eingefügtes) Rezept und gibt verständliche deutsche Fehlermeldungen zurück.
 * Kleine Abweichungen werden toleriert und normalisiert (fehlende id, notes als String, Mengen als "1,5").
 */
export function validateRecipe(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObj(input)) return { ok: false, errors: ['Das Rezept muss ein JSON-Objekt sein ({ … }).'] };

  if (input.schema_version !== undefined && input.schema_version !== 1)
    errors.push(`Unbekannte schema_version ${JSON.stringify(input.schema_version)} (erwartet: 1).`);
  if (!isNonEmptyStr(input.title)) errors.push('„title“ fehlt oder ist leer.');
  if (!isPosNum(input.base_servings)) errors.push('„base_servings“ muss eine Zahl größer 0 sein.');

  const ingredients: Ingredient[] = [];
  if (!Array.isArray(input.ingredients)) {
    errors.push('„ingredients“ muss eine Liste sein.');
  } else {
    const seen = new Set<string>();
    input.ingredients.forEach((raw, i) => {
      const where = `Zutat ${i + 1}`;
      if (!isObj(raw)) return void errors.push(`${where}: muss ein Objekt sein.`);
      const id = typeof raw.id === 'number' ? String(raw.id) : raw.id;
      if (!isNonEmptyStr(id)) errors.push(`${where}: „id“ fehlt.`);
      else if (seen.has(id)) errors.push(`${where}: id „${id}“ kommt doppelt vor.`);
      else seen.add(id);
      if (!isNonEmptyStr(raw.name)) errors.push(`${where}: „name“ fehlt.`);
      let amount: number | null = null;
      if (typeof raw.amount === 'string' && raw.amount.trim() !== '') amount = Number(raw.amount.replace(',', '.'));
      else if (typeof raw.amount === 'number') amount = raw.amount;
      else if (raw.amount !== null && raw.amount !== undefined) errors.push(`${where}: „amount“ muss eine Zahl oder null sein.`);
      if (amount !== null && !(Number.isFinite(amount) && amount >= 0)) errors.push(`${where}: „amount“ ist keine gültige Zahl.`);
      if (raw.unit !== undefined && typeof raw.unit !== 'string') errors.push(`${where}: „unit“ muss ein Text sein.`);
      if (raw.scalable !== undefined && typeof raw.scalable !== 'boolean') errors.push(`${where}: „scalable“ muss true oder false sein.`);
      ingredients.push({
        id: String(id ?? ''),
        name: String(raw.name ?? ''),
        amount,
        unit: typeof raw.unit === 'string' ? raw.unit : '',
        ...(isNonEmptyStr(raw.note) ? { note: raw.note } : {}),
        ...(raw.scalable === false ? { scalable: false } : {}),
        ...(isNonEmptyStr(raw.group) ? { group: raw.group } : {}),
      });
    });
  }

  const steps: Step[] = [];
  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    errors.push('„steps“ muss eine nicht leere Liste sein.');
  } else {
    const seen = new Set<string>();
    const ingIds = new Set(ingredients.map((x) => x.id));
    input.steps.forEach((raw, i) => {
      const where = `Schritt ${i + 1}`;
      if (!isObj(raw)) return void errors.push(`${where}: muss ein Objekt sein.`);
      const id = isNonEmptyStr(raw.id) || typeof raw.id === 'number' ? String(raw.id) : `s${i + 1}`;
      if (seen.has(id)) errors.push(`${where}: id „${id}“ kommt doppelt vor.`);
      seen.add(id);
      if (!isNonEmptyStr(raw.title)) errors.push(`${where}: „title“ fehlt.`);
      const content = typeof raw.content === 'string' ? raw.content : '';
      for (const ref of referencedIngredientIds(content))
        if (!ingIds.has(ref)) errors.push(`${where}: Platzhalter {${ref}} verweist auf keine Zutat.`);
      const type = raw.type ?? 'aktiv';
      if (type !== 'aktiv' && type !== 'warten') errors.push(`${where}: „type“ muss "aktiv" oder "warten" sein.`);
      const dmin = raw.duration_min;
      const dmax = raw.duration_max;
      if (dmin !== undefined && dmin !== null && !isPosNum(dmin)) errors.push(`${where}: „duration_min“ muss eine Zahl (Sekunden) größer 0 sein.`);
      if (dmax !== undefined && dmax !== null) {
        if (!isPosNum(dmax)) errors.push(`${where}: „duration_max“ muss eine Zahl (Sekunden) größer 0 sein.`);
        else if (!isPosNum(dmin)) errors.push(`${where}: „duration_max“ ohne „duration_min“.`);
        else if (dmax < dmin) errors.push(`${where}: „duration_max“ ist kleiner als „duration_min“.`);
      }
      const repeat = raw.repeat;
      if (repeat !== undefined && !(Number.isInteger(repeat) && (repeat as number) >= 1))
        errors.push(`${where}: „repeat“ muss eine ganze Zahl ≥ 1 sein.`);
      const rt = raw.room_temp_ref;
      const videos = normalizeVideos(raw.videos);
      if (rt !== undefined && rt !== null && rt !== false && !(typeof rt === 'number' && Number.isFinite(rt) && rt >= 0 && rt <= 50))
        errors.push(`${where}: „room_temp_ref“ muss eine Temperatur in °C (z. B. 22) oder false sein.`);
      steps.push({
        id,
        title: String(raw.title ?? ''),
        content,
        type: type as StepType,
        ...(isPosNum(dmin) ? { duration_min: dmin } : {}),
        ...(isPosNum(dmax) && isPosNum(dmin) && dmax > dmin ? { duration_max: dmax } : {}),
        ...(typeof repeat === 'number' && repeat > 1 ? { repeat } : {}),
        ...(rt === false ? { room_temp_ref: false as const } : typeof rt === 'number' && Number.isFinite(rt) ? { room_temp_ref: rt } : {}),
        ...(videos ? { videos } : {}),
      });
    });
  }

  let notes: string[] | undefined;
  if (typeof input.notes === 'string') notes = input.notes.trim() ? [input.notes] : undefined;
  else if (Array.isArray(input.notes)) notes = input.notes.filter(isNonEmptyStr);
  else if (input.notes !== undefined && input.notes !== null) errors.push('„notes“ muss ein Text oder eine Liste von Texten sein.');

  if (errors.length) return { ok: false, errors };

  const title = String(input.title).trim();
  const cat = normalizeCategory(input.category, input.subcategory);
  const videos = normalizeVideos(input.videos);
  const recipe: Recipe = {
    schema_version: 1,
    id: isNonEmptyStr(input.id) ? slugify(input.id) : slugify(title),
    title,
    ...(isNonEmptyStr(input.description) ? { description: input.description } : {}),
    base_servings: input.base_servings as number,
    servings_unit: isNonEmptyStr(input.servings_unit) ? input.servings_unit : 'Portionen',
    ...(Array.isArray(input.tags) ? { tags: input.tags.filter(isNonEmptyStr) } : {}),
    ...(cat.category ? { category: cat.category } : {}),
    ...(cat.subcategory ? { subcategory: cat.subcategory } : {}),
    ...(normalizeSource(input.source) ? { source: normalizeSource(input.source) } : {}),
    ...(videos ? { videos } : {}),
    ingredients,
    steps,
    ...(notes && notes.length ? { notes } : {}),
  };
  return { ok: true, errors: [], recipe };
}

/**
 * Kategorie säubern. „Backen › Kuchen“, „Backen > Kuchen“ oder „Backen/Kuchen“ im Feld category
 * werden in Kategorie und Unterkategorie aufgeteilt. Erster Buchstabe groß.
 */
export function normalizeCategory(category: unknown, subcategory?: unknown): { category?: string; subcategory?: string } {
  const clean = (v: unknown) => (isNonEmptyStr(v) ? capitalize(v.trim().replace(/\s+/g, ' ')) : undefined);
  let cat = isNonEmptyStr(category) ? category.trim() : undefined;
  let sub = clean(subcategory);
  if (cat) {
    const parts = cat.split(/\s*(?:›|>|\/|»)\s*/).filter(Boolean);
    if (parts.length > 1) {
      cat = parts[0];
      sub = sub ?? clean(parts.slice(1).join(' '));
    }
  }
  const c = clean(cat);
  return c ? { category: c, ...(sub ? { subcategory: sub } : {}) } : {};
}

function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase('de') + s.slice(1);
}

/** Parst JSON-Text (auch mit ```json-Codeblock drumherum, wie ihn KI-Chats ausgeben). */
export function parseRecipeText(text: string): ValidationResult {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced ? fenced[1] : text).trim();
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch (e) {
    return { ok: false, errors: [`Kein gültiges JSON: ${(e as Error).message}`] };
  }
  return validateRecipe(data);
}
