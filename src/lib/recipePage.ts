/**
 * Liest ein Rezept aus dem HTML einer Webseite. Viele Rezeptseiten hinterlegen es für Suchmaschinen
 * als schema.org/Recipe in einem <script type="application/ld+json">. Das Ergebnis ist ein Entwurf
 * (RecipeDraft), den man vor dem Speichern prüft und korrigiert.
 */
import { formatDuration } from './duration';
import { recipeCategory, OTHER } from './category';
import { formatNumber } from './scale';
import { slugify, validateRecipe, type Ingredient, type RecipeSource, type StepType, type ValidationResult } from './schema';

export interface DraftIngredient {
  /** Nur für die Oberfläche */
  key: number;
  amount: string;
  unit: string;
  name: string;
  note: string;
  group: string;
}

export interface DraftStep {
  key: number;
  title: string;
  /** Klartext ohne Platzhalter, die setzt draftToRecipe */
  content: string;
  type: StepType;
  /** Dauer in Minuten, wie eingetippt */
  min: string;
  max: string;
}

export interface RecipeDraft {
  title: string;
  description: string;
  servings: string;
  servingsUnit: string;
  category: string;
  subcategory: string;
  tags: string[];
  ingredients: DraftIngredient[];
  steps: DraftStep[];
  notes: string[];
  source: RecipeSource;
  /** Was die Seite nicht geliefert hat und beim Prüfen auffallen soll */
  warnings: string[];
}

let nextKey = 1;
export const newIngredient = (part: Partial<DraftIngredient> = {}): DraftIngredient =>
  ({ amount: '', unit: '', name: '', note: '', group: '', ...part, key: nextKey++ });
export const newStep = (part: Partial<DraftStep> = {}): DraftStep =>
  ({ title: '', content: '', type: 'aktiv', min: '', max: '', ...part, key: nextKey++ });

// ---------- Text säubern ----------

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü',
  szlig: 'ß', deg: '°', ndash: '–', mdash: '–', hellip: '…', frac12: '½', frac14: '¼', frac34: '¾', times: '×', shy: '',
  eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', aacute: 'á', acirc: 'â', ccedil: 'ç', ntilde: 'ñ', icirc: 'î', iacute: 'í', oacute: 'ó', ocirc: 'ô',
  bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', laquo: '«', raquo: '»', bull: '•', middot: '·', thinsp: ' ', ensp: ' ', emsp: ' ',
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return ENTITIES[e] ?? all;
  });
}

/** HTML-Reste entfernen. Absätze und <br> bleiben als Zeilenumbruch erhalten. */
export function cleanText(v: unknown): string {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  // Manche Seiten kodieren doppelt (&amp;uuml;)
  return decodeEntities(decodeEntities(String(v)))
    .replace(/<\s*(br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    // Geschweifte Klammern haben im Rezeptformat eine eigene Bedeutung
    .replace(/\{/g, '(').replace(/\}/g, ')')
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, '')
    // „… sind.TIPP: Wenn“: fehlendes Leerzeichen nach dem Satzende
    .replace(/([a-zäöüß)]{2}[.!?])(?=[A-ZÄÖÜ])/g, '$1 ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const oneLine = (v: unknown) => cleanText(v).replace(/\n/g, ' ');

// ---------- JSON-LD finden ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const isType = (o: Obj, type: string) =>
  list(o['@type']).some((t) => typeof t === 'string' && t.replace(/^.*[/:]/, '').toLowerCase() === type.toLowerCase());

function parseLoose(text: string): unknown {
  const body = text.replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[|\/\*\s*<!\[CDATA\[\s*\*\/|<!\[CDATA\[)/, '')
    .replace(/(?:-->|\/\/\s*\]\]>|\/\*\s*\]\]>\s*\*\/|\]\]>)\s*$/, '').trim();
  // Zweiter Versuch: rohe Zeilenumbrüche in Texten und überzählige Kommas
  // eslint-disable-next-line no-control-regex
  for (const t of [body, body.replace(/[\u0000-\u001f]+/g, ' ').replace(/,\s*([\]}])/g, '$1').replace(/;\s*$/, '')]) {
    try {
      return JSON.parse(t);
    } catch {
      /* nächster Versuch */
    }
  }
  return undefined;
}

