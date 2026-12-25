import { describe, expect, it } from 'vitest';
import * as P from './progress';
import { ProgressSync, mergeServings, parseState, serializeState, type ProgressApi, type ProgressFile, type ProgressState } from './progressSync';
import { canonical } from './sync';

const t0 = 1_800_000_000_000;
const ids = ['s1', 's2', 's3', 's4'];

describe('Fortschritt zusammenführen', () => {
  it('behält Haken beider Geräte', () => {
    const a = P.toggleDone(P.empty(t0), 's1', t0 + 1);
    const b = P.toggleDone(P.empty(t0), 's2', t0 + 2);
    expect(P.mergeProgress(a, b).done).toEqual(['s1', 's2']);
  });

  it('beim selben Schritt gilt der letzte Tipp', () => {
    const both = P.toggleDone(P.empty(t0), 's1', t0 + 1);
    const off = P.toggleDone(both, 's1', t0 + 5);
    expect(P.mergeProgress(both, off).done).toEqual([]);
    expect(P.mergeProgress(P.toggleDone(off, 's1', t0 + 9), off).done).toEqual(['s1']);
  });

  it('ein Tipp gilt auch, wenn die andere Uhr vorgeht', () => {
    const ahead = P.toggleDone(P.empty(t0), 's1', t0 + 60_000);
    const here = P.toggleDone(P.mergeProgress(P.empty(t0), ahead), 's1', t0 + 10);
    expect(P.mergeProgress(ahead, here).done).toEqual([]);
  });

  it('übernimmt Haken aus älteren App-Fassungen', () => {
    const old = { done: ['s1', 's2'], current: 2, updatedAt: t0 };
    expect(P.mergeProgress(old, P.toggleDone(P.empty(t0), 's3', t0 + 1)).done).toEqual(['s1', 's2', 's3']);
    expect(P.mergeProgress(old, old).current).toBe(2);
  });

  it('das Öffnen auf einem veralteten Gerät ändert die Stelle nicht', () => {
    const cooking = P.goTo(P.empty(t0), 3, 4, t0 + 10);
    const stale = P.jumpTo({ ...P.empty(t0), startedAt: t0 + 100 }, 1);
    expect(P.mergeProgress(stale, cooking).current).toBe(3);
  });

  it('nach Fertigstellung gilt ein neuer Durchgang des anderen Geräts', () => {
    let done = { ...P.empty(t0), startedAt: t0 };
    for (const [i, id] of ids.entries()) done = P.toggleDone(done, id, t0 + 1 + i) as typeof done;
    const finished = { ...done, finishedAt: t0 + 4 };
    const fresh = P.toggleDone({ ...P.empty(t0 + 100), startedAt: t0 + 100 }, 's1', t0 + 110);
    const m = P.mergeProgress(finished, fresh);
    expect(m).toMatchObject({ done: ['s1'], startedAt: t0 + 100 });
    expect(m.finishedAt).toBeUndefined();
    for (const old of [finished, fresh]) expect(canonical(P.mergeProgress(m, old))).toBe(canonical(m));
  });

  it('Beenden löscht den Durchgang auch auf dem anderen Gerät, spätere Haken zählen neu', () => {
    const running = P.toggleDone({ ...P.empty(t0), startedAt: t0 }, 's1', t0 + 1);
    const ended = { ...P.empty(t0 + 50), since: t0 + 50 };
    const m = P.mergeProgress(running, ended);
    expect(P.isRunning(m, ids)).toBe(false);
    expect(P.toggleDone(m, 's2', t0 + 60).done).toEqual(['s2']);
  });

  it('ist unabhängig von Reihenfolge und Wiederholung', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const random = () => {
      let p: P.RecipeProgress = P.empty(t0);
      for (let i = 0; i < 8; i++) {
        const t = t0 + rnd(40);
        const k = rnd(6);
        if (k < 3) p = P.toggleDone(p, ids[rnd(4)], t);
        else if (k === 3) p = P.goTo(p, rnd(4), 4, t);
        else if (k === 4) p = { ...p, startedAt: t };
        else p = { ...P.empty(t), since: t };
      }
      return p;
    };
    for (let i = 0; i < 500; i++) {
      const [a, b, c] = [random(), random(), random()];
      const ab = P.mergeProgress(a, b);
      expect(canonical(P.mergeProgress(b, a))).toBe(canonical(ab));
      expect(canonical(P.mergeProgress(ab, ab))).toBe(canonical(ab));
      expect(canonical(P.mergeProgress(ab, b))).toBe(canonical(ab));
      expect(canonical(P.mergeProgress(ab, c))).toBe(canonical(P.mergeProgress(a, P.mergeProgress(b, c))));
    }
  });

  it('Speichern und Laden ändert nichts', () => {
    const map = P.mergeMaps({ k: P.goTo(P.toggleDone(P.empty(t0), 's1', t0 + 1), 2, 4, t0 + 2) }, {}, t0);
    expect(P.deserialize(P.serialize(map), t0)).toEqual(map);
  });

  it('Portionen: die letzte Änderung gilt', () => {
    expect(mergeServings({ k: { v: 4, t: 1 } }, { k: { v: 8, t: 2 }, b: { v: 1, t: 1 } })).toEqual({ k: { v: 8, t: 2 }, b: { v: 1, t: 1 } });
  });
});

