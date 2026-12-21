import { useState } from 'preact/hooks';
import { useStore } from '../lib/store';
import { recipes, saveLocalRecipe } from '../data/recipes';
import { categoryLabel, knownCategories, recipeCategory, OTHER } from '../lib/category';
import { normalizeCategory } from '../lib/schema';

/** Zeigt die Kategorie eines Rezepts; ein Tipp öffnet die Bearbeitung. */
export function CategoryLine({ recipeId }: { recipeId: string }) {
  const list = useStore(recipes);
  const recipe = list.find((r) => r.id === recipeId);
  const [editing, setEditing] = useState(false);
  const [cat, setCat] = useState('');
  const [sub, setSub] = useState('');
  if (!recipe) return null;
  const c = recipeCategory(recipe);
  const known = knownCategories(list);

  const open = () => {
    setCat(c.category === OTHER ? '' : c.category);
    setSub(c.subcategory ?? '');
    setEditing(true);
  };
  const save = (e: Event) => {
    e.preventDefault();
    const n = normalizeCategory(cat, sub);
    const { category: _c, subcategory: _s, ...rest } = recipe;
    saveLocalRecipe({ ...rest, ...n });
    setEditing(false);
  };

  if (!editing) {
    return (
      <p class="category-line">
        <button class="chip-btn category-chip" onClick={open} title="Kategorie ändern">
          🏷 {categoryLabel(c)}{c.guessed && c.category !== OTHER ? ' (automatisch)' : ''} ✎
        </button>
      </p>
    );
  }

  const subs = known.subcategories[cat.trim()] ?? [];
  return (
    <form class="card category-form" onSubmit={save}>
      <label>
        <span>Kategorie</span>
        <input list="cat-list" value={cat} onInput={(e) => setCat((e.target as HTMLInputElement).value)} placeholder="z. B. Backen" />
      </label>
      <datalist id="cat-list">{known.categories.map((k) => <option key={k} value={k} />)}</datalist>
      <div class="day-chips">
        {known.categories.map((k) => (
          <button type="button" key={k} class={`chip-btn ${cat.trim() === k ? 'primary' : ''}`} onClick={() => { setCat(k); if (k !== cat.trim()) setSub(''); }}>{k}</button>
        ))}
      </div>
      <label>
        <span>Unterkategorie (optional)</span>
        <input list="sub-list" value={sub} onInput={(e) => setSub((e.target as HTMLInputElement).value)} placeholder="z. B. Kuchen" />
      </label>
      <datalist id="sub-list">{subs.map((k) => <option key={k} value={k} />)}</datalist>
      {subs.length > 0 && (
        <div class="day-chips">
          {subs.map((k) => (
            <button type="button" key={k} class={`chip-btn ${sub.trim() === k ? 'primary' : ''}`} onClick={() => setSub(k)}>{k}</button>
          ))}
        </div>
      )}
      <p class="muted small">Leer lassen, damit die App die Kategorie selbst wählt. Die Änderung gilt auf diesem Gerät.</p>
      <div class="step-actions">
        <button class="btn primary" type="submit">Speichern</button>
        <button class="btn" type="button" onClick={() => setEditing(false)}>Abbrechen</button>
      </div>
    </form>
  );
}