function findRecipes(v: unknown, out: Obj[], depth = 0): Obj[] {
  if (depth > 8) return out;
  if (Array.isArray(v)) v.forEach((x) => findRecipes(x, out, depth + 1));
  else if (isObj(v)) {
    if (isType(v, 'Recipe')) out.push(v);
    else for (const x of Object.values(v)) if (typeof x === 'object') findRecipes(x, out, depth + 1);
  }
  return out;
}

/** Das vollständigste schema.org-Rezept der Seite */
export function extractRecipeData(html: string): Obj | undefined {
  const found: Obj[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi))
    if (/application\/ld(?:\+|&#43;|&#x2b;|&plus;)json/i.test(m[1])) findRecipes(parseLoose(m[2]), found);
  const size = (r: Obj) => list(r.recipeIngredient ?? r.ingredients).length * 2 + JSON.stringify(r.recipeInstructions ?? '').length / 100;
  return found.sort((a, b) => size(b) - size(a))[0];
}

// ---------- Zahlen ----------

const FRAC: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const NUM = String.raw`(?:\d+\s+\d+\s*[/⁄]\s*\d+|\d+\s*[/⁄]\s*\d+|\d+\s?[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\d{1,3}(?:\.\d{3})+(?:,\d+)?(?!\d)|\d+(?:[.,]\d+)?)`;
const RANGE = String.raw`\s*(?:-|–|—|bis(?:\s+zu)?|to)\s*`;

/** „1½“, „1 1/2“, „1,5“, „1.000“ → Zahl, sonst NaN */
export function parseAmount(text: string): number {
  const t = text.trim();
  let m = t.match(/^(?:(\d+)\s+)?(\d+)\s*[/⁄]\s*(\d+)$/);
  if (m) return Number(m[3]) ? Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]) : NaN;
  m = t.match(/^(\d+)?\s?([½¼¾⅓⅔⅛])$/);
  if (m) return Number(m[1] ?? 0) + FRAC[m[2]];
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
/** Zahl fürs Eingabefeld: „1,5“ */
const field = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

// ---------- Zutaten ----------

const UNITS: [string, string][] = [
  ['g|gr|gramm', 'g'], ['mg', 'mg'], ['kg|kilo|kilogramm', 'kg'], ['ml|milliliter', 'ml'], ['cl', 'cl'], ['dl', 'dl'], ['l|liter', 'l'],
  ['el|essl|esslöffel|eßlöffel', 'EL'], ['tl|teel|teelöffel', 'TL'],
  ['pck|pkt?|pckg|päckchen|paeckchen', 'Päckchen'], ['pkg|packung(?:en)?', 'Packung'], ['msp|messerspitzen?', 'Msp.'],
  ['prisen?', 'Prise'], ['bund|bd', 'Bund'], ['zehen?', 'Zehe'], ['dosen?', 'Dose'], ['becher', 'Becher'], ['scheiben?', 'Scheibe'],
  ['stangen?', 'Stange'], ['blatt|blätter', 'Blatt'], ['stücke?|stk|st', 'Stück'], ['tassen?', 'Tasse'], ['glas|gläser', 'Glas'],
  ['würfel', 'Würfel'], ['zweige?', 'Zweig'], ['rollen?', 'Rolle'], ['stängel', 'Stängel'], ['handvoll', 'Handvoll'], ['spritzer', 'Spritzer'], ['schuss', 'Schuss'], ['tropfen', 'Tropfen'],
  ['kugeln?', 'Kugel'], ['tüten?', 'Tüte'], ['flaschen?', 'Flasche'], ['tafeln?', 'Tafel'], ['stiele?', 'Stiel'], ['knollen?', 'Knolle'],
  ['cups?', 'cup'], ['tbsps?|tablespoons?', 'EL'], ['tsps?|teaspoons?', 'TL'], ['oz|ounces?', 'oz'], ['lbs?|pounds?', 'lb'], ['cloves?', 'Zehe'],
];
const PLURAL: Record<string, string> = {
  Prise: 'Prisen', Zehe: 'Zehen', Dose: 'Dosen', Scheibe: 'Scheiben', Stange: 'Stangen', Blatt: 'Blätter', Tasse: 'Tassen', Glas: 'Gläser',
  Zweig: 'Zweige', Kugel: 'Kugeln', Rolle: 'Rollen', Tüte: 'Tüten', Flasche: 'Flaschen', Tafel: 'Tafeln', Stiel: 'Stiele', Knolle: 'Knollen', Packung: 'Packungen', cup: 'cups',
};
const UNIT_ALT = UNITS.map(([re]) => re).join('|');
/** Einheit am Wortende, mit „.“ und Chefkoch-Schreibweise „Zehe(n)“ */
const UNIT = String.raw`(?:${UNIT_ALT})(?:\((?:n|e|en|er)\))?(?![a-zäöüß])\.?`;

