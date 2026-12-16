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
