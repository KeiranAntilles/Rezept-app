/**
 * Anmeldung bei Google über Google Identity Services (Token-Flow, ohne eigenen Server).
 *
 * Ein Zugriffstoken gilt eine Stunde. Ein neues lässt sich nur nach einem Tipp holen
 * (Browser blockieren sonst das Anmeldefenster). Ist die Zustimmung noch gültig, schließt
 * sich das Fenster sofort wieder. Im Testmodus fragt Google etwa alle 7 Tage erneut.
 *
 * In der Android-App sperrt Google dieses Fenster. Dort läuft die Anmeldung über die
 * Google-Dienste des Handys (GoogleAuthPlugin.java); neue Token kommen meist ohne Tipp.
 */
import { GOOGLE_CLIENT_ID } from '../config';
import { GoogleAuth, isAndroidApp } from './native';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const TOKEN_KEY = 'rezept.drive-token.v1';

interface StoredToken {
  token: string;
  /** ms seit 1970 */
  expires: number;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisOauth2 {
  initTokenClient(cfg: {
    client_id: string;
    scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type: string; message?: string }) => void;
  }): { requestAccessToken(o?: { prompt?: string; login_hint?: string }): void };
  hasGrantedAllScopes(r: TokenResponse, ...scopes: string[]): boolean;
  revoke(token: string, done?: () => void): void;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GisOauth2 } };
  }
}

export class AuthCancelled extends Error {}

export function isDriveConfigured(): boolean {
  return GOOGLE_CLIENT_ID.trim().length > 0;
}

let gisPromise: Promise<GisOauth2> | undefined;
function loadGis(): Promise<GisOauth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google?.accounts?.oauth2 ? resolve(window.google.accounts.oauth2) : reject(new Error('Google-Anmeldung nicht verfügbar')));
    s.onerror = () => {
      gisPromise = undefined;
      reject(new Error('Google-Anmeldung konnte nicht geladen werden. Bist du online?'));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** Vorab laden, damit der Tipp auf „Anmelden“ das Fenster sofort öffnen kann */
export function preloadGis() {
  if (!isAndroidApp && isDriveConfigured() && typeof document !== 'undefined') loadGis().catch(() => undefined);
}

export function currentToken(): string | undefined {
  try {
    const t: StoredToken = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null');
    if (t && t.expires - 60_000 > Date.now()) return t.token;
  } catch {
    /* ignorieren */
  }
  return undefined;
}

/** Token vergessen. Auf Android auch bei den Google-Diensten, sonst liefern sie dasselbe noch einmal. */
export async function clearToken(token = currentToken()) {
  localStorage.removeItem(TOKEN_KEY);
  if (isAndroidApp && token) await GoogleAuth.clear({ token }).catch(() => undefined);
}

/**
 * Holt ein Zugriffstoken. Muss direkt aus einem Tipp heraus aufgerufen werden.
 * loginHint (E-Mail) erspart die Kontoauswahl.
 */
export function requestToken(loginHint?: string): Promise<string> {
  if (isAndroidApp) return nativeToken(true, loginHint);
  const loaded = window.google?.accounts?.oauth2;
  // Ist die Bibliothek schon geladen, das Fenster ohne Umweg öffnen (sonst blockiert Safari es)
  if (loaded) return openTokenPopup(loaded, loginHint);
  return loadGis().then((o) => openTokenPopup(o, loginHint));
}

function openTokenPopup(oauth2: GisOauth2, loginHint?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description || r.error || 'Anmeldung fehlgeschlagen'));
        if (!oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
          return reject(new Error('Ohne Zugriff auf Google Drive kann die App die Rezepte nicht abgleichen. Bitte beim Anmelden das Häkchen für Drive setzen.'));
        }
        const expires = Date.now() + Number(r.expires_in ?? 3600) * 1000;
        localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, expires } satisfies StoredToken));
        resolve(r.access_token);
      },
      error_callback: (e) => reject(e.type === 'popup_closed' ? new AuthCancelled('Anmeldung abgebrochen') : new Error(e.message || 'Das Anmeldefenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.')),
    });
    client.requestAccessToken({ prompt: '', login_hint: loginHint });
  });
}

/** Wie lange ein Token der Google-Dienste ohne Nachfrage weiterverwendet wird. Es kann schon älter sein. */
const NATIVE_REUSE_MS = 10 * 60_000;

async function nativeToken(interactive: boolean, email?: string): Promise<string> {
  try {
    const { token } = await GoogleAuth.authorize({ scope: DRIVE_SCOPE, interactive, email });
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expires: Date.now() + NATIVE_REUSE_MS } satisfies StoredToken));
    return token;
  } catch (e) {
    throw nativeAuthError(e);
  }
}

export function nativeAuthError(e: unknown): Error {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  if (code === 'CANCELLED' || code === 'NEEDS_LOGIN') return new AuthCancelled('Anmeldung abgebrochen');
  if (code === 'NO_SCOPE') return new Error('Ohne Zugriff auf Google Drive kann die App die Rezepte nicht abgleichen. Bitte beim Anmelden den Zugriff erlauben.');
  if (code === 'NETWORK') return new Error('Keine Verbindung zu Google. Bist du online?');
  if (code === 'NOT_CONFIGURED') return new Error('Google kennt die Android-App noch nicht. In der Google Cloud Console fehlt der Android-Client (README, „Google-Anmeldung in der Android-App“).');
  return new Error(`Anmeldung fehlgeschlagen${message ? `: ${message}` : ''}`);
}

/** Nur Android-App: neues Token ohne Rückfrage. undefined, wenn ein Tipp nötig ist. */
export async function silentToken(email?: string): Promise<string | undefined> {
  if (!isAndroidApp) return undefined;
  return nativeToken(false, email).catch(() => undefined);
}

export async function revokeToken(email?: string) {
  const t = currentToken();
  await clearToken();
  if (isAndroidApp) {
    await GoogleAuth.revoke({ email, scope: DRIVE_SCOPE }).catch(() => undefined);
    return;
  }
  if (!t) return;
  try {
    const oauth2 = await loadGis();
    oauth2.revoke(t);
  } catch {
    /* offline: Token verfällt ohnehin nach einer Stunde */
  }
}
