import { useEffect, useRef, useState } from 'preact/hooks';
import { recipes, saveRecipe } from '../data/recipes';
import { embedUrl, formatStart, normalizeVideo, parseStart, playerErrorText, watchUrl, youtubeId, type RecipeVideo } from '../lib/video';

const value = (e: Event) => (e.target as HTMLInputElement).value;

/** Videos eines Rezepts oder (mit stepId) eines Schritts in der unveränderten gespeicherten Fassung ersetzen */
function storeVideos(recipeId: string, stepId: string | undefined, change: (list: RecipeVideo[]) => RecipeVideo[]) {
  const raw = recipes.get().find((r) => r.id === recipeId);
  if (!raw) return;
  const apply = <T extends { videos?: RecipeVideo[] }>(o: T): T => {
    const { videos, ...rest } = o;
    const list = change(videos ?? []);
    return { ...rest, ...(list.length ? { videos: list } : {}) } as T;
  };
  void saveRecipe(stepId === undefined ? apply(raw) : { ...raw, steps: raw.steps.map((s) => (s.id === stepId ? apply(s) : s)) });
}

/** Videos zum Ansehen; mit editable auch zum Hinzufügen, Ändern und Entfernen */
export function Videos({ recipeId, stepId, videos = [], editable = false, big = false }: {
  recipeId: string;
  stepId?: string;
  videos?: RecipeVideo[];
  editable?: boolean;
  big?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  /** Nummer des bearbeiteten Videos, videos.length = neues Video */
  const [editing, setEditing] = useState<number | null>(null);
  if (!videos.length && !editable) return null;

  const save = (i: number, v?: RecipeVideo) => {
    storeVideos(recipeId, stepId, (list) => (v ? [...list.slice(0, i), v, ...list.slice(i + 1)] : list.filter((_, j) => j !== i)));
    setEditing(null);
    setOpen(null);
  };
  const form = (i: number) => (
    <VideoForm key={`form-${i}`} initial={videos[i]} onSave={(v) => save(i, v)} onRemove={() => save(i)} onCancel={() => setEditing(null)} />
  );

  return (
    <div class="videos">
      {videos.map((v, i) => {
        if (editing === i) return form(i);
        const id = youtubeId(v.url);
        const label = `${v.title ?? (videos.length > 1 ? `Video ${i + 1}` : 'Video')}${v.start ? ` (ab ${formatStart(v.start)})` : ''}`;
        return (
          <div key={`${i}-${v.url}`}>
            <div class="video-row">
              {id ? (
                <button class={`btn video-btn ${big ? 'big' : ''}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                  {open === i ? '✕ Video schließen' : `▶ ${label}`}
                </button>
              ) : (
                <a class={`btn video-btn ${big ? 'big' : ''}`} href={v.url} target="_blank" rel="noopener noreferrer">▶ {label} ↗</a>
              )}
              {editable && <button class="icon-btn" onClick={() => setEditing(i)} aria-label={`${label} ändern`} title="Video ändern">✎</button>}
            </div>
            {id && open === i && <Player id={id} video={v} label={label} />}
          </div>
        );
      })}
      {editable && (editing === videos.length ? form(videos.length) : (
        <button class="link-btn video-add" onClick={() => setEditing(videos.length)}>
          {stepId === undefined ? '＋ Video zum Rezept' : '＋ Video'}
        </button>
      ))}
    </div>
  );
}

/** YouTube-Player. Er lädt erst, wenn diese Komponente erscheint, also nach dem Tipp auf das Video. */
function Player({ id, video, label }: { id: string; video: RecipeVideo; label: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<'laden' | 'bereit' | number>('laden');

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      try {
        const m = JSON.parse(e.data);
        if (m.event === 'onError') setState(Number(m.info?.errorCode ?? m.info) || -1);
        else if (m.event === 'onReady') setState((s) => (s === 'laden' ? 'bereit' : s));
      } catch {
        /* fremde Nachricht */
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Der Player meldet Fehler erst, nachdem man sich bei ihm angemeldet hat
  const listen = () => {
    const send = (m: object) => frame.current?.contentWindow?.postMessage(JSON.stringify({ id, channel: 'widget', ...m }), 'https://www.youtube-nocookie.com');
    send({ event: 'listening' });
    send({ event: 'command', func: 'addEventListener', args: ['onError'] });
  };

  return (
    <div class="video-player" data-state={state}>
      {typeof state === 'number' && <p class="warn-text" role="alert">{playerErrorText(state)}</p>}
      {/* referrerpolicy: ohne Absenderadresse verweigert YouTube das Abspielen (Fehler 153) */}
      <iframe
        ref={frame}
        src={embedUrl(id, video.start, location.origin)}
        title={label}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerpolicy="strict-origin-when-cross-origin"
        onLoad={listen}
      />
      <a class="video-extern" href={watchUrl(video)} target="_blank" rel="noopener noreferrer">In YouTube öffnen ↗</a>
    </div>
  );
}

function VideoForm({ initial, onSave, onRemove, onCancel }: {
  initial?: RecipeVideo;
  onSave: (v: RecipeVideo) => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState(initial?.url ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [start, setStart] = useState(initial?.start ? formatStart(initial.start) : '');
  const [error, setError] = useState('');

  const save = (e: Event) => {
    e.preventDefault();
    if (start.trim() && parseStart(start) === undefined) return setError('Die Startzeit bitte als Minuten:Sekunden angeben, z. B. 1:30.');
    const v = normalizeVideo({ url, title, ...(start.trim() ? { start } : {}) });
    if (!v) return setError('Das ist kein vollständiger Link. In YouTube auf „Teilen“ und dann „Link kopieren“ tippen.');
    onSave(v);
  };

  return (
    <form class="video-form" onSubmit={save}>
      <label class="field"><span>Link zum Video</span>
        <input inputMode="url" autocapitalize="off" autocomplete="off" value={url} placeholder="https://youtu.be/…" onInput={(e) => { setUrl(value(e)); setError(''); }} />
      </label>
      <label class="field"><span>Name (optional)</span>
        <input value={title} placeholder="z. B. Baguette formen" onInput={(e) => setTitle(value(e))} />
      </label>
      <label class="field"><span>Starten bei (optional, Min:Sek)</span>
        <input value={start} placeholder="z. B. 1:30" onInput={(e) => { setStart(value(e)); setError(''); }} />
      </label>
      {error && <p class="warn-text" role="alert">{error}</p>}
      <div class="step-actions">
        <button class="btn primary" type="submit">Speichern</button>
        {initial && <button class="btn danger" type="button" onClick={onRemove}>Entfernen</button>}
        <button class="btn" type="button" onClick={onCancel}>Abbrechen</button>
      </div>
    </form>
  );
}
