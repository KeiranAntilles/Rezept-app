/**
 * Lädt eine fremde Webseite. Nur in der Android-App: Dort holt Android die Seite selbst, im Browser
 * verhindern die meisten Seiten den Zugriff (CORS).
 */
import { CapacitorHttp } from '@capacitor/core';

/** Holt den Link aus dem Text, auch aus „Schau mal: https://…“. Ohne https:// wird es ergänzt. */
export function normalizeUrl(input: string): string | undefined {
  const text = input.trim();
  const found = text.match(/https?:\/\/[^\s<>"]+/i)?.[0].replace(/[).,;!]+$/, '') ?? (/^[^\s/:]+\.[a-z]{2,}(\/\S*)?$/i.test(text) ? `https://${text}` : undefined);
  if (!found) return undefined;
  try {
    const url = new URL(found);
    // Android erlaubt nur verschlüsselte Verbindungen
    url.protocol = 'https:';
    url.hash = '';
    for (const k of [...url.searchParams.keys()]) if (/^(utm_\w+|fbclid|gclid)$/i.test(k)) url.searchParams.delete(k);
    return url.href;
  } catch {
    return undefined;
  }
}

/** Zeichensatz aus Content-Type oder <meta>, sonst UTF-8 */
export function decodeHtml(bytes: Uint8Array, contentType = ''): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 4096));
  const charset = contentType.match(/charset=["']?([\w-]+)/i)?.[1] ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

export class PageError extends Error {}

export async function fetchPage(url: string): Promise<{ html: string; url: string }> {
  let res;
  try {
    res = await CapacitorHttp.get({
      url,
      headers: { 'User-Agent': navigator.userAgent, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.5' },
      // Rohdaten, damit auch ältere Seiten mit anderem Zeichensatz lesbar sind
      responseType: 'blob',
      connectTimeout: 15_000,
      readTimeout: 20_000,
    });
  } catch {
    throw new PageError(navigator.onLine ? 'Die Seite ist nicht erreichbar. Stimmt der Link?' : 'Keine Internetverbindung.');
  }
  if (res.status === 404 || res.status === 410) throw new PageError('Diese Seite gibt es nicht (mehr). Stimmt der Link?');
  if (res.status === 401 || res.status === 403 || res.status === 429) throw new PageError('Die Webseite lässt das Auslesen durch Apps nicht zu.');
  if (res.status >= 400) throw new PageError(`Die Webseite meldet einen Fehler (${res.status}). Versuch es später noch einmal.`);
  const type = Object.entries(res.headers ?? {}).find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
  const bytes = Uint8Array.from(atob(String(res.data).replace(/\s/g, '')), (c) => c.charCodeAt(0));
  return { html: decodeHtml(bytes, type), url: normalizeUrl(res.url || url) ?? url };
}
