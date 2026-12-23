/**
 * Ansicht „Nebeneinander“: Bis zu vier Spalten mit je einem Rezept oder Kochdurchgang.
 * Der Zustand steht komplett in der Adresse, übersteht also Neuladen und „Zurück“.
 */
export type Pane =
  | { view: 'recipe'; id: string }
  | { view: 'cook'; id: string; n: number }
  /** noch kein Rezept gewählt */
  | { view: 'empty' };

export const MAX_PANES = 4;
export const EMPTY_PANE: Pane = { view: 'empty' };

/** Adressteil einer Spalte: „krapfen“, „krapfen:2“ (Kochmodus, Durchgang 2) oder „:“ (leer). */
export function paneToken(p: Pane): string {
  if (p.view === 'empty') return ':';
  // encodeURIComponent maskiert „:“, der Trenner kann also nicht in der ID vorkommen
  return encodeURIComponent(p.id) + (p.view === 'cook' ? `:${p.n}` : '');
}

export function parsePane(token: string): Pane {
  const [rawId, n] = token.split(':');
  if (!rawId) return EMPTY_PANE;
  const id = decodeURIComponent(rawId);
  if (n === undefined) return { view: 'recipe', id };
  return { view: 'cook', id, n: Number.isInteger(Number(n)) && Number(n) > 1 ? Number(n) : 1 };
}

export function replacePane(panes: Pane[], index: number, next: Pane): Pane[] {
  return panes.map((p, i) => (i === index ? next : p));
}

/** Laufende Kochdurchgänge als Spalten; `current` kommt auf jeden Fall mit, auch bei mehr als vier. */
export function panesForSessions(sessions: { key: string; recipeId: string; n: number }[], current?: string): Pane[] {
  let shown = sessions.slice(0, MAX_PANES);
  const cur = sessions.find((s) => s.key === current);
  if (cur && !shown.includes(cur)) shown = [cur, ...shown.slice(0, MAX_PANES - 1)];
  return shown.map((s) => ({ view: 'cook', id: s.recipeId, n: s.n }));
}

/** Stabile Schlüssel, damit beim Schließen einer Spalte die anderen ihren Zustand behalten. */
export function paneKeys(panes: Pane[]): string[] {
  const seen = new Map<string, number>();
  return panes.map((p) => {
    const token = paneToken(p);
    const count = seen.get(token) ?? 0;
    seen.set(token, count + 1);
    return `${token}#${count}`;
  });
}
