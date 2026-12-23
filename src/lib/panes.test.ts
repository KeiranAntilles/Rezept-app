import { describe, expect, it } from 'vitest';
import { EMPTY_PANE, MAX_PANES, paneKeys, panesForSessions, replacePane, type Pane } from './panes';
import { href, parseHash } from './router';

const session = (recipeId: string, n = 1) => ({ key: n > 1 ? `${recipeId}~${n}` : recipeId, recipeId, n });

describe('Nebeneinander', () => {
  it('Adresse und Spalten passen in beide Richtungen zusammen', () => {
    const panes: Pane[] = [
      { view: 'recipe', id: 'krapfen' },
      { view: 'cook', id: 'krapfen', n: 2 },
      { view: 'cook', id: 'a:b/ü', n: 1 },
      EMPTY_PANE,
    ];
    expect(parseHash(href.split(panes))).toEqual({ name: 'split', panes });
  });

  it('ohne Angabe zwei leere Spalten, höchstens vier', () => {
    expect(parseHash('#/nebeneinander')).toEqual({ name: 'split', panes: [EMPTY_PANE, EMPTY_PANE] });
    const r = parseHash('#/nebeneinander/a/b/c/d/e');
    expect(r.name === 'split' && r.panes.length).toBe(MAX_PANES);
  });

  it('laufende Durchgänge: der aktuelle ist immer dabei', () => {
    const list = ['a', 'b', 'c', 'd', 'e'].map((id) => session(id));
    expect(panesForSessions(list).map((p) => p.view === 'cook' && p.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(panesForSessions(list, 'e').map((p) => p.view === 'cook' && p.id)).toEqual(['e', 'a', 'b', 'c']);
    expect(panesForSessions([session('a'), session('a', 2)], 'a~2')).toEqual([
      { view: 'cook', id: 'a', n: 1 },
      { view: 'cook', id: 'a', n: 2 },
    ]);
  });

  it('ersetzt nur die gewünschte Spalte und vergibt eindeutige Schlüssel', () => {
    const panes = replacePane([EMPTY_PANE, EMPTY_PANE, EMPTY_PANE], 1, { view: 'recipe', id: 'x' });
    expect(panes[1]).toEqual({ view: 'recipe', id: 'x' });
    expect(new Set(paneKeys(panes)).size).toBe(3);
  });
});
