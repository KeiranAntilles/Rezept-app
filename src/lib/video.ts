/**
 * Videos zu Rezepten und Schritten. YouTube-Videos laufen in der App, andere Links öffnen die Webseite.
 */
export interface RecipeVideo {
  /** Bei YouTube immer in der Form https://www.youtube.com/watch?v=… */
  url: string;
  title?: string;
  /** Startstelle in Sekunden */
  start?: number;
}

const ID = /^[\w-]{11}$/;

function toUrl(text: string): URL | undefined {
  // Teilen-Menüs hängen oft den Titel vor den Link
  const m = text.match(/https?:\/\/[^\s<>"]+/i)?.[0] ?? (/^[\w-]+(\.[\w-]+)+\/\S+$/.test(text.trim()) ? `https://${text.trim()}` : undefined);
  if (!m) return undefined;
  try {
    return new URL(m);
  } catch {
    return undefined;
  }
}

/** YouTube-Kennung aus allen üblichen Linkformen (watch, youtu.be, Shorts, Live, embed) */
export function youtubeId(url: string): string | undefined {
  const u = toUrl(url);
  if (!u) return undefined;
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  let id: string | null | undefined;
  if (host === 'youtu.be') id = parts[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com')
    id = parts[0] === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : undefined;
  return id && ID.test(id) ? id : undefined;
}

/** „1:30“, „1:02:03“, „90“, „90s“ oder „1m30s“ in Sekunden; undefined, wenn nicht lesbar */
export function parseStart(text: string): number | undefined {
  const t = text.trim().toLowerCase();
  if (/^\d+(:[0-5]?\d){1,2}$/.test(t)) return t.split(':').reduce((sum, p) => sum * 60 + Number(p), 0);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!t || !m) return undefined;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

export function formatStart(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Link (auch als geteilter Text) oder Objekt in ein Video umwandeln; undefined, wenn kein brauchbarer Link dabei ist */
export function normalizeVideo(v: unknown): RecipeVideo | undefined {
  const raw = typeof v === 'string' ? { url: v } : v;
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { url, title, start } = raw as Record<string, unknown>;
  const u = typeof url === 'string' ? toUrl(url) : undefined;
  if (!u) return undefined;
  const id = youtubeId(u.href);
  const fromLink = id ? parseStart(u.searchParams.get('t') ?? u.searchParams.get('start') ?? '') : undefined;
  const own = typeof start === 'number' ? start : typeof start === 'string' ? parseStart(start) : undefined;
  const sec = Math.floor(own ?? fromLink ?? 0);
  return {
    url: id ? `https://www.youtube.com/watch?v=${id}` : u.href,
    ...(typeof title === 'string' && title.trim() ? { title: title.trim() } : {}),
    ...(Number.isFinite(sec) && sec > 0 ? { start: sec } : {}),
  };
}

/** Liste säubern; ein einzelnes Video geht auch. Unbrauchbare Einträge fallen weg. */
export function normalizeVideos(v: unknown): RecipeVideo[] | undefined {
  if (v === undefined || v === null) return undefined;
  const list = (Array.isArray(v) ? v : [v]).map(normalizeVideo).filter((x) => x !== undefined);
  return list.length ? list : undefined;
}

/** Adresse zum Öffnen außerhalb der App */
export function watchUrl(v: RecipeVideo): string {
  return youtubeId(v.url) && v.start ? `${v.url}&t=${v.start}s` : v.url;
}

export function embedUrl(id: string, start: number | undefined, origin: string): string {
  const q = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', hl: 'de', enablejsapi: '1', origin });
  if (start) q.set('start', String(start));
  return `https://www.youtube-nocookie.com/embed/${id}?${q}`;
}

/** Verständliche Meldung zu den Fehlernummern des YouTube-Players */
export function playerErrorText(code: number): string {
  if (code === 100) return 'Dieses Video gibt es nicht mehr oder es ist privat.';
  if (code === 2) return 'Der Link zu diesem Video stimmt nicht.';
  return 'Dieses Video lässt sich nur direkt bei YouTube ansehen.';
}
