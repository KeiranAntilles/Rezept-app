import { describe, expect, it } from 'vitest';
import { parseHash, href } from './router';

describe('Router', () => {
  it('Kochmodus mit Durchgangsnummer', () => {
    expect(parseHash(href.cook('krapfen'))).toEqual({ name: 'cook', id: 'krapfen', n: 1 });
    expect(parseHash(href.cook('krapfen', 2))).toEqual({ name: 'cook', id: 'krapfen', n: 2 });
    expect(href.cook('krapfen', 1)).toBe('#/rezept/krapfen/kochen');
    expect(parseHash('#/rezept/krapfen/kochen/abc')).toEqual({ name: 'cook', id: 'krapfen', n: 1 });
  });
});
