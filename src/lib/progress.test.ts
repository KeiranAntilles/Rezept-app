import { describe, expect, it } from 'vitest';
import * as P from './progress';
import { detectSwipe } from './swipe';

const t0 = 1_800_000_000_000;
const ids = ['s1', 's2', 's3', 's4'];

describe('Abhaken', () => {
  it('hakt Schritte ab und wieder auf', () => {
    let p = P.empty(t0);
    p = P.toggleDone(p, 's2', t0 + 1);
    expect(p.done).toEqual(['s2']);
    p = P.toggleDone(p, 's2', t0 + 2);
    expect(p.done).toEqual([]);
  });
  it('setDone ist idempotent', () => {
    const p = P.setDone(P.empty(t0), 's1', true, t0);
    expect(P.setDone(p, 's1', true, t0 + 5)).toBe(p);
  });
  it('findet den nächsten offenen Schritt, auch rückwärts', () => {
    expect(P.nextOpenIndex(ids, ['s1', 's2'])).toBe(2);
    expect(P.nextOpenIndex(ids, ['s3', 's4'], 2)).toBe(0);
    expect(P.nextOpenIndex(ids, ids)).toBe(3);
  });
  it('begrenzt den aktuellen Schritt', () => {
    expect(P.goTo(P.empty(t0), 10, 4, t0).current).toBe(3);
    expect(P.goTo(P.empty(t0), -2, 4, t0).current).toBe(0);
  });
});

describe('Wiederherstellung', () => {
  it('übersteht Speichern und Laden', () => {
    const map = { krapfen: { done: ['s1', 's2'], current: 2, updatedAt: t0 } };
    expect(P.deserialize(P.serialize(map), t0 + 3600_000)).toEqual(map);
  });
  it('verwirft alten Fortschritt', () => {
    const map = { krapfen: { done: ['s1'], current: 1, updatedAt: t0 } };
    expect(P.deserialize(P.serialize(map), t0 + P.STALE_AFTER_MS + 1)).toEqual({});
  });
  it('übersteht kaputte Daten', () => {
    expect(P.deserialize('nix', t0)).toEqual({});
    expect(P.deserialize(JSON.stringify({ recipes: { a: { done: 'x' } } }), t0)).toEqual({});
  });
  it('passt sich an ein geändertes Rezept an', () => {
    const p = { done: ['s1', 'alt'], current: 9, updatedAt: t0 };
    expect(P.reconcile(p, ids)).toEqual({ done: ['s1'], current: 3, updatedAt: t0 });
  });
});

describe('Wischen', () => {
  it('erkennt Wischen nach links als weiter', () => expect(detectSwipe(-120, 10, 200)).toBe('next'));
  it('erkennt Wischen nach rechts als zurück', () => expect(detectSwipe(150, -20, 300)).toBe('prev'));
  it('ignoriert senkrechtes Scrollen, kurze und langsame Gesten', () => {
    expect(detectSwipe(-80, 120, 200)).toBeNull();
    expect(detectSwipe(-30, 0, 100)).toBeNull();
    expect(detectSwipe(-200, 0, 1500)).toBeNull();
  });
});

describe('Kochdurchgänge', () => {
  it('Schlüssel: Durchgang 1 = Rezept-ID, weitere mit ~n', () => {
    expect(P.sessionKey('krapfen')).toBe('krapfen');
    expect(P.sessionKey('krapfen', 2)).toBe('krapfen~2');
    expect(P.parseSessionKey('krapfen~3')).toEqual({ recipeId: 'krapfen', n: 3 });
    expect(P.parseSessionKey('krapfen')).toEqual({ recipeId: 'krapfen', n: 1 });
    expect(P.parseSessionKey('a~b')).toEqual({ recipeId: 'a~b', n: 1 });
  });

  it('läuft, wenn begonnen und nicht fertig', () => {
    expect(P.isRunning(P.empty(t0), ids)).toBe(false);
    expect(P.isRunning({ ...P.empty(t0), startedAt: t0 }, ids)).toBe(true);
    expect(P.isRunning({ ...P.empty(t0), done: ['s1'] }, ids)).toBe(true);
    expect(P.isRunning({ ...P.empty(t0), startedAt: t0, done: ids }, ids)).toBe(false);
  });

  it('vergibt die kleinste freie Nummer', () => {
    const run = { ...P.empty(t0), startedAt: t0 };
    expect(P.nextSessionNumber({}, 'k', ids)).toBe(1);
    expect(P.nextSessionNumber({ k: run }, 'k', ids)).toBe(2);
    expect(P.nextSessionNumber({ k: run, 'k~2': run }, 'k', ids)).toBe(3);
    expect(P.nextSessionNumber({ 'k~2': run }, 'k', ids)).toBe(1);
    expect(P.nextSessionNumber({ k: { ...run, done: ids }, other: run }, 'k', ids)).toBe(1);
  });

  it('listet laufende Durchgänge mehrerer Rezepte, in Startreihenfolge', () => {
    const map: P.ProgressMap = {
      'k~2': { ...P.empty(t0), startedAt: t0 + 10 },
      k: { ...P.empty(t0), startedAt: t0 },
      brot: { ...P.empty(t0), done: ['b1'], updatedAt: t0 + 5 },
      weg: { ...P.empty(t0), startedAt: t0 },
      fertig: { ...P.empty(t0), startedAt: t0, done: ['f1'] },
    };
    const steps: Record<string, string[]> = { k: ids, brot: ['b1', 'b2'], fertig: ['f1'] };
    const list = P.runningSessions(map, (id) => steps[id]);
    expect(list.map((s) => s.key)).toEqual(['k', 'brot', 'k~2']);
    expect(list[2]).toMatchObject({ recipeId: 'k', n: 2 });
  });

  it('behält Startzeit und Portionen beim Speichern', () => {
    const map = { 'k~2': { ...P.empty(t0), startedAt: t0, servings: 7 } };
    expect(P.deserialize(P.serialize(map), t0 + 1)).toEqual(map);
  });
});
