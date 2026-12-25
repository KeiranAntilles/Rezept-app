import { useEffect, useState } from 'preact/hooks';
import { useStore } from '../lib/store';
import { driveState, connect, syncNow, signOut, selectFolder, folderClient, folderClientInteractive, syncNotices, progressError } from '../lib/driveSync';
import type { DriveClient, DriveFolder } from '../lib/drive';
import { isDriveConfigured } from '../lib/googleAuth';
import { unsyncedCount, storagePersistent } from '../data/recipes';
import { SyncNoticeList } from './SyncStatus';

function lastSyncText(iso?: string): string {
  if (!iso) return 'noch nie';
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? `heute ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : d.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
}

export function DriveView() {
  const s = useStore(driveState);
  const pending = useStore(unsyncedCount);
  const persistent = useStore(storagePersistent);
  const notices = useStore(syncNotices);
  const progressProblem = useStore(progressError);
  const [picking, setPicking] = useState(false);

  if (!isDriveConfigured()) {
    return (
      <section class="card">
        <h1>Google Drive</h1>
        <p>Der Abgleich mit Google Drive ist noch nicht eingerichtet. Die Rezepte werden nur auf diesem Gerät gespeichert.</p>
        <p class="muted">Einrichtung: README, Abschnitt „Google Drive einrichten“.</p>
      </section>
    );
  }

  const busy = s.status === 'syncing';
  return (
    <section class="card">
      <h1>Google Drive</h1>
      {!persistent && (
        <p class="errors">Dieser Browser erlaubt keinen dauerhaften Speicher (privates Fenster?). Rezepte bleiben nur bis zum Schließen erhalten.</p>
      )}

      {s.status === 'signed-out' || !s.folder ? (
        <>
          <p>
            Melde dich mit deinem Google-Konto an. Die Rezepte werden dann im Drive-Ordner „Rezepte“ gespeichert und auf allen deinen Geräten
            abgeglichen. Gibt es den Ordner noch nicht, legt die App ihn an.
          </p>
          <p class="muted">
            Beim ersten Mal zeigt Google „Google hat diese App nicht überprüft“. Das ist bei dieser privaten App normal: auf „Erweitert“ und dann
            „Weiter zu Rezept-App“ tippen und den Zugriff auf Drive erlauben.
          </p>
          <div class="step-actions">
            <button class="btn primary" disabled={busy} onClick={() => void connect()}>{busy ? 'Verbinde …' : 'Mit Google anmelden'}</button>
          </div>
        </>
      ) : (
        <>
          <dl class="drive-facts">
            <dt>Konto</dt>
            <dd>{s.email || '–'}</dd>
            <dt>Ordner</dt>
            <dd>📁 {s.folder.name}{s.folder.owner ? ` (von ${s.folder.owner})` : ''}</dd>
            <dt>Zuletzt abgeglichen</dt>
            <dd>{lastSyncText(s.lastSync)}</dd>
            <dt>Offene Änderungen</dt>
            <dd>{pending ? `${pending} noch nicht in Drive` : 'keine'}</dd>
          </dl>
          {s.status === 'syncing' && <p>⏳ Gleiche ab …</p>}
          {s.status === 'needs-login' && (
            <p>Die Anmeldung ist abgelaufen (Google verlangt das regelmäßig). Ein Tipp auf „Jetzt abgleichen“ meldet dich wieder an.</p>
          )}
          {s.message && s.status !== 'syncing' && <p class={s.status === 'error' ? 'errors' : 'muted'} role="status">{s.message}</p>}
          {progressProblem && <p class="errors" role="status">Kochfortschritt: {progressProblem}</p>}
          <div class="step-actions">
            <button class="btn primary" disabled={busy} onClick={() => void syncNow()}>Jetzt abgleichen</button>
            <button class="btn" disabled={busy} onClick={() => setPicking(!picking)}>Anderen Ordner wählen</button>
          </div>
          {picking && <FolderPicker current={s.folder} onDone={() => setPicking(false)} />}
          <div class="step-actions">
            <button class="link-btn" onClick={() => void signOut()}>Abmelden</button>
          </div>
          <p class="muted">Die Rezepte bleiben nach dem Abmelden auf diesem Gerät.</p>
        </>
      )}

      {notices.length > 0 && (
        <>
          <h2>Hinweise</h2>
          <SyncNoticeList />
        </>
      )}

      <h2>So funktioniert der Abgleich</h2>
      <ul class="plain">
        <li>Jedes Rezept ist eine eigene Datei im Ordner. Auch .json-Dateien, die jemand direkt in den Ordner legt, erscheinen in der App.</li>
        <li>Abgeglichen wird beim Öffnen der App, nach jeder Änderung und mit „Jetzt abgleichen“. Ohne Internet bleiben alle Rezepte auf dem Gerät nutzbar.</li>
        <li>Wurde ein Rezept auf zwei Geräten geändert, gilt die neuere Fassung. Die andere bleibt als „… (Konflikt Datum)“ erhalten.</li>
        <li>Gelöschte Rezepte landen im Drive-Papierkorb und lassen sich dort 30 Tage lang wiederherstellen.</li>
        <li>Abgehakte Schritte, laufende Kochdurchgänge und Portionen gelten auf allen Geräten, die mit deinem Google-Konto angemeldet sind. Sie liegen in einer eigenen Datei außerhalb des Ordners. Wer den Ordner mitbenutzt, sieht sie nicht.</li>
        <li>Timer und Raumtemperatur bleiben auf dem jeweiligen Gerät.</li>
        <li>Für die Familie: Ordner in Google Drive freigeben (Bearbeiter). Die anderen wählen ihn dann hier unter „Anderen Ordner wählen“ → „Für mich freigegeben“.</li>
      </ul>
    </section>
  );
}

type Place = { id: string; name: string } | 'shared';

function FolderPicker({ current, onDone }: { current: DriveFolder; onDone: () => void }) {
  const [api, setApi] = useState<DriveClient | undefined>(folderClient);
  const [path, setPath] = useState<Place[]>([{ id: 'root', name: 'Meine Ablage' }]);
  const [folders, setFolders] = useState<DriveFolder[] | undefined>();
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState<DriveFolder | undefined>();
  const here = path[path.length - 1];

  useEffect(() => {
    if (!api) return;
    setFolders(undefined);
    setError('');
    (here === 'shared' ? api.listSharedFolders() : api.listFolders(here.id))
      .then(setFolders)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [api, here]);

  if (!api) {
    return (
      <div class="folder-picker">
        <p>Für die Ordnerauswahl kurz bei Google anmelden.</p>
        <button class="btn" onClick={() => folderClientInteractive().then(setApi).catch((e) => setError(String(e?.message ?? e)))}>Anmelden</button>
        {error && <p class="errors">{error}</p>}
      </div>
    );
  }

  if (chosen) {
    return (
      <div class="folder-picker">
        <p>Ordner „{chosen.name}“ verwenden. Sollen die Rezepte von diesem Gerät dort ebenfalls gespeichert werden?</p>
        <div class="step-actions">
          <button class="btn primary" onClick={() => { void selectFolder(chosen, true); onDone(); }}>Ja, mitnehmen</button>
          <button class="btn" onClick={() => { void selectFolder(chosen, false); onDone(); }}>Nein, nur die Rezepte aus dem Ordner</button>
          <button class="link-btn" onClick={() => setChosen(undefined)}>Zurück</button>
        </div>
        <p class="muted">Bei „Nein“ verschwinden die bisherigen Rezepte nur von diesem Gerät; im alten Ordner bleiben sie erhalten. Noch nicht abgeglichene Änderungen werden immer mitgenommen.</p>
      </div>
    );
  }

  const label = (p: Place) => (p === 'shared' ? 'Für mich freigegeben' : p.name);
  return (
    <div class="folder-picker">
      <div class="chip-row" role="tablist">
        <button class={`chip-btn ${path[0] !== 'shared' ? 'primary' : ''}`} onClick={() => setPath([{ id: 'root', name: 'Meine Ablage' }])}>Meine Ablage</button>
        <button class={`chip-btn ${path[0] === 'shared' ? 'primary' : ''}`} onClick={() => setPath(['shared'])}>Für mich freigegeben</button>
      </div>
      <p class="crumbs">
        {path.map((p, i) => (
          <span key={i}>
            {i > 0 && ' › '}
            {i < path.length - 1 ? <button class="link-btn" onClick={() => setPath(path.slice(0, i + 1))}>{label(p)}</button> : <strong>{label(p)}</strong>}
          </span>
        ))}
      </p>
      {here !== 'shared' && here.id !== 'root' && (
        <button class="btn primary" onClick={() => setChosen({ id: here.id, name: here.name })} disabled={here.id === current.id}>
          {here.id === current.id ? 'Wird schon verwendet' : `„${here.name}“ verwenden`}
        </button>
      )}
      {error && <p class="errors">{error}</p>}
      {!folders && !error && <p class="muted">Lade Ordner …</p>}
      {folders && folders.length === 0 && <p class="muted">Keine Unterordner.</p>}
      {folders && folders.length > 0 && (
        <ul class="folder-list">
          {folders.map((f) => (
            <li key={f.id}>
              <button class="folder-item" onClick={() => setPath([...path, { id: f.id, name: f.name }])}>
                📁 {f.name}{f.owner ? <span class="muted"> · {f.owner}</span> : null}
              </button>
              <button class="chip-btn" onClick={() => setChosen(f)} disabled={f.id === current.id}>{f.id === current.id ? 'aktuell' : 'Verwenden'}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
