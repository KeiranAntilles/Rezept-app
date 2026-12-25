/**
 * Steuerung des Drive-Abgleichs: Anmeldung, Ordnerwahl, automatischer und manueller Abgleich, Hinweise.
 */
import { createStore } from './store';
import { DEFAULT_FOLDER_NAME } from '../config';
import { DriveClient, DriveAuthError, DriveNotFoundError, type DriveFolder } from './drive';
import { AuthCancelled, clearToken, currentToken, isDriveConfigured, preloadGis, requestToken, revokeToken, silentToken } from './googleAuth';
import { isAndroidApp } from './native';
import { syncFolder, type SyncNotice } from './sync';
import { ProgressSync } from './progressSync';
import { progress, saveProgress } from './progress';
import { applyServings, getRepo, onLocalChange, refreshRecipes, servingsVersion, servingsWithTime, unsyncedCount } from '../data/recipes';

const SETTINGS_KEY = 'rezept.drive.v1';
const NOTICES_KEY = 'rezept.sync-notices.v1';

interface DriveSettings {
  email?: string;
  folder?: DriveFolder;
  /** Ordner, mit dem die lokalen Rezepte zuletzt abgeglichen wurden (bleibt nach Abmelden erhalten) */
  lastFolderId?: string;
  lastSync?: string;
}

export type DriveStatus = 'off' | 'signed-out' | 'idle' | 'syncing' | 'needs-login' | 'error';

export interface DriveState {
  status: DriveStatus;
  message?: string;
  email?: string;
  folder?: DriveFolder;
  lastSync?: string;
}

export interface StoredNotice extends SyncNotice {
  at: string;
}