function normalizeUnit(raw: string, amount: number): string {
  const bare = raw.toLowerCase().replace(/\(.*\)|\./g, '');
  const unit = UNITS.find(([re]) => new RegExp(`^(?:${re})$`).test(bare))?.[1] ?? raw;
  return amount > 1 ? PLURAL[unit] ?? unit : unit;
}

/** „Zwiebel(n)“ → „Zwiebel“ oder „Zwiebeln“ */
function resolvePlural(name: string, plural: boolean): string {
  return name.replace(/([a-zäöüß])\((n|e|en|er|s)\)/gi, (_, c: string, end: string) => (plural ? c + end : c));
}

function splitNote(rest: string, plural: boolean): { name: string; note: string } {
  let name = resolvePlural(rest.trim(), plural);
  const notes: string[] = [];
  for (let m; (m = name.match(/^(.+?)\s*\(([^()]+)\)\s*(,[^()]*)?$/)); name = m[1] + (m[3] ?? '')) notes.unshift(m[2].trim());
  const comma = name.search(/,\s/);
  if (comma > 0 && !name.slice(0, comma).includes('(')) {
    notes.unshift(name.slice(comma + 1).trim());
    name = name.slice(0, comma);
  }
  return { name: name.trim().replace(/[,;:]$/, ''), note: notes.filter(Boolean).join(', ') };
}

export function parseIngredient(line: string): Omit<DraftIngredient, 'key' | 'group'> {
  const text = line.replace(/\s+/g, ' ').replace(/^[-–•*▢☐]\s*/, '').trim();
  const extra: string[] = [];
  let t = text.replace(/^(ca\.?|circa|etwa|ungefähr|about)\s+(?=[\d½¼¾⅓⅔⅛])/i, () => {
    extra.push('ca.');
    return '';
  });
  // „Mehl: 500 g“ → „500 g Mehl“
  if (!/^[\d½¼¾⅓⅔⅛]/.test(t)) {
    const swapped = t.match(new RegExp(String.raw`^(.{2,}?)[\s:,–-]+(${NUM}\s*${UNIT})$`, 'i'));
    if (swapped) t = `${swapped[2]} ${swapped[1]}`;
  }
  const m = t.match(new RegExp(String.raw`^(${NUM})(?:${RANGE}(${NUM}))?\s*(.*)$`, 'i'));
  if (!m || !m[3]) {
    const some = t.match(/^(etwas|n\. ?b\.|nach bedarf|nach belieben|evtl\.|eventuell|einige|ein paar|ein wenig)\s+(.+)$/i);
    const { name, note } = splitNote(some ? some[2] : t, true);
    return { amount: '', unit: '', name, note: [some && !/^n/i.test(some[1]) ? some[1].toLowerCase() : '', note].filter(Boolean).join(', ') };
  }
  const amount = parseAmount(m[1]);
  const upper = m[2] ? parseAmount(m[2]) : NaN;
  if (upper > amount) extra.push(`bis ${formatNumber(round(upper), 'x')}`);
  let rest = m[3];
  const size = rest.match(new RegExp(String.raw`^(gestr(?:ichene[rn]?|\.)?|geh(?:äufte[rn]?|\.)?)\s+(?=${UNIT})`, 'i'));
  if (size) {
    extra.push(/^gestr/i.test(size[1]) ? 'gestrichen' : 'gehäuft');
    rest = rest.slice(size[0].length);
  }
  let unit = '';
  const u = rest.match(new RegExp(String.raw`^(${UNIT})\s*(.+)$`, 'i'));
  if (u) {
    unit = normalizeUnit(u[1], upper > amount ? upper : amount);
    rest = u[2].replace(/^(of|von)\s+/i, '');
  }
  // „1 (400 g) Dose Tomaten“, „1 Dose (400 g) Tomaten“
  const lead = rest.match(/^\(([^()]+)\)\s*(.+)$/);
  if (lead) {
    extra.push(lead[1]);
    rest = lead[2];
    const u2 = unit ? null : rest.match(new RegExp(String.raw`^(${UNIT})\s+(.+)$`, 'i'));
    if (u2) {
      unit = normalizeUnit(u2[1], amount);
      rest = u2[2];
    }
  }
  const { name, note } = splitNote(rest, unit !== '' || amount > 1 || upper > 1);
  return {
    amount: Number.isFinite(amount) ? field(amount) : '',
    unit,
    name,
    note: [...extra, note].filter(Boolean).join(', '),
  };
}

