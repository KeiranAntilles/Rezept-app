import { afterEach, describe, expect, it, vi } from 'vitest';
import { DriveClient, DriveAuthError, DriveNotFoundError, escapeQ, isRecipeFileName } from './drive';

function mockFetch(handler: (url: string, init: RequestInit) => { status?: number; body?: unknown }) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const r = handler(url, init);
    const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? {});
    return new Response(body, { status: r.status ?? 200 });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('DriveClient', () => {
  const api = new DriveClient(() => 'TOKEN');

  it('listet nur .json-Dateien, mit Token und allen Seiten', async () => {
    const calls = mockFetch((url) =>
      url.includes('pageToken=p2')
        ? { body: { files: [{ id: '3', name: 'c.JSON', modifiedTime: 't3' }] } }
        : { body: { nextPageToken: 'p2', files: [{ id: '1', name: 'a.json', modifiedTime: 't1' }, { id: '2', name: 'b.txt', modifiedTime: 't2' }] } },
    );
    const files = await api.listFiles("Ord'ner");
    expect(files.map((f) => f.id)).toEqual(['1', '3']);
    expect(calls).toHaveLength(2);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer TOKEN');
    expect(decodeURIComponent(calls[0].url)).toContain("'Ord\\'ner' in parents");
    expect(calls[0].url).toContain('supportsAllDrives=true');
    expect(calls[0].url).toContain('includeItemsFromAllDrives=true');
  });

  it('legt Dateien als multipart im Ordner an', async () => {
    const calls = mockFetch(() => ({ body: { id: 'n', name: 'x.json', modifiedTime: 't' } }));
    const f = await api.create('F', 'x.json', '{"a":1}');
    expect(f.id).toBe('n');
    expect(calls[0].url).toContain('/upload/drive/v3/files?uploadType=multipart');
    const body = String(calls[0].init.body);
    expect(body).toContain('"parents":["F"]');
    expect(body).toContain('{"a":1}');
  });

  it('Papierkorb statt endgültig löschen', async () => {
    const calls = mockFetch(() => ({ body: {} }));
    await api.trash('abc');
    expect(calls[0].init.method).toBe('PATCH');
    expect(calls[0].init.body).toBe('{"trashed":true}');
  });

  it('meldet abgelaufene Anmeldung und fehlende Ordner', async () => {
    mockFetch(() => ({ status: 401 }));
    await expect(api.download('x')).rejects.toBeInstanceOf(DriveAuthError);
    mockFetch(() => ({ status: 404 }));
    await expect(api.getFolder('x')).rejects.toBeInstanceOf(DriveNotFoundError);
    mockFetch(() => ({ body: { id: 'x', name: 'R', trashed: true, mimeType: 'application/vnd.google-apps.folder' } }));
    await expect(api.getFolder('x')).rejects.toBeInstanceOf(DriveNotFoundError);
  });

  it('Hilfsfunktionen', () => {
    expect(escapeQ("a'b\\c")).toBe("a\\'b\\\\c");
    expect(isRecipeFileName('x.json')).toBe(true);
    expect(isRecipeFileName('x', 'application/json')).toBe(true);
    expect(isRecipeFileName('x.txt')).toBe(false);
  });
});
