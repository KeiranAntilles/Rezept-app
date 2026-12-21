import { describe, expect, it } from 'vitest';
import { groupByCategory, recipeCategory, categoryLabel, knownCategories } from './category';
import { normalizeCategory, validateRecipe, type Recipe } from './schema';

const mk = (title: string, extra: Record<string, unknown> = {}): Recipe =>
  validateRecipe({ title, base_servings: 1, ingredients: [], steps: [{ title: 'x', content: '' }], ...extra }).recipe!;

describe('Kategorien', () => {
  it('übernimmt Kategorie und Unterkategorie aus dem Rezept', () => {
    const r = mk('Apfelkuchen', { category: 'backen', subcategory: 'Kuchen' });
    expect(recipeCategory(r)).toEqual({ category: 'Backen', subcategory: 'Kuchen' });
    expect(categoryLabel(recipeCategory(r))).toBe('Backen › Kuchen');
  });

  it('teilt „Backen › Brot“ und „Backen/Brot“ auf', () => {
    expect(normalizeCategory('Backen › Brot')).toEqual({ category: 'Backen', subcategory: 'Brot' });
    expect(normalizeCategory('Backen / Brot')).toEqual({ category: 'Backen', subcategory: 'Brot' });
    expect(normalizeCategory('Backen > Brot', 'Sauerteig')).toEqual({ category: 'Backen', subcategory: 'Sauerteig' });
    expect(normalizeCategory('  ', 'Brot')).toEqual({});
  });

  it('rät die Kategorie aus Tags und Titel', () => {
    expect(recipeCategory(mk('Vanilleeis'))).toMatchObject({ category: 'Sonstiges' });
    expect(recipeCategory(mk('Vanille', { tags: ['Eis'] }))).toMatchObject({ category: 'Eis', guessed: true });
    expect(recipeCategory(mk('Roggenbrot'))).toMatchObject({ category: 'Backen', subcategory: 'Brot' });
    expect(recipeCategory(mk('Käsekuchen'))).toMatchObject({ category: 'Backen', subcategory: 'Kuchen' });
    expect(recipeCategory(mk('Kartoffelsuppe'))).toMatchObject({ category: 'Kochen' });
    expect(recipeCategory(mk('Risotto', { tags: ['Reis'] }))).toMatchObject({ category: 'Kochen' });
    expect(recipeCategory(mk('Etwas'))).toMatchObject({ category: 'Sonstiges' });
  });

  it('gruppiert in fester Reihenfolge, Sonstiges zuletzt', () => {
    const groups = groupByCategory([
      mk('Zitroneneis', { category: 'Eis' }),
      mk('Etwas'),
      mk('Gulasch', { category: 'Kochen' }),
      mk('Marmelade', { category: 'Einmachen' }),
      mk('Brot', { category: 'Backen', subcategory: 'Brot' }),
      mk('Torte', { category: 'Backen', subcategory: 'Kuchen' }),
      mk('Apfelkuchen', { category: 'Backen', subcategory: 'Kuchen' }),
      mk('Hefezopf', { category: 'Backen' }),
    ]);
    expect(groups.map((g) => g.category)).toEqual(['Kochen', 'Backen', 'Eis', 'Einmachen', 'Sonstiges']);
    const backen = groups[1];
    expect(backen.count).toBe(4);
    expect(backen.subs.map((s) => s.subcategory)).toEqual(['', 'Brot', 'Kuchen']);
    expect(backen.subs[2].recipes.map((r) => r.title)).toEqual(['Apfelkuchen', 'Torte']);
  });

  it('schlägt bekannte Kategorien vor', () => {
    const k = knownCategories([mk('Marmelade', { category: 'Einmachen', subcategory: 'Marmelade' })]);
    expect(k.categories).toContain('Backen');
    expect(k.categories).toContain('Einmachen');
    expect(k.subcategories.Einmachen).toEqual(['Marmelade']);
    expect(k.subcategories.Backen).toContain('Brot');
  });
});
