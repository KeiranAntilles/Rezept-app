import { useEffect, useState } from 'preact/hooks';
import { useStore } from '../lib/store';
import { sharedText } from '../lib/sharedLink';
import { normalizeSource, parseRecipeText } from '../lib/schema';
import { saveRecipe, recipes } from '../data/recipes';
import { href } from '../lib/router';
import { isAndroidApp } from '../lib/native';
import type { Recipe } from '../lib/schema';
import type { RecipeDraft } from '../lib/recipePage';
import { LinkImport } from './LinkImport';
import { DraftEditor } from './DraftEditor';

export function ImportView() {
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [source, setSource] = useState('');
  const [draft, setDraft] = useState<RecipeDraft>();

  const store = async (recipe: Recipe) => {
    const exists = recipes.get().some((r) => r.id === recipe.id);
    if (exists && !confirmReplace(recipe.title)) return;
    await saveRecipe(recipe);
    location.hash = href.recipe(recipe.id);
  };

  const importIt = async () => {
    const res = parseRecipeText(text);
    if (!res.ok || !res.recipe) return setErrors(res.errors);
    const extra = normalizeSource(source);
    if (extra) res.recipe.source = { ...extra, ...res.recipe.source };
    await store(res.recipe);
  };

  const show = (d?: RecipeDraft) => {
    setDraft(d);
    window.scrollTo(0, 0);
  };
  // Neuer Link aus dem Teilen-Menü, während noch ein Entwurf offen ist
  const shared = useStore(sharedText);
  useEffect(() => {
    if (!shared || !draft) return;
    if (window.confirm('Der geöffnete Entwurf ist noch nicht gespeichert. Verwerfen und das neue Rezept auslesen?')) show();
    else sharedText.set('');
  }, [shared]);
  if (draft) return <DraftEditor initial={draft} onSave={(r) => void store(r)} onCancel={() => show()} />;

  return (
    <>
    {isAndroidApp && <LinkImport onDraft={show} />}
    <section class="card">
      {isAndroidApp ? <h2>Rezept als JSON einfügen</h2> : <h1>Rezept einfügen</h1>}
      <p class="muted">
        JSON im Rezeptformat einfügen, z. B. die Antwort eines KI-Chats. Ein ```json-Block drumherum ist in Ordnung.
        Das Rezept wird auf diesem Gerät gespeichert und, falls verbunden, in deinen Google-Drive-Ordner übertragen.
      </p>
      {!isAndroidApp && <p class="muted small">Rezepte per Link auslesen geht nur in der Android-App, weil Browser den Zugriff auf fremde Seiten sperren.</p>}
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
    </>
  );
}

function confirmReplace(title: string): boolean {
  return window.confirm(`„${title}“ gibt es schon. Ersetzen? Für ein zweites Rezept vorher den Titel ändern.`);
}
