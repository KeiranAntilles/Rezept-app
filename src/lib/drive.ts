/**
 * Schlanker Zugriff auf die Google-Drive-REST-API (v3) mit einem Zugriffstoken.
 * Freigegebene Ordner und geteilte Ablagen werden mit unterstützt.
 */
import type { ProgressApi, ProgressFile } from './progressSync';
import type { DriveApi, RemoteFile } from './sync';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const FILE_FIELDS = 'id,name,modifiedTime';
const ALL = 'supportsAllDrives=true';
/** Kennzeichen der Fortschrittsdatei; so wird sie auch nach Umbenennen oder Verschieben gefunden */
const PROGRESS_KEY = 'rezepteApp';
const PROGRESS_VALUE = 'kochfortschritt';
export const PROGRESS_FILE_NAME = 'Rezepte-App Kochfortschritt.json';

export class DriveAuthError extends Error {}
export class DriveNotFoundError extends Error {}

export interface DriveFolder {
  id: string;
  name: string;
  /** Name der Person, der der Ordner gehört (bei freigegebenen Ordnern) */
  owner?: string;
}

export function escapeQ(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function isRecipeFileName(name: string, mimeType?: string): boolean {
  return /\.json$/i.test(name) || mimeType === 'application/json';
}

export class DriveClient implements DriveApi {
  constructor(private token: () => string) {}

  private async call(url: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${this.token()}`, ...(init.headers ?? {}) },
    });
    if (res.status === 401) throw new DriveAuthError('Anmeldung abgelaufen');
    if (res.status === 404) throw new DriveNotFoundError('Nicht gefunden');
    if (!res.ok) {
      let msg = `${res.status}`;
      try {
        msg = (await res.json())?.error?.message ?? msg;
      } catch {
        /* ignorieren */
      }
      if (res.status === 403 && /insufficient|scope/i.test(msg)) throw new DriveAuthError(msg);
      throw new Error(`Google Drive: ${msg}`);
    }
    return res;
  }

  private async query<T>(q: string, fields: string, extra = ''): Promise<T[]> {
    const out: T[] = [];
    let pageToken = '';
    do {
      const url =
        `${API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(`nextPageToken,files(${fields})`)}` +
        `&pageSize=1000&${ALL}&includeItemsFromAllDrives=true${extra}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
      const data = await (await this.call(url)).json();
      out.push(...(data.files ?? []));
      pageToken = data.nextPageToken ?? '';
    } while (pageToken);
    return out;
  }

  async listFiles(folderId: string): Promise<RemoteFile[]> {
    const files = await this.query<RemoteFile & { mimeType?: string }>(
      `'${escapeQ(folderId)}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`,
      'id,name,modifiedTime,mimeType',
    );
    return files.filter((f) => isRecipeFileName(f.name, f.mimeType)).map(({ id, name, modifiedTime }) => ({ id, name, modifiedTime }));
  }

  async download(fileId: string): Promise<string> {
    return (await this.call(`${API}/files/${encodeURIComponent(fileId)}?alt=media&${ALL}`)).text();
  }

  async create(folderId: string, name: string, content: string, properties?: Record<string, string>): Promise<RemoteFile> {
    const boundary = 'rezept' + Math.random().toString(36).slice(2);
    const meta = { name, parents: [folderId], mimeType: 'application/json', properties };
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
    const res = await this.call(`${UPLOAD}/files?uploadType=multipart&${ALL}&fields=${FILE_FIELDS}`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
    return res.json();
  }

  async update(fileId: string, content: string): Promise<RemoteFile> {
    const res = await this.call(`${UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media&${ALL}&fields=${FILE_FIELDS}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: content,
    });
    return res.json();
  }

  async trash(fileId: string): Promise<void> {
    await this.call(`${API}/files/${encodeURIComponent(fileId)}?${ALL}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    });
  }

  // ---- Kochfortschritt (eine Datei je Google-Konto, außerhalb des evtl. geteilten Rezeptordners) ----

  progressApi(): ProgressApi {
    const fields = 'id,createdTime,modifiedTime,trashed';
    return {
      find: () =>
        this.query<ProgressFile>(
          `properties has { key='${PROGRESS_KEY}' and value='${PROGRESS_VALUE}' } and trashed = false and 'me' in owners`,
          fields,
        ),
      info: async (id) => {
        try {
          const f: ProgressFile = await (await this.call(`${API}/files/${encodeURIComponent(id)}?fields=${fields}`)).json();
          return f.trashed ? undefined : f;
        } catch (e) {
          if (e instanceof DriveNotFoundError) return undefined;
          throw e;
        }
      },
      download: (id) => this.download(id),
      create: (content) => this.create('root', PROGRESS_FILE_NAME, content, { [PROGRESS_KEY]: PROGRESS_VALUE }),
      update: (id, content) => this.update(id, content),
      trash: (id) => this.trash(id),
    };
  }

  // ---- Ordner ----

  async userEmail(): Promise<string> {
    const data = await (await this.call(`${API}/about?fields=user(emailAddress)`)).json();
    return data?.user?.emailAddress ?? '';
  }

  async getFolder(id: string): Promise<DriveFolder> {
    const f = await (await this.call(`${API}/files/${encodeURIComponent(id)}?${ALL}&fields=id,name,trashed,mimeType`)).json();
    if (f.trashed || f.mimeType !== FOLDER_MIME) throw new DriveNotFoundError('Ordner nicht gefunden');
    return { id: f.id, name: f.name };
  }

  /** Unterordner eines Ordners; 'root' = Meine Ablage */
  async listFolders(parentId: string): Promise<DriveFolder[]> {
    const list = await this.query<{ id: string; name: string }>(
      `'${escapeQ(parentId)}' in parents and trashed = false and mimeType = '${FOLDER_MIME}'`,
      'id,name',
      '&orderBy=name',
    );
    return list.map((f) => ({ id: f.id, name: f.name }));
  }

  /** Ordner, die andere für mich freigegeben haben */
  async listSharedFolders(): Promise<DriveFolder[]> {
    const list = await this.query<{ id: string; name: string; owners?: { displayName?: string }[] }>(
      `sharedWithMe = true and trashed = false and mimeType = '${FOLDER_MIME}'`,
      'id,name,owners(displayName)',
      '&orderBy=name',
    );
    return list.map((f) => ({ id: f.id, name: f.name, owner: f.owners?.[0]?.displayName }));
  }

  async findFolderByName(name: string): Promise<DriveFolder | undefined> {
    const mine = await this.query<{ id: string; name: string }>(
      `'root' in parents and name = '${escapeQ(name)}' and trashed = false and mimeType = '${FOLDER_MIME}'`,
      'id,name',
    );
    if (mine[0]) return mine[0];
    const shared = (await this.listSharedFolders()).filter((f) => f.name === name);
    return shared.length === 1 ? shared[0] : undefined;
  }

  async createFolder(name: string, parentId = 'root'): Promise<DriveFolder> {
    const res = await this.call(`${API}/files?${ALL}&fields=id,name`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
    });
    return res.json();
  }
}