function parseIngredients(v: unknown): DraftIngredient[] {
  let group = '';
  const out: DraftIngredient[] = [];
  const lines = list(v).flatMap((x) => cleanText(isObj(x) ? x.name ?? x.text : x).split('\n')).filter(Boolean);
  for (const line of lines) {
    // Zwischenüberschrift: „Für den Teig:“
    if (/:$/.test(line) && !/\d/.test(line)) {
      group = line.replace(/\s*:$/, '').replace(/^(für|zutaten für)\s+(den|die|das)\s+/i, '');
      continue;
    }
    const ing = parseIngredient(line);
    if (ing.name) out.push(newIngredient({ ...ing, group }));
  }
  return out;
}

// ---------- Dauer ----------

const T_NUM = String.raw`(?:${NUM}|(?:ein(?:e|er)?\s+)?halbe[n]?|ein(?:e|er)?(?:inhalb)?|anderthalb|zwei|drei|vier|fünf|zehn|zwanzig)`;
const T_WORD: Record<string, number> = { anderthalb: 1.5, zwei: 2, drei: 3, vier: 4, fünf: 5, zehn: 10, zwanzig: 20 };
const T_UNIT = String.raw`(stunden?|std\.?|h|hours?|hrs?\.?|minuten?|min\.?|minutes?|mins?\.?|sekunden?|sek\.?|seconds?)(?![a-zäöüß])`;

function timeNumber(s: string): number {
  const t = s.toLowerCase().trim();
  if (/halbe/.test(t)) return 0.5;
  if (/^ein(e|er)?inhalb$/.test(t)) return 1.5;
  if (/^ein(e|er)?$/.test(t)) return 1;
  return T_WORD[t] ?? parseAmount(t);
}
const unitSeconds = (u: string) => (/^(st|h)/i.test(u) ? 3600 : /^m/i.test(u) ? 60 : 1);

export interface FoundDuration { min: number; max?: number }

/** Alle Zeitangaben eines Textes in Sekunden. „alle 10 Minuten“, „nach 5 Minuten“ und „10 Minuten vor …“ zählen nicht. */
export function findDurations(text: string): FoundDuration[] {
  const re = new RegExp(String.raw`(?<![\wäöüß.,/])(${T_NUM})(?:${RANGE}(${T_NUM}))?[\s-]*${T_UNIT}`, 'gi');
  const out: (FoundDuration & { end: number; unit: number })[] = [];
  let skippedEnd = -1;
  for (const m of text.matchAll(re)) {
    const start = m.index;
    const end = start + m[0].length;
    const unit = unitSeconds(m[3]);
    const a = timeNumber(m[1]) * unit;
    const b = m[2] ? timeNumber(m[2]) * unit : NaN;
    if (!(a > 0)) continue;
    const prev = out[out.length - 1];
    const joins = (from: number) => /^\s*(und|,)?\s*$/.test(text.slice(from, start));
    // „1 Stunde (und) 30 Minuten“
    if (prev && !prev.max && prev.unit > unit && joins(prev.end)) {
      prev.min += a;
      prev.end = end;
      prev.unit = unit;
      continue;
    }
    if (/\b(alle|nach|jede)\s+(etwa\s+|ca\.\s*|circa\s+|rund\s+|jeweils\s+|den\s+(ersten\s+)?)?$/i.test(text.slice(0, start)) || /^\s*(vor|before)\b/i.test(text.slice(end)) || (skippedEnd >= 0 && joins(skippedEnd))) {
      skippedEnd = end;
      continue;
    }
    out.push({ min: a, ...(b > a ? { max: b } : {}), end, unit });
  }
  return out.map(({ min, max }) => ({ min: Math.round(min), ...(max ? { max: Math.round(max) } : {}) }));
}

