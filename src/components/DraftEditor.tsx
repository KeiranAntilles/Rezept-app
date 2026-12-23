import { useRef, useState } from 'preact/hooks';
import { draftToRecipe, newIngredient, newStep, splitPoint, splitStep, type DraftIngredient, type DraftStep, type RecipeDraft } from '../lib/recipePage';
import type { Recipe } from '../lib/schema';

const value = (e: Event) => (e.target as HTMLInputElement | HTMLTextAreaElement).value;

/** Ausgelesenes Rezept prüfen und korrigieren, bevor es gespeichert wird */
export function DraftEditor({ initial, onSave, onCancel }: { initial: RecipeDraft; onSave: (r: Recipe) => void; onCancel: () => void }) {
  const [d, setD] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const patch = (p: Partial<RecipeDraft>) => { setD((x) => ({ ...x, ...p })); setErrors([]); };
  const setIng = (key: number, p: Partial<DraftIngredient>) => patch({ ingredients: d.ingredients.map((i) => (i.key === key ? { ...i, ...p } : i)) });
  const setStep = (key: number, p: Partial<DraftStep>) => patch({ steps: d.steps.map((s) => (s.key === key ? { ...s, ...p } : s)) });

  const save = (e: Event) => {
    e.preventDefault();
    const res = draftToRecipe(d);
    if (res.ok && res.recipe) onSave(res.recipe);
    else setErrors(res.errors);
  };

  return (
    <form class="draft" onSubmit={save}>
      <section class="card">
        <h1>Rezept prüfen</h1>
        <p class="muted">Ausgelesen von <a href={d.source.url} target="_blank" rel="noopener">{d.source.name}</a>. Noch nicht gespeichert.</p>
        {d.warnings.length > 0 && <ul class="plain warn-text">{d.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
        <label class="field"><span>Titel</span><input value={d.title} onInput={(e) => patch({ title: value(e) })} /></label>
        <div class="field-row">
          <label class="field narrow"><span>Menge</span><input inputMode="decimal" value={d.servings} onInput={(e) => patch({ servings: value(e) })} /></label>
          <label class="field"><span>Portionen, Stück …</span><input value={d.servingsUnit} onInput={(e) => patch({ servingsUnit: value(e) })} /></label>
        </div>
        <div class="field-row">
          <label class="field"><span>Kategorie</span><input value={d.category} placeholder="z. B. Kochen" onInput={(e) => patch({ category: value(e) })} /></label>
          <label class="field"><span>Unterkategorie</span><input value={d.subcategory} placeholder="optional" onInput={(e) => patch({ subcategory: value(e) })} /></label>
        </div>
        <label class="field"><span>Beschreibung</span><textarea rows={3} value={d.description} onInput={(e) => patch({ description: value(e) })} /></label>
      </section>

      <section class="card">
        <h2>Zutaten</h2>
        <ul class="draft-ings">
          {d.ingredients.map((i, n) => (
            <li key={i.key}>
              {i.group && i.group !== d.ingredients[n - 1]?.group && <p class="ing-group">{i.group}</p>}
              <div class="draft-ing">
                <input aria-label="Menge" inputMode="decimal" placeholder="Menge" value={i.amount} onInput={(e) => setIng(i.key, { amount: value(e) })} />
                <input aria-label="Einheit" placeholder="Einheit" autocapitalize="off" value={i.unit} onInput={(e) => setIng(i.key, { unit: value(e) })} />
                <button type="button" class="icon-btn" aria-label={`${i.name || 'Zutat'} entfernen`} onClick={() => patch({ ingredients: d.ingredients.filter((x) => x.key !== i.key) })}>✕</button>
                <input class="wide" aria-label="Zutat" placeholder="Zutat" value={i.name} onInput={(e) => setIng(i.key, { name: value(e) })} />
                <input class="wide" aria-label="Zusatz" placeholder="Zusatz, z. B. weich" autocapitalize="off" value={i.note} onInput={(e) => setIng(i.key, { note: value(e) })} />
              </div>
            </li>
          ))}
        </ul>
        <button type="button" class="btn" onClick={() => patch({ ingredients: [...d.ingredients, newIngredient({ group: d.ingredients.at(-1)?.group })] })}>＋ Zutat</button>
      </section>

      <section>
        <h2>Zubereitung</h2>
        <p class="muted small">Zeiten in Minuten. Aus der Dauer wird der Timer. „Warten“ heißt, dass du in der Zeit nichts tun musst.</p>
        {d.steps.map((s, n) => (
          <StepEditor
            key={s.key}
            step={s}
            n={n + 1}
            onChange={(p) => setStep(s.key, p)}
            onRemove={() => patch({ steps: d.steps.filter((x) => x.key !== s.key) })}
            onSplit={(at) => patch({ steps: d.steps.flatMap((x) => (x.key === s.key ? splitStep(x, at) : [x])) })}
          />
        ))}
        <button type="button" class="btn" onClick={() => patch({ steps: [...d.steps, newStep()] })}>＋ Schritt</button>
      </section>

      {errors.length > 0 && (
        <div class="errors" role="alert">
          <strong>Bitte noch korrigieren:</strong>
          <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      <div class="step-actions">
        <button class="btn primary" type="submit">Speichern</button>
        <button class="btn" type="button" onClick={onCancel}>Verwerfen</button>
      </div>
    </form>
  );
}

function StepEditor({ step: s, n, onChange, onRemove, onSplit }: {
  step: DraftStep; n: number; onChange: (p: Partial<DraftStep>) => void; onRemove: () => void; onSplit: (at: number) => void;
}) {
  const text = useRef<HTMLTextAreaElement>(null);
  // Nur eine selbst gesetzte Cursorstelle zählt, sonst wird am Satzende geteilt
  const cursor = useRef<number | null>(null);
  const remember = () => { cursor.current = text.current?.selectionStart ?? null; };
  const canSplit = splitPoint(s.content) !== undefined;
  return (
    <div class={`card step type-${s.type}`}>
      <div class="step-head">
        <span class="step-num">{n}</span>
        <input class="draft-title" aria-label={`Titel von Schritt ${n}`} value={s.title} onInput={(e) => onChange({ title: value(e) })} />
        <button type="button" class="icon-btn" aria-label={`Schritt ${n} entfernen`} onClick={onRemove}>✕</button>
      </div>
      <div class="field">
        <textarea ref={text} aria-label={`Text von Schritt ${n}`} rows={Math.min(10, Math.max(3, Math.ceil(s.content.length / 38)))} value={s.content}
          onInput={(e) => { onChange({ content: value(e) }); remember(); }} onClick={remember} onKeyUp={remember} />
      </div>
      <div class="field-row">
        <label class="field"><span>Dauer (Min.)</span><input inputMode="decimal" value={s.min} placeholder="keine" onInput={(e) => onChange({ min: value(e) })} /></label>
        <label class="field"><span>bis (Min.)</span><input inputMode="decimal" value={s.max} placeholder="optional" onInput={(e) => onChange({ max: value(e) })} /></label>
      </div>
      <div class="segmented" role="group" aria-label={`Art von Schritt ${n}`}>
        {(['aktiv', 'warten'] as const).map((t) => (
          <button type="button" key={t} class={s.type === t ? 'on' : ''} aria-pressed={s.type === t} onClick={() => onChange({ type: t })}>{t === 'aktiv' ? 'Aktiv' : 'Warten'}</button>
        ))}
      </div>
      {canSplit && (
        <button type="button" class="link-btn" onClick={() => { const at = splitPoint(s.content, cursor.current); if (at) onSplit(at); }}>In zwei Schritte teilen (an der Schreibmarke)</button>
      )}
    </div>
  );
}
