import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore } from '../lib/store';
import { sharedText } from '../lib/sharedLink';
import { fetchPage, normalizeUrl, PageError } from '../lib/fetchPage';
import { pageToDraft, type RecipeDraft } from '../lib/recipePage';

/** Link eingeben, Seite auslesen, Entwurf weitergeben */
export function LinkImport({ onDraft }: { onDraft: (d: RecipeDraft) => void }) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  /** Zählt mit, damit nur das Ergebnis des neuesten Links zählt */
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);

  const shared = useStore(sharedText);
  useEffect(() => {
    if (!shared) return;
    sharedText.set('');
    const url = normalizeUrl(shared);
    setLink(url ?? shared);
    void load(url ?? shared);
  }, [shared]);

  const load = async (text: string) => {
    const mine = ++run.current;
    setBusy(false);
    const url = normalizeUrl(text);
    if (!url) return setError('Das ist kein gültiger Link. Er beginnt meist mit https://');
    input.current?.blur();
    setBusy(true);
    setError('');
    try {
      const page = await fetchPage(url);
      if (mine !== run.current) return;
      const draft = pageToDraft(page.html, page.url);
      if (draft) onDraft(draft);
      else setError('Auf dieser Seite wurde kein lesbares Rezept gefunden. Öffne am besten direkt die Seite des Rezepts und kopiere ihren Link.');
    } catch (err) {
      if (mine === run.current) setError(err instanceof PageError ? err.message : 'Die Seite ließ sich nicht auslesen.');
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };

  return (
    <form class="card" onSubmit={(e) => { e.preventDefault(); if (!busy) void load(link); }}>
      <h1>Rezept per Link</h1>
      <p class="muted">Link einer Rezeptseite einfügen oder in einer anderen App auf Teilen und dann „Rezepte“ tippen. Du kannst das Rezept vor dem Speichern prüfen und ändern.</p>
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
