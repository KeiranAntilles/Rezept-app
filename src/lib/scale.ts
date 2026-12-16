import type { Ingredient } from './schema';

/** Einheiten, die wie Gewicht/Volumen fein gerundet werden. Alles andere gilt als „zählbar“ und wird auf ½ gerundet. */
const FINE_UNITS = new Set(['g', 'mg', 'ml', 'cl', 'dl']);
const COARSE_METRIC = new Set(['kg', 'l']);

export function scaleFactor(base: number, target: number): number {
  return base > 0 && target > 0 ? target / base : 1;
}

export function scaleAmount(amount: number, factor: number): number {
  return amount * factor;
}

/** Rundet eine skalierte Menge abhängig von der Einheit auf einen küchentauglichen Wert. */
export function roundForUnit(value: number, unit: string): number {
  if (value <= 0) return 0;
  const u = unit.trim().toLowerCase();
  if (FINE_UNITS.has(u)) {
    if (value >= 10) return Math.round(value);
    return Math.round(value * 10) / 10;
  }
  if (COARSE_METRIC.has(u)) return Math.round(value * 100) / 100;
  // zählbare Einheiten (EL, TL, Päckchen, Stück, Prise, ohne Einheit …): auf ½, mindestens ½
  return Math.max(0.5, Math.round(value * 2) / 2);
}

const FRACTIONS: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

/** Formatiert eine Zahl deutsch: 1,5 / 4,3 / 1½ (bei zählbaren Einheiten). */
export function formatNumber(value: number, unit = ''): string {
  const u = unit.trim().toLowerCase();
  const countable = !FINE_UNITS.has(u) && !COARSE_METRIC.has(u);
  if (countable) {
    const whole = Math.floor(value + 1e-9);
    const frac = Math.round((value - whole) * 100) / 100;
    if (FRACTIONS[frac]) return (whole > 0 ? String(whole) : '') + FRACTIONS[frac];
  }
  return new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2, useGrouping: false }).format(value);
}

/** „500 g“, „1½ Päckchen“, „3 EL“, „nach Bedarf“. */
export function formatQuantity(amount: number | null, unit: string, factor = 1, scalable = true): string {
  if (amount === null) return 'nach Bedarf';
  const raw = scalable ? scaleAmount(amount, factor) : amount;
  const rounded = scalable && factor !== 1 ? roundForUnit(raw, unit) : raw;
  const num = formatNumber(rounded, unit);
  return unit ? `${num} ${unit}` : num;
}

export function formatIngredientQuantity(ing: Ingredient, factor: number): string {
  return formatQuantity(ing.amount, ing.unit, factor, ing.scalable !== false);
}

export type ContentToken =
  | { kind: 'text'; text: string }
  | { kind: 'ingredient'; id: string; quantity: string; name: string; amountOnly: boolean; missing?: boolean }
  | { kind: 'quantity'; text: string };

/**
 * Zerlegt einen Schritttext in Text- und Mengen-Bausteine.
 *  {0001}          → „500 g Weizenmehl Type 550“ (verlinkt)
 *  {0001:menge}    → „500 g“ (verlinkt)
 *  {~14 Stück}     → freie Menge, wird mitskaliert („7 Stück“)
 */
export function tokenizeContent(content: string, ingredients: Ingredient[], factor: number): ContentToken[] {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const tokens: ContentToken[] = [];
  const re = /\{(~)?([^{}]+)\}/g;
  let last = 0;
  for (const m of content.matchAll(re)) {
    const idx = m.index ?? 0;
    if (idx > last) tokens.push({ kind: 'text', text: content.slice(last, idx) });
    last = idx + m[0].length;
    if (m[1] === '~') {
      tokens.push({ kind: 'quantity', text: scaleFreeQuantity(m[2], factor) });
      continue;
    }
    const [idPart, mod] = m[2].split(':');
    const id = idPart.trim();
    const ing = byId.get(id);
    if (!ing) {
      tokens.push({ kind: 'ingredient', id, quantity: '', name: `{${id}}`, amountOnly: false, missing: true });
      continue;
    }
    tokens.push({
      kind: 'ingredient',
      id,
      quantity: ing.amount === null ? '' : formatIngredientQuantity(ing, factor),
      name: ing.name,
      amountOnly: mod?.trim() === 'menge',
    });
  }
  if (last < content.length) tokens.push({ kind: 'text', text: content.slice(last) });
  return tokens;
}

/** „14 Stück“ ×0,5 → „7 Stück“; „1,5 l“ → „0,75 l“. Text ohne führende Zahl bleibt unverändert. */
export function scaleFreeQuantity(text: string, factor: number): string {
  const m = text.trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if (!m) return text.trim();
  const value = Number(m[1].replace(',', '.'));
  const unit = m[2];
  if (factor === 1) return `${formatNumber(value, unit)}${unit ? ' ' + unit : ''}`;
  const rounded = roundForUnit(value * factor, unit);
  return `${formatNumber(rounded, unit)}${unit ? ' ' + unit : ''}`;
}

/** Plain-Text-Version eines Schritts (für Kalender, Benachrichtigungen, Suche). */
export function renderContentText(content: string, ingredients: Ingredient[], factor: number): string {
  return tokenizeContent(content, ingredients, factor)
    .map((t) =>
      t.kind === 'text' ? t.text
      : t.kind === 'quantity' ? t.text
      : t.amountOnly ? t.quantity
      : [t.quantity, t.name].filter(Boolean).join(' '),
    )
    .join('');
}