/** Nachgebautes Drive für die Fortschrittsdatei */
class FakeDrive implements ProgressApi {
  files: (ProgressFile & { content: string })[] = [];
  downloads = 0;
  updates = 0;
  hideFromSearch = false;
  private n = 0;
  private stamp() {
    return new Date(t0 + ++this.n * 1000).toISOString();
  }
  find = async () => (this.hideFromSearch ? [] : this.files.filter((f) => !f.trashed).map((f) => ({ ...f })));
  info = async (id: string) => this.files.filter((f) => f.id === id && !f.trashed).map((f) => ({ ...f }))[0];
  download = async (id: string) => {
    this.downloads++;
    return this.files.find((f) => f.id === id)!.content;
  };
  create = async (content: string) => {
    const at = this.stamp();
    const f = { id: `f${this.n}`, createdTime: at, modifiedTime: at, content };
    this.files.push(f);
    return f;
  };
  update = async (id: string, content: string) => {
    this.updates++;
    const f = this.files.find((x) => x.id === id)!;
    Object.assign(f, { content, modifiedTime: this.stamp() });
    return { ...f };
  };
  trash = async (id: string) => {
    this.files.find((f) => f.id === id)!.trashed = true;
  };
}

function device() {
  const d = {
    state: { sessions: {}, servings: {} } as ProgressState,
    sync: undefined as unknown as ProgressSync,
    tick(step: string, t: number) {
      d.state = { ...d.state, sessions: { ...d.state.sessions, k: P.toggleDone(d.state.sessions.k ?? P.empty(t), step, t) } };
    },
    done: () => d.state.sessions.k?.done ?? [],
  };
  d.sync = new ProgressSync({ read: () => d.state, apply: (s) => (d.state = s) }, () => t0 + 1000);
  return d;
}

describe('Abgleich über Drive', () => {
  it('bringt Haken auf das andere Gerät und bleibt danach ruhig', async () => {
    const [drive, a, b] = [new FakeDrive(), device(), device()];
    a.tick('s1', t0);
    await a.sync.sync(drive);
    await b.sync.sync(drive);
    expect(b.done()).toEqual(['s1']);
    b.tick('s2', t0 + 5);
    expect(await b.sync.sync(drive)).toBe(true);
    await a.sync.sync(drive);
    expect(a.done()).toEqual(['s1', 's2']);
    const { downloads, updates } = drive;
    for (const d of [a, b, a, b]) expect(await d.sync.sync(drive)).toBe(false);
    expect([drive.downloads, drive.updates]).toEqual([downloads, updates]);
  });

  it('trägt überschriebene Änderungen nach', async () => {
    const [drive, a, b] = [new FakeDrive(), device(), device()];
    await a.sync.sync(drive);
    await b.sync.sync(drive);
    a.tick('s1', t0);
    b.tick('s2', t0 + 1);
    await Promise.all([a.sync.sync(drive), b.sync.sync(drive)]);
    for (const d of [a, b, a, b]) await d.sync.sync(drive);
    expect(a.done()).toEqual(['s1', 's2']);
    expect(b.done()).toEqual(['s1', 's2']);
  });

  it('führt doppelt angelegte Dateien zusammen', async () => {
    const [drive, a, b] = [new FakeDrive(), device(), device()];
    a.tick('s1', t0);
    b.tick('s2', t0 + 1);
    await Promise.all([a.sync.sync(drive), b.sync.sync(drive)]);
    expect(drive.files).toHaveLength(2);
    for (const d of [b, a, b]) await d.sync.sync(drive);
    expect(drive.files.filter((f) => !f.trashed)).toHaveLength(1);
    expect(a.done()).toEqual(['s1', 's2']);
    expect(b.done()).toEqual(['s1', 's2']);
  });

  it('legt keine zweite Datei an, wenn die Suche sie noch nicht kennt', async () => {
    const [drive, a] = [new FakeDrive(), device()];
    drive.hideFromSearch = true;
    await a.sync.sync(drive);
    a.tick('s1', t0);
    await a.sync.sync(drive);
    expect(drive.files).toHaveLength(1);
  });

  it('legt eine gelöschte Datei neu an', async () => {
    const [drive, a] = [new FakeDrive(), device()];
    a.tick('s1', t0);
    await a.sync.sync(drive);
    await drive.trash(drive.files[0].id);
    await a.sync.sync(drive);
    expect(drive.files.filter((f) => !f.trashed)).toHaveLength(1);
  });

  it('verliert keinen Tipp, der während des Ladens kommt', async () => {
    const [drive, a, b] = [new FakeDrive(), device(), device()];
    b.tick('s1', t0);
    await b.sync.sync(drive);
    const load = drive.download;
    drive.download = async (id) => {
      const text = await load(id);
      a.tick('s3', t0 + 9);
      return text;
    };
    await a.sync.sync(drive);
    expect(a.done()).toEqual(['s1', 's3']);
  });

  it('übersteht kaputte Dateien, überschreibt aber keine neuere Fassung', () => {
    expect(parseState('kaputt', t0)).toEqual({ sessions: {}, servings: {} });
    expect(() => parseState('{"v":2}', t0)).toThrow(/neueren Fassung/);
    const s: ProgressState = { sessions: {}, servings: { k: { v: 3, t: 1 } } };
    expect(parseState(serializeState(s), t0)).toEqual(s);
  });
});