function isoSeconds(v: unknown): number {
  const m = typeof v === 'string' ? v.match(/^P(?:([\d.]+)D)?(?:T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?)?$/i) : null;
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : 0;
}

// ---------- Schritte ----------

const ABBR = /(?:\b(?:ca|min|std|sek|el|tl|pck|pkt|msp|evtl|bzw|etc|inkl|gestr|geh|max|mind|nr|z|b|d|h|u|a|o|s|n)|\d)\.$/i;

/** In Sätze zerlegen, ohne an „ca.“, „Min.“ oder „z. B.“ zu trennen */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const part of text.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„"(\d])/)) {
    cur = cur ? `${cur} ${part}` : part;
    if (ABBR.test(cur) && !/\b(min|std|sek)\.$/i.test(cur)) continue;
    out.push(cur);
    cur = '';
  }
  if (cur) out.push(cur);
  return out;
}

/** Trennt so, dass jeder Abschnitt höchstens eine Zeitangabe hat (ein Schritt = ein Timer). */
function splitByDurations(text: string, longText: boolean): string[] {
  const sentences = splitSentences(text);
  const out: string[] = [];
  let cur: string[] = [];
  let timed = false;
  for (const s of sentences) {
    const has = findDurations(s).length > 0;
    if (cur.length && ((has && timed) || (longText && (timed || cur.join(' ').length > 220)))) {
      out.push(cur.join(' '));
      cur = [];
      timed = false;
    }
    cur.push(s);
    timed ||= has;
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}

const TITLES: [RegExp, string][] = [
  [/\b(auf|ab)tauen\b/i, 'Auftauen'],
  [/\bvorheizen\b/i, 'Ofen vorheizen'],
  [/\b(ver)?kneten\b/i, 'Kneten'],
  [/\b(auf)?gehen( \S+)? lassen\b/i, 'Gehen lassen'],
  [/\b(auf)?gehen\b/i, 'Gehen lassen'],
  [/\beinweichen\b/i, 'Einweichen'],
  [/\bmarinieren\b/i, 'Marinieren'],
  [/\bquellen\b/i, 'Quellen lassen'],
  [/\b(ruhen|rasten)\b/i, 'Ruhen lassen'],
  [/\bziehen\b/i, 'Ziehen lassen'],
  [/\b(kühl|kalt) ?stellen\b|\bkühlschrank\b/i, 'Kühl stellen'],
  [/\b(ab|aus|er)kühlen\b/i, 'Abkühlen lassen'],
  [/backen\b/i, 'Backen'],
  [/\b(ein)?köcheln\b/i, 'Köcheln lassen'],
  [/\bschmoren\b/i, 'Schmoren'],
  [/\bgaren\b|\bdünsten\b/i, 'Garen'],
  [/\bin den (vorgeheizten |heißen )?(back)?ofen\b/i, 'Im Ofen garen'],
  [/\bgrillen\b/i, 'Grillen'],
  [/\b(an|gold|scharf )?braten\b|\banschwitzen\b|\brösten\b/i, 'Anbraten'],
  [/\bfrittieren\b/i, 'Frittieren'],
  [/\b(auf)?kochen\b/i, 'Kochen'],
  [/\b(ver)?rühren\b|\baufschlagen\b/i, 'Rühren'],
];

export function guessTitle(text: string): string {
  const timed = splitSentences(text).find((s) => findDurations(s).length > 0);
  const hit = timed && TITLES.find(([re]) => re.test(timed));
  if (hit) return hit[1];
  const first = splitSentences(text)[0]?.replace(/[.!?:]+$/, '') ?? '';
  if (first.length <= 42) return first;
  return first.slice(0, 40).replace(/[\s,]+\S*$/, '').replace(/\s+(und|mit|in|den|die|das|der|dem|ein|eine|einer|einem|einen|auf|zu|zum|zur|von)$/i, '') + ' …';
}

function guessType(text: string): StepType {
  const timed = splitSentences(text).find((s) => findDurations(s).length > 0) ?? '';
  if (/lassen\b|\bbacken\b|(im|in den) (vorgeheizte[nm] |heißen )?(back)?ofen|kühlschrank|(kühl|kalt) ?stellen|\b(gehen|einweichen|ruhen|ruht|quellen|köcheln|schmoren|marinieren)\b|\bbake\b|\bsimmer\b|\brest\b/i.test(timed)
    && !/unter (ständigem )?rühren|\bpfanne\b/i.test(timed)) return 'warten';
  return 'aktiv';
}

const minutes = (sec?: number) => (sec ? field(sec / 60) : '');

function makeStep(content: string, title = ''): DraftStep {
  const longest = findDurations(content).sort((a, b) => (b.max ?? b.min) - (a.max ?? a.min))[0];
  return newStep({ title: title || guessTitle(content), content, type: guessType(content), min: minutes(longest?.min), max: minutes(longest?.max) });
}

function parseSteps(v: unknown): DraftStep[] {
  const parts: { title: string; text: string }[] = [];
  const walk = (x: unknown, section = '') => {
    if (Array.isArray(x)) return x.forEach((y) => walk(y, section));
    if (isObj(x)) {
      const name = oneLine(x.name).replace(/:$/, '');
      if (x.itemListElement !== undefined) return walk(x.itemListElement, isType(x, 'HowToStep') ? section : name || section);
      if (isObj(x.item)) return walk(x.item, section);
      const text = cleanText(x.text) || cleanText(x.description);
      if (!text) return void (name && parts.push({ title: '', text: name }));
      const generic = !name || name.length > 60 || /^(schritt|step)?\s*\d*\.?$/i.test(name) || text.toLowerCase().startsWith(name.toLowerCase().replace(/[.…\s]+$/, ''));
      return void parts.push({ title: generic ? '' : name, text });
    }
    const text = cleanText(x);
    if (text) parts.push({ title: '', text });
  };
  walk(v);
  const paragraphs = parts.flatMap(({ title, text }) =>
    text.split('\n')
      .map((t) => t.replace(/^(?:(?:schritt|step)\s*\d+\s*[.:)–-]?|\d+\s*[.)](?=\s))\s*/i, '').trim())
      .filter((t) => /[a-zäöü]{2}/i.test(t) && !(t.length < 80 && /^((ich|wir) wünschen?\b.*|guten )appetit/i.test(t)))
      .map((t, i) => ({ title: i === 0 ? title : '', text: t })));
  const long = paragraphs.length === 1 && paragraphs[0].text.length > 300;
  return paragraphs.flatMap(({ title, text }) => splitByDurations(text, long).map((t, i) => makeStep(t, i === 0 ? title : '')));
}

