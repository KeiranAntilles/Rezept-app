import { createStore } from './store';
import { EMPTY_PANE, MAX_PANES, paneToken, parsePane, type Pane } from './panes';

export type Route =
  | { name: 'list' }
  | { name: 'recipe'; id: string }
  | { name: 'schedule'; id: string }
  | { name: 'cook'; id: string; n: number }
  | { name: 'split'; panes: Pane[] }
  | { name: 'import' }
  | { name: 'info' }
  | { name: 'drive' };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (raw[0] === 'nebeneinander') {
    const panes = raw.slice(1, 1 + MAX_PANES).map(parsePane);
    return { name: 'split', panes: panes.length ? panes : [EMPTY_PANE, EMPTY_PANE] };
  }
  const parts = raw.map(decodeURIComponent);
  if (parts[0] === 'rezept' && parts[1] && parts[2] === 'kochen') {
    const n = Number(parts[3]);
    return { name: 'cook', id: parts[1], n: Number.isInteger(n) && n > 1 ? n : 1 };
  }
  if (parts[0] === 'rezept' && parts[1] && parts[2] === 'zeitplan') return { name: 'schedule', id: parts[1] };
  if (parts[0] === 'rezept' && parts[1]) return { name: 'recipe', id: parts[1] };
  if (parts[0] === 'import') return { name: 'import' };
  if (parts[0] === 'info') return { name: 'info' };
  if (parts[0] === 'drive') return { name: 'drive' };
  return { name: 'list' };
}

export const route = createStore<Route>(parseHash(typeof location !== 'undefined' ? location.hash : ''));
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    route.set(parseHash(location.hash));
    window.scrollTo(0, 0);
  });
}

export const href = {
  list: () => '#/',
  recipe: (id: string) => `#/rezept/${encodeURIComponent(id)}`,
  cook: (id: string, n = 1) => `#/rezept/${encodeURIComponent(id)}/kochen${n > 1 ? `/${n}` : ''}`,
  schedule: (id: string) => `#/rezept/${encodeURIComponent(id)}/zeitplan`,
  split: (panes: Pane[]) => `#/nebeneinander/${panes.map(paneToken).join('/')}`,
  import: () => '#/import',
  info: () => '#/info',
  drive: () => '#/drive',
};
