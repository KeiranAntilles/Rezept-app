import { useState } from 'preact/hooks';
import { normalizeSource, parseRecipeText } from '../lib/schema';
import { saveRecipe, recipes } from '../data/recipes';
import { href } from '../lib/router';

export function ImportView() {
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [source, setSource] = useState('');

  const importIt = async () => {
    const res = parseRecipeText(text);
    if (!res.ok || !res.recipe) return setErrors(res.errors);
    const extra = normalizeSource(source);
    if (extra) res.recipe.source = { ...extra, ...res.recipe.source };
    const exists = recipes.get().some((r) => r.id === res.recipe!.id);
    if (exists && !confirmReplace(res.recipe.title)) return;
    await saveRecipe(res.recipe);
    location.hash = href.recipe(res.recipe.id);
  };

  return (
    <section class="card">
      <h1>Rezept einfügen</h1>
      <p class="muted">
        JSON im Rezeptformat einfügen, z. B. die Antwort eines KI-Chats. Ein ```json-Block drumherum ist in Ordnung.
        Das Rezept wird auf diesem Gerät gespeichert und, falls verbunden, in deinen Google-Drive-Ordner übertragen.
      </p>
      <textarea
        class="json-input"
        rows={14}
        value={text}
        spellcheck={false}
        placeholder='{ "title": "…", "base_servings": 4, "ingredients": [ … ], "steps": [ … ] }'
        onInput={(e) => { setText((e.target as HTMLTextAreaElement).value); setErrors([]); }}
      />
      <label class="field">
        <span>Quelle (Link oder z. B. Buchtitel), falls nicht schon im JSON</span>
        <input type="text" inputMode="url" value={source} placeholder="https://…" onInput={(e) => setSource((e.target as HTMLInputElement).value)} />
      </label>
      {errors.length > 0 && (
        <div class="errors" role="alert">
          <strong>Das Rezept hat noch Fehler:</strong>
          <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      <div class="step-actions">
        <button class="btn primary" onClick={importIt} disabled={!text.trim()}>Prüfen und speichern</button>
      </div>
    </section>
  );
}

function confirmReplace(title: string): boolean {
  return window.confirm(`„${title}“ gibt es schon. Ersetzen?`);
}