/** Schritt an einer Textstelle teilen, Dauer und Titel werden für beide Teile neu bestimmt */
export function splitStep(step: DraftStep, at: number): DraftStep[] {
  const a = step.content.slice(0, at).trim();
  const b = step.content.slice(at).trim();
  if (!a || !b) return [step];
  return [{ ...makeStep(a, step.title), key: step.key }, makeStep(b)];
}

/** Sinnvolle Trennstelle: Cursor im Text, sonst das Satzende, das der Mitte am nächsten ist */
export function splitPoint(content: string, cursor?: number | null): number | undefined {
  if (cursor && content.slice(0, cursor).trim() && content.slice(cursor).trim()) return cursor;
  const sentences = splitSentences(content);
  let pos = 0;
  let best: number | undefined;
  for (const s of sentences.slice(0, -1)) {
    pos = content.indexOf(s, pos) + s.length;
    if (best === undefined || Math.abs(pos - content.length / 2) < Math.abs(best - content.length / 2)) best = pos;
  }
  return best;
}

// ---------- Seite → Entwurf ----------

function parseYield(v: unknown): { servings: string; unit: string; found: boolean } {
  const options = list(v).map((x) => oneLine(isObj(x) ? x.value ?? x.name : x)).filter((x) => /[\d½]/.test(x));
  const text = options.find((x) => /[a-zäöü]{3}/i.test(x)) ?? options[0];
  if (!text) return { servings: '4', unit: 'Portionen', found: false };
  const m = text.match(new RegExp(String.raw`(${NUM})(?:${RANGE}${NUM})?\s*(.*)$`, 'i'))!;
  const n = parseAmount(m[1]);
  const word = m[2].replace(/\(.*$/, '').replace(/[,;:].*$/, '').replace(/\.$/, '').trim();
  const unit = !word || /^(portion|person|serving|people|pers\b)/i.test(word) || /[\d]/.test(word) ? 'Portionen' : word.slice(0, 24);
  return { servings: n > 0 ? field(n) : '4', unit, found: n > 0 };
}

const personName = (v: unknown) => list(v).map((x) => oneLine(isObj(x) ? x.name : x)).filter((x) => x && !/^https?:/i.test(x)).join(', ');

export function pageToDraft(html: string, url: string): RecipeDraft | undefined {
  const data = extractRecipeData(html);
  if (!data) return undefined;
  const ingredients = parseIngredients(data.recipeIngredient ?? data.ingredients);
  const steps = parseSteps(data.recipeInstructions);
  if (!ingredients.length && !steps.length) return undefined;

  const title = (oneLine(data.name) || oneLine(data.headline)).replace(/(?<=\S)(\s+[–|-]\s+[a-zäöüß]+)?\s+Rezept$/, '');
  const y = parseYield(data.recipeYield ?? data.yield);
  const tags = [...new Set([data.recipeCategory, data.keywords].flatMap(list).flatMap((k) => oneLine(k).split(/[,;]/)).map((k) => k.trim()).filter((k) => k.length > 1 && k.length <= 30 && !/^(rezepte?|videos?)$/i.test(k)))].slice(0, 8);
  const cat = recipeCategory({ schema_version: 1, id: 'x', title, tags, base_servings: 1, ingredients: [], steps: [] });
  const author = personName(data.author);
  const site = personName(data.publisher) || new URL(url).hostname.replace(/^www\./, '');

  const times = ([['prepTime', 'Vorbereitung'], ['cookTime', 'Kochen/Backen'], ['totalTime', 'gesamt']] as const)
    .map(([k, label]) => [label, isoSeconds(data[k])] as const).filter(([, s]) => s > 0).map(([label, s]) => `${label} ${formatDuration(s)}`);

  const warnings: string[] = [];
  if (!title) warnings.push('Die Seite nennt keinen Titel.');
  if (!y.found) warnings.push('Die Seite nennt keine Portionszahl. Bitte prüfen, ob 4 Portionen stimmen.');
  if (!ingredients.length) warnings.push('Auf der Seite wurden keine Zutaten gefunden.');
  if (!steps.length) warnings.push('Auf der Seite wurden keine Schritte gefunden.');

  const description = oneLine(data.description);
  return {
    title,
    description: description.length > 400 ? description.slice(0, 400).replace(/\s+\S*$/, '') + ' …' : description,
    servings: y.servings,
    servingsUnit: y.unit,
    category: cat.category === OTHER ? '' : cat.category,
    subcategory: cat.subcategory ?? '',
    tags,
    ingredients,
    steps,
    notes: times.length ? [`Zeiten laut Quelle: ${times.join(', ')}`] : [],
    source: { name: site, url, ...(author && author !== site ? { author } : {}) },
    warnings,
  };
}

// ---------- Entwurf → Rezept ----------

const MEASURES = new Set(['g', 'kg', 'ml', 'cl', 'dl', 'l', 'EL', 'TL']);
/** Gehört „1 Schicht“ zur Zutat „150 g“? Nur gleichartige Einheiten zählen als Teilmenge. */
const comparable = (a: string, b: string) => a === b || (MEASURES.has(a) && MEASURES.has(b)) || (a !== '' && singular(a) === singular(b));
const singular = (u: string) => Object.entries(PLURAL).find(([, p]) => p === u)?.[0] ?? u;
const words = (s: string) => s.toLowerCase().match(/[a-zäöüßéèêàâç]{2,}/g) ?? [];

/**
 * Setzt Platzhalter für Mengen im Schritttext, damit sie mit der Portionszahl mitwachsen.
 * Nur bei „Menge Einheit Zutat“, alles andere (Temperaturen, „je 70 g“) bleibt unverändert.
 */
export function linkAmounts(content: string, ingredients: Ingredient[]): string {
  const re = new RegExp(String.raw`(?<![\wäöüß.,/½¼¾–-])(?<!\b(?:je|jeweils|à|pro)\s)(${NUM})(?!${RANGE}\d)\s*(${UNIT}(?=\s))?\s+`, 'gi');
  let out = '';
  let last = 0;
  for (const m of content.matchAll(re)) {
    if (m.index < last) continue;
    const amount = parseAmount(m[1]);
    if (!(amount > 0)) continue;
    const unit = m[2] ? normalizeUnit(m[2], amount) : '';
    const after = content.slice(m.index + m[0].length);
    // Nur die nächsten Wörter bis zum Satzzeichen, höchstens zwei
    const near = words((after.match(/^[^.,;:!?()\d]*/)?.[0] ?? '').split(/\s+/).slice(0, 2).join(' '));
    const ing = ingredients.find((i) => {
      const own = words(i.name);
      return i.scalable !== false && i.amount !== null && comparable(i.unit, unit) && near.some((w) => own.some((o) => o === w || (w.length > 3 && o.includes(w)) || (o.length > 3 && w.startsWith(o))));
    });
    // „1/3 der Kürbiswürfel“ ist ein Anteil, keine Menge
    if (!ing || (!unit && amount < 1)) continue;
    out += content.slice(last, m.index);
    last = m.index + m[0].length;
    const same = Math.abs(ing.amount! - amount) < 0.01 && ing.unit === unit;
    const tail = after.slice(0, ing.name.length);
    if (same && tail.toLowerCase() === ing.name.toLowerCase() && !/^[a-zäöüß]/i.test(after.slice(ing.name.length))) {
      out += `{${ing.id}}`;
      last += ing.name.length;
    } else out += (same ? `{${ing.id}:menge}` : `{~${field(amount)}${unit ? ' ' + unit : ''}}`) + ' ';
  }
  return out + content.slice(last);
}

/** Prüft den Entwurf und baut das Rezept. Leere Zeilen fallen weg. */
export function draftToRecipe(d: RecipeDraft): ValidationResult {
  const errors: string[] = [];
  const title = d.title.trim();
  if (!title) errors.push('Der Titel fehlt.');
  const servings = parseAmount(d.servings);
  if (!(servings > 0)) errors.push('Bei den Portionen muss eine Zahl größer 0 stehen.');

  const ingredients: Ingredient[] = [];
  for (const i of d.ingredients) {
    const name = i.name.trim();
    if (!name && !i.amount.trim()) continue;
    if (!name) {
      errors.push(`Zutat mit der Menge „${i.amount.trim()} ${i.unit.trim()}“: Der Name fehlt.`);
      continue;
    }
    const amount = i.amount.trim() ? parseAmount(i.amount) : null;
    if (amount !== null && !Number.isFinite(amount)) errors.push(`${name}: „${i.amount.trim()}“ ist keine Zahl.`);
    ingredients.push({
      id: String(ingredients.length + 1).padStart(4, '0'),
      name,
      amount: amount === null ? null : round(amount),
      unit: i.unit.trim(),
      ...(i.note.trim() ? { note: i.note.trim() } : {}),
      ...(i.group.trim() ? { group: i.group.trim() } : {}),
      ...(/frittier|ausbacken/i.test(i.note) ? { scalable: false } : {}),
    });
  }
  if (!ingredients.length) errors.push('Es fehlt mindestens eine Zutat.');

  const kept = d.steps.filter((s) => s.title.trim() || s.content.trim());
  if (!kept.length) errors.push('Es fehlt mindestens ein Schritt.');
  const steps = kept.map((s, idx) => {
    const sec = (v: string, label: string) => {
      if (!v.trim()) return undefined;
      const n = parseAmount(v);
      if (n > 0) return Math.round(n * 60);
      errors.push(`Schritt ${idx + 1}: „${v.trim()}“ ist keine gültige ${label}.`);
      return undefined;
    };
    const min = sec(s.min, 'Dauer');
    const max = sec(s.max, 'Obergrenze');
    if (min && max && max < min) errors.push(`Schritt ${idx + 1}: Die Obergrenze ist kleiner als die Dauer.`);
    if (!min && max) errors.push(`Schritt ${idx + 1}: Zur Obergrenze fehlt die Dauer.`);
    const content = s.content.trim().replace(/[{}]/g, '');
    return {
      id: `s${idx + 1}`,
      title: s.title.trim() || `Schritt ${idx + 1}`,
      content: linkAmounts(content, ingredients),
      type: s.type,
      ...(min ? { duration_min: min } : {}),
      ...(min && max ? { duration_max: max } : {}),
    };
  });
  if (errors.length) return { ok: false, errors };

  return validateRecipe({
    schema_version: 1,
    id: slugify(title),
    title,
    description: d.description.trim(),
    base_servings: servings,
    servings_unit: d.servingsUnit.trim(),
    category: d.category,
    subcategory: d.subcategory,
    tags: d.tags,
    source: d.source,
    ingredients,
    steps,
    notes: d.notes.filter((n) => n.trim()),
  });
}
