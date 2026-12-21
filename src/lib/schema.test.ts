import { describe, expect, it } from 'vitest';
import { parseRecipeText, slugify, validateRecipe } from './schema';
import krapfen from '../data/krapfen.json';
import { totalDuration } from './recipeStats';
import { formatDuration, formatDurationRange, formatClock } from './duration';

describe('Beispielrezept', () => {
  it('ist gültig', () => {
    const r = validateRecipe(krapfen);
    expect(r.errors).toEqual([]);
    expect(r.recipe?.ingredients).toHaveLength(12);
    expect(r.recipe?.steps).toHaveLength(10);
  });
  it('hat die erwartete Gesamtdauer inkl. Ladungen', () => {
    const d = totalDuration(validateRecipe(krapfen).recipe!);
    // 6 + 6 + 30 + 720 + 15 + 120 + 15 + 3×4,5 + 3×4 + 15 Min. (min)
    expect(d.min / 60).toBe(6 + 6 + 30 + 720 + 15 + 120 + 15 + 13.5 + 12 + 15);
    expect(d.max / 60).toBe(6 + 8 + 30 + 1080 + 15 + 150 + 15 + 13.5 + 12 + 15);
  });
});

describe('validateRecipe', () => {
  const minimal = {
    title: 'Test',
    base_servings: 2,
    ingredients: [{ id: '0001', name: 'Mehl', amount: 100, unit: 'g' }],
    steps: [{ title: 'Mischen', content: '{0001} sieben.' }],
  };
  it('ergänzt Standardwerte', () => {
    const r = validateRecipe(minimal);
    expect(r.ok).toBe(true);
    expect(r.recipe).toMatchObject({ id: 'test', servings_unit: 'Portionen', schema_version: 1 });
    expect(r.recipe!.steps[0]).toMatchObject({ id: 's1', type: 'aktiv' });
  });
  it('findet fehlende Felder und falsche Platzhalter', () => {
    const r = validateRecipe({ ...minimal, title: '', steps: [{ title: 'x', content: '{0002}', type: 'kochen' }] });
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/title/);
    expect(r.errors.join('\n')).toMatch(/\{0002\}/);
    expect(r.errors.join('\n')).toMatch(/type/);
  });
  it('prüft Zeitspannen', () => {
    const r = validateRecipe({ ...minimal, steps: [{ title: 'x', content: '', duration_min: 600, duration_max: 300 }] });
    expect(r.errors.join()).toMatch(/kleiner/);
  });
  it('akzeptiert Mengen mit Dezimalkomma als Text und notes als String', () => {
    const r = validateRecipe({ ...minimal, ingredients: [{ id: '0001', name: 'Öl', amount: '1,5', unit: 'l' }], notes: 'Tipp' });
    expect(r.recipe?.ingredients[0].amount).toBe(1.5);
    expect(r.recipe?.notes).toEqual(['Tipp']);
  });
  it('meldet doppelte IDs', () => {
    const r = validateRecipe({ ...minimal, ingredients: [minimal.ingredients[0], minimal.ingredients[0]] });
    expect(r.errors.join()).toMatch(/doppelt/);
  });
});

describe('parseRecipeText', () => {
  it('liest JSON auch aus einem Markdown-Codeblock', () => {
    const text = 'Hier ist dein Rezept:\n```json\n' + JSON.stringify(krapfen) + '\n```\nGuten Appetit!';
    expect(parseRecipeText(text).ok).toBe(true);
  });
  it('meldet ungültiges JSON verständlich', () => {
    expect(parseRecipeText('{ title: ').errors[0]).toMatch(/Kein gültiges JSON/);
  });
});

describe('slugify', () => {
  it('macht Umlaute dateinamentauglich', () => expect(slugify('Krapfen mit Kühlschrankgare')).toBe('krapfen-mit-kuehlschrankgare'));
});

describe('Dauerformatierung', () => {
  it('formatiert einzelne Dauern', () => {
    expect(formatDuration(270)).toBe('4½ Min.');
    expect(formatDuration(360)).toBe('6 Min.');
    expect(formatDuration(9000)).toBe('2½ Std.');
    expect(formatDuration(43200)).toBe('12 Std.');
  });
  it('formatiert Spannen', () => {
    expect(formatDurationRange(360, 480)).toBe('6–8 Min.');
    expect(formatDurationRange(43200, 64800)).toBe('12–18 Std.');
    expect(formatDurationRange(7200, 9000)).toBe('2–2½ Std.');
    expect(formatDurationRange(1800, 5400)).toBe('30 Min. – 1½ Std.');
  });
  it('formatiert die Timeruhr', () => {
    expect(formatClock(270_000)).toBe('4:30');
    expect(formatClock(3_725_000)).toBe('1:02:05');
    expect(formatClock(100)).toBe('0:01');
  });
});

describe('Quelle', () => {
  const base = { title: 'T', base_servings: 1, ingredients: [], steps: [{ title: 'x', content: '' }] };
  it('übernimmt eine vollständige Quelle', () => {
    const r = validateRecipe({ ...base, source: { name: 'Blog', url: 'https://example.org/r', author: 'A', note: 'weniger Zucker' } });
    expect(r.recipe?.source).toEqual({ name: 'Blog', url: 'https://example.org/r', author: 'A', note: 'weniger Zucker' });
  });
  it('versteht eine URL als Text', () => {
    expect(validateRecipe({ ...base, source: 'https://example.org/x' }).recipe?.source).toEqual({ url: 'https://example.org/x' });
  });
  it('versteht einen Buchtitel als Text', () => {
    expect(validateRecipe({ ...base, source: 'Das Brotbackbuch' }).recipe?.source).toEqual({ name: 'Das Brotbackbuch' });
  });
  it('verwirft unsichere Links und leere Quellen', () => {
    expect(validateRecipe({ ...base, source: { name: 'X', url: 'javascript:alert(1)' } }).recipe?.source).toEqual({ name: 'X' });
    expect(validateRecipe({ ...base, source: {} }).recipe?.source).toBeUndefined();
  });
});

describe('Quelle Buch', () => {
  const base = { title: 'T', base_servings: 1, ingredients: [], steps: [{ title: 'x', content: '' }] };
  it('übernimmt ISBN und Seite, auch als Zahl', () => {
    const r = validateRecipe({ ...base, source: { name: 'Brotbuch', author: 'B', isbn: '978-3-8338-1234-5', page: 112 } });
    expect(r.recipe?.source).toEqual({ name: 'Brotbuch', author: 'B', isbn: '978-3-8338-1234-5', page: '112' });
  });
  it('verwirft offensichtlich falsche ISBN', () => {
    expect(validateRecipe({ ...base, source: { name: 'X', isbn: 'keine' } }).recipe?.source).toEqual({ name: 'X' });
  });
});

describe('Neue Felder', () => {
  const base = { title: 'X', base_servings: 1, ingredients: [] };
  it('liest Kategorie und room_temp_ref', () => {
    const v = validateRecipe({ ...base, category: 'Backen › Brot', steps: [{ title: 'Gare', content: '', type: 'warten', duration_min: 60, room_temp_ref: 24 }] });
    expect(v.ok).toBe(true);
    expect(v.recipe).toMatchObject({ category: 'Backen', subcategory: 'Brot' });
    expect(v.recipe!.steps[0].room_temp_ref).toBe(24);
  });
  it('meldet eine ungültige Bezugstemperatur', () => {
    const v = validateRecipe({ ...base, steps: [{ title: 'Gare', content: '', room_temp_ref: 'warm' }] });
    expect(v.errors[0]).toContain('room_temp_ref');
  });
});
