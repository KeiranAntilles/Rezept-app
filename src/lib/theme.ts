import { createStore } from './store';
import { setSystemBars } from './native';

export type ThemeChoice = 'auto' | 'dunkel' | 'hell';
const KEY = 'rezept.theme';
export const theme = createStore<ThemeChoice>('auto');

function apply(t: ThemeChoice) {
  const root = document.documentElement;
  if (t === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t === 'dunkel' ? 'dark' : 'light');
  setSystemBars(t);
}

export function initTheme() {
  const saved = localStorage.getItem(KEY) as ThemeChoice | null;
  theme.set(saved === 'dunkel' || saved === 'hell' ? saved : 'auto');
  apply(theme.get());
  theme.subscribe((t) => {
    localStorage.setItem(KEY, t);
    apply(t);
  });
}

export function cycleTheme() {
  theme.set((t) => (t === 'auto' ? 'dunkel' : t === 'dunkel' ? 'hell' : 'auto'));
}
