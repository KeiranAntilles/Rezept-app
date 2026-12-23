import { useRef, useState } from 'preact/hooks';
import { fetchPage, normalizeUrl, PageError } from '../lib/fetchPage';
import { pageToDraft, type RecipeDraft } from '../lib/recipePage';

/** Link eingeben, Seite auslesen, Entwurf weitergeben */
export function LinkImport({ onDraft }: { onDraft: (d: RecipeDraft) => void }) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const load = async (e: Event) => {
    e.preventDefault();
    if (busy) return;
    const url = normalizeUrl(link);
    if (!url) return setError('Das ist kein gültiger Link. Er beginnt meist mit https://');
    input.current?.blur();
    setBusy(true);
    setError('');
    try {
      const page = await fetchPage(url);
      const draft = pageToDraft(page.html, page.url);
      if (draft) onDraft(draft);
      else setError('Auf dieser Seite wurde kein lesbares Rezept gefunden. Öffne am besten direkt die Seite des Rezepts und kopiere ihren Link.');
    } catch (err) {
      setError(err instanceof PageError ? err.message : 'Die Seite ließ sich nicht auslesen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="card" onSubmit={load}>
      <h1>Rezept per Link</h1>
      <p class="muted">Link einer Rezeptseite einfügen. Du kannst das Rezept vor dem Speichern prüfen und ändern.</p>
      <label class="field">
        <span>Link zum Rezept</span>
        <input ref={input} type="text" inputMode="url" autocapitalize="off" autocomplete="off" enterKeyHint="go" value={link} placeholder="https://…"
          onInput={(e) => { setLink((e.target as HTMLInputElement).value); setError(''); }} />
      </label>
      {error && <div class="errors" role="alert">{error}</div>}
      <div class="step-actions">
        <button class="btn primary" type="submit" disabled={busy || !link.trim()}>{busy ? 'Seite wird gelesen …' : 'Rezept auslesen'}</button>
      </div>
    </form>
  );
}
