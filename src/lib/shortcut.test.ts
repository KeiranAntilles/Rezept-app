import { describe, expect, it } from 'vitest';
import { buildShortcutUrl, isAppleTouchDevice } from './shortcut';

describe('Kurzbefehl-URL', () => {
  it('übergibt die Dauer in ganzen Sekunden als Text', () => {
    expect(buildShortcutUrl('Rezept-Timer', 270)).toBe('shortcuts://run-shortcut?name=Rezept-Timer&input=text&text=270');
  });
  it('kodiert Namen mit Leerzeichen und Umlauten', () => {
    expect(buildShortcutUrl('Küchen Timer', 59.6)).toBe('shortcuts://run-shortcut?name=K%C3%BCchen%20Timer&input=text&text=60');
  });
  it('fällt bei leerem Namen auf den Standard zurück', () => {
    expect(buildShortcutUrl('  ', 10)).toContain('name=Rezept-Timer');
  });
});

describe('Geräteerkennung', () => {
  it('erkennt iPad trotz Desktop-Kennung', () => {
    expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isAppleTouchDevice('Mozilla/5.0 (Linux; Android 15)', 5)).toBe(false);
  });
});
