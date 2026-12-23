import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { href } from './router';

/** Ziele für Links in Rezeptansicht und Kochmodus. In einer Spalte wechseln sie nur diese Spalte. */
export interface PaneNav {
  inPane: boolean;
  recipe: (id: string) => string;
  cook: (id: string, n?: number) => string;
  /** Ziel, wenn das Rezept gelöscht wurde */
  leave: () => string;
}

export const PaneNavContext = createContext<PaneNav>({ inPane: false, recipe: href.recipe, cook: href.cook, leave: href.list });
export const usePaneNav = () => useContext(PaneNavContext);