function loadSettings(): DriveSettings {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
let settings: DriveSettings = {};
function saveSettings(patch: Partial<DriveSettings>) {
  settings = { ...settings, ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export const driveState = createStore<DriveState>({ status: 'off' });
function setState(status: DriveStatus, message?: string) {
  driveState.set({ status, message, email: settings.email, folder: settings.folder, lastSync: settings.lastSync });
}

export const syncNotices = createStore<StoredNotice[]>([]);
function loadNotices(): StoredNotice[] {
  try {
    const v = JSON.parse(localStorage.getItem(NOTICES_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function addNotices(list: SyncNotice[]) {
  if (!list.length) return;
  const at = new Date().toISOString();
  syncNotices.set((prev) => [...prev, ...list.map((n) => ({ ...n, at }))].slice(-20));
  localStorage.setItem(NOTICES_KEY, JSON.stringify(syncNotices.get()));
}
export function dismissNotice(index: number) {
  syncNotices.set((prev) => prev.filter((_, i) => i !== index));
  localStorage.setItem(NOTICES_KEY, JSON.stringify(syncNotices.get()));
}

function client(token: string) {
  return new DriveClient(() => token);
}

let running: Promise<void> | undefined;
let again = false;

async function run(token: string): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  let renewed = false;
  running = (async () => {
    do {
      again = false;
      const folder = settings.folder;
      if (!folder) return;
      setState('syncing');
      try {
        const api = client(token);
        // Ordner prüfen: Ein gelöschter oder nicht mehr freigegebener Ordner sähe sonst leer aus
        const info = await api.getFolder(folder.id);
        if (info.name !== folder.name) saveSettings({ folder: { ...folder, name: info.name } });
        const res = await syncFolder(api, await getRepo(), folder.id);
        saveSettings({ lastSync: new Date().toISOString(), lastFolderId: folder.id });
        addNotices(res.notices);
        await refreshRecipes();
        setState('idle');
        void syncProgress();
      } catch (e) {
        await refreshRecipes();
        if (e instanceof DriveAuthError) {
          await clearToken(token);
          const fresh = renewed ? undefined : await silentToken(settings.email);
          if (fresh) {
            // Android: Token war abgelaufen, mit dem neuen noch einmal
            renewed = true;
            token = fresh;
            again = true;
            continue;
          }
          setState('needs-login', 'Bitte erneut anmelden, um abzugleichen.');
        } else if (e instanceof DriveNotFoundError) {
          setState('error', `Der Ordner „${folder.name}“ ist nicht mehr erreichbar (gelöscht oder Freigabe entzogen). Bitte einen anderen Ordner wählen.`);
        } else if (e instanceof TypeError || !navigator.onLine) {
          setState('error', 'Keine Verbindung zu Google Drive. Die Rezepte auf diesem Gerät bleiben nutzbar.');
        } else {
          setState('error', e instanceof Error ? e.message : String(e));
        }
        return;
      }
    } while (again);
  })().finally(() => {
    running = undefined;
  });
  return running;
}

function setNeedsLogin() {
  setState('needs-login', unsyncedCount.get() ? 'Änderungen warten auf den Abgleich. Zum Abgleichen kurz anmelden.' : undefined);
}

/** Abgleich ohne Rückfrage, nur wenn ein gültiges Token vorliegt */
export function autoSync() {
  if (!isDriveConfigured() || !settings.folder) return;
  const token = currentToken();
  if (token && navigator.onLine) void run(token);
  else if (!token && isAndroidApp && navigator.onLine) {
    void silentToken(settings.email).then((t) => (t ? run(t) : setNeedsLogin()));
  } else if (!token && !isAndroidApp) setNeedsLogin();
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * Abgleich nach einem Tipp. Holt bei Bedarf ein neues Token; deshalb darf vor dem
 * Aufruf nichts abgewartet werden (sonst blockiert der Browser das Anmeldefenster).
 */
export async function syncNow(): Promise<void> {
  if (!settings.folder) return;
  const t = currentToken();
  const pending = t ? Promise.resolve(t) : requestToken(settings.email);
  try {
    await run(await pending);
  } catch (e) {
    setState('needs-login', e instanceof AuthCancelled ? undefined : errorText(e));
  }
}

/** Mit Google anmelden; beim ersten Mal den Ordner „Rezepte“ suchen oder anlegen */
export async function connect(): Promise<void> {
  const pending = requestToken(settings.email);
  try {
    const token = await pending;
    setState('syncing', 'Verbinde …');
    const api = client(token);
    const email = await api.userEmail();
    if (settings.email && email !== settings.email) saveSettings({ folder: undefined });
    progressSync = newProgressSync();
    saveSettings({ email });
    let folder = settings.folder;
    if (folder) {
      try {
        folder = await api.getFolder(folder.id);
      } catch {
        folder = undefined;
      }
    }
    folder ??= (await api.findFolderByName(DEFAULT_FOLDER_NAME)) ?? (await api.createFolder(DEFAULT_FOLDER_NAME));
    await selectFolder(folder, true, token);
  } catch (e) {
    setState(settings.folder ? 'needs-login' : 'signed-out', e instanceof AuthCancelled ? undefined : errorText(e));
  }
}

/**
 * Anderen Ordner verwenden. copyLocal = Rezepte dieses Geräts in den neuen Ordner übernehmen.
 * Ohne copyLocal werden nur bereits abgeglichene Rezepte vom Gerät entfernt;
 * nicht hochgeladene Änderungen werden immer übernommen.
 */
export async function selectFolder(folder: DriveFolder, copyLocal: boolean, token = currentToken()): Promise<void> {
  const repo = await getRepo();
  if (folder.id !== settings.lastFolderId) {
    for (const r of await repo.all()) {
      if (r.deleted) await repo.remove(r.id);
      else if (copyLocal || r.dirty || !r.fileId) await repo.put({ ...r, fileId: undefined, remoteModified: undefined, dirty: true });
      else await repo.remove(r.id);
    }
  }
  saveSettings({ folder });
  await refreshRecipes();
  if (token) await run(token);
  else setState('needs-login');
}

export function folderClient(): DriveClient | undefined {
  const t = currentToken();
  return t ? client(t) : undefined;
}

/** Holt ein Token (nach Tipp) und liefert einen Client für die Ordnerauswahl */
export async function folderClientInteractive(): Promise<DriveClient> {
  const t = currentToken();
  return client(t ?? (await requestToken(settings.email)));
}

export async function signOut() {
  await revokeToken(settings.email);
  saveSettings({ email: undefined, folder: undefined });
  setState('signed-out');
}

// ---- Kochfortschritt zwischen den eigenen Geräten ----

/** So oft wird bei offenem Rezept nachgesehen, ob ein anderes Gerät etwas geändert hat */
const PROGRESS_POLL_MS = 10_000;
/** Kontrolle nach dem Hochladen, falls ein anderes Gerät im selben Moment gespeichert hat */
const PROGRESS_VERIFY_MS = 5_000;

export const progressError = createStore<string | undefined>(undefined);

/** true, während abgeglichener Fortschritt übernommen wird (löst keinen neuen Abgleich aus) */
let applying = false;
function newProgressSync() {
  return new ProgressSync({
    read: () => ({ sessions: progress.get(), servings: servingsWithTime() }),
    apply: (next) => {
      applying = true;
      try {
        saveProgress(next.sessions);
        applyServings(next.servings);
      } finally {
        applying = false;
      }
    },
  });
}
let progressSync = newProgressSync();
let progressRunning = false;
let progressAgain = false;
let progressTimer: ReturnType<typeof setTimeout> | undefined;

function syncProgressIn(ms: number) {
  clearTimeout(progressTimer);
  progressTimer = setTimeout(() => {
    progressTimer = undefined;
    void syncProgress();
  }, ms);
}

/** Gleicht den Kochfortschritt still im Hintergrund ab. Ohne gültige Anmeldung passiert nichts. */
async function syncProgress(): Promise<void> {
  const status = driveState.get().status;
  if (!isDriveConfigured() || !settings.folder || !navigator.onLine || status === 'needs-login' || status === 'signed-out') return;
  if (progressRunning) {
    progressAgain = true;
    return;
  }
  progressRunning = true;
  const engine = progressSync;
  let renewed = false;
  try {
    do {
      progressAgain = false;
      const token = currentToken() ?? (await silentToken(settings.email));
      if (!token) return setNeedsLogin();
      try {
        const uploaded = await engine.sync(client(token).progressApi());
        progressError.set(undefined);
        if (uploaded) syncProgressIn(PROGRESS_VERIFY_MS);
      } catch (e) {
        if (e instanceof DriveAuthError) {
          await clearToken(token);
          if (!isAndroidApp || renewed) return setState('needs-login', 'Bitte erneut anmelden, um abzugleichen.');
          renewed = true;
          progressAgain = true;
        } else if (!(e instanceof TypeError)) {
          // TypeError = keine Verbindung: Der nächste Versuch kommt von selbst
          progressError.set(errorText(e));
        }
      }
    } while (progressAgain && engine === progressSync);
  } finally {
    progressRunning = false;
  }
}

let watchers = 0;
let poll: ReturnType<typeof setInterval> | undefined;
/** Solange ein Rezept offen ist, regelmäßig nach Änderungen anderer Geräte sehen. Liefert die Abmeldung. */
export function watchProgress(): () => void {
  if (++watchers === 1) {
    void syncProgress();
    poll = setInterval(() => {
      if (document.visibilityState === 'visible') void syncProgress();
    }, PROGRESS_POLL_MS);
  }
  return () => {
    if (--watchers === 0) clearInterval(poll);
  };
}

function initProgressSync() {
  const changed = () => {
    if (!applying) syncProgressIn(1500);
  };
  progress.subscribe(changed);
  servingsVersion.subscribe(changed);
  // Handy weggelegt: noch schnell hochladen, bevor der Browser die Seite anhält
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && progressTimer !== undefined) void syncProgress();
  });
}

export function initDriveSync() {
  if (!isDriveConfigured()) return setState('off');
  settings = loadSettings();
  syncNotices.set(loadNotices());
  preloadGis();
  if (!settings.folder) setState('signed-out');
  else {
    setState(currentToken() || isAndroidApp ? 'idle' : 'needs-login');
    autoSync();
  }
  initProgressSync();
  let timer: ReturnType<typeof setTimeout> | undefined;
  onLocalChange(() => {
    clearTimeout(timer);
    timer = setTimeout(autoSync, 1500);
  });
  window.addEventListener('online', autoSync);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') autoSync();
  });
}
