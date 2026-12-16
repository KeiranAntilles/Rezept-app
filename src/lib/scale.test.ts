import { describe, expect, it } from 'vitest';
import {
  formatNumber,
  formatQuantity,
  renderContentText,
  roundForUnit,
  scaleFactor,
  scaleFreeQuantity,
  tokenizeContent,
} from './scale';
import type { Ingredient } from './schema';

const ings: Ingredient[] = [
  { id: '0001', name: 'Weizenmehl', amount: 500, unit: 'g' },
  { id: '0006', name: 'Frischhefe', amount: 10, unit: 'g' },
  { id: '0009', name: 'Vanillezucker', amount: 1, unit: 'Päckchen' },
  { id: '0010', name: 'Öl', amount: 1.5, unit: 'l', scalable: false },
  { id: '0012', name: 'Puderzucker', amount: 3, unit: 'EL' },
  { id: '0013', name: 'Eier', amount: 2, unit: '' },
  { id: '0014', name: 'Salz', amount: null, unit: '' },
];

describe('scaleFactor', () => {
  it('rechnet Zielportionen relativ zur Basis', () => {
    expect(scaleFactor(14, 7)).toBe(0.5);
    expect(scaleFactor(4, 6)).toBe(1.5);
  });
  it('fällt bei ungültigen Werten auf 1 zurück', () => {
    expect(scaleFactor(0, 4)).toBe(1);
    expect(scaleFactor(4, 0)).toBe(1);
  });
});

describe('roundForUnit', () => {
  it('rundet Gramm ab 10 auf ganze Zahlen', () => expect(roundForUnit(357.14, 'g')).toBe(357));
  it('rundet kleine Grammmengen auf eine Nachkommastelle', () => expect(roundForUnit(4.2857, 'g')).toBe(4.3));
  it('rundet zählbare Einheiten auf ½, mindestens ½', () => {
    expect(roundForUnit(0.71, 'Päckchen')).toBe(0.5);
    expect(roundForUnit(2.14, 'EL')).toBe(2);
    expect(roundForUnit(2.3, 'EL')).toBe(2.5);
    expect(roundForUnit(0.1, '')).toBe(0.5);
  });
  it('rundet kg und l auf zwei Nachkommastellen', () => expect(roundForUnit(0.7499, 'l')).toBe(0.75));
});

describe('formatNumber', () => {
  it('nutzt Dezimalkomma', () => expect(formatNumber(1.5, 'l')).toBe('1,5'));
  it('zeigt Brüche bei zählbaren Einheiten', () => {
    expect(formatNumber(1.5, 'Päckchen')).toBe('1½');
    expect(formatNumber(0.5, 'EL')).toBe('½');
  });
});

describe('formatQuantity', () => {
  it('lässt Basismengen unverändert', () => expect(formatQuantity(500, 'g', 1)).toBe('500 g'));
  it('skaliert proportional', () => expect(formatQuantity(500, 'g', 0.5)).toBe('250 g'));
  it('rechnet 14 → 10 Stück korrekt und gerundet um', () => {
    const f = scaleFactor(14, 10);
    expect(formatQuantity(500, 'g', f)).toBe('357 g');
    expect(formatQuantity(10, 'g', f)).toBe('7,1 g');
    expect(formatQuantity(3, 'EL', f)).toBe('2 EL');
  });
  it('skaliert nicht-skalierbare Zutaten nicht', () => expect(formatQuantity(1.5, 'l', 2, false)).toBe('1,5 l'));
  it('zeigt „nach Bedarf“ ohne Menge', () => expect(formatQuantity(null, '', 2)).toBe('nach Bedarf'));
  it('lässt die Einheit bei Stückzahlen weg', () => expect(formatQuantity(2, '', 1.5)).toBe('3'));
});

describe('scaleFreeQuantity', () => {
  it('skaliert freie Mengen im Text', () => {
    expect(scaleFreeQuantity('14 Stück', 0.5)).toBe('7 Stück');
    expect(scaleFreeQuantity('20 g', 1.5)).toBe('30 g');
  });
  it('lässt Text ohne Zahl unverändert', () => expect(scaleFreeQuantity('etwas', 2)).toBe('etwas'));
  it('versteht Dezimalkomma', () => expect(scaleFreeQuantity('1,5 l', 2)).toBe('3 l'));
});

describe('tokenizeContent', () => {
  it('ersetzt Platzhalter durch skalierte Menge und Namen', () => {
    const tokens = tokenizeContent('{0001} und {0006} mischen.', ings, 2);
    expect(tokens).toEqual([
      { kind: 'ingredient', id: '0001', quantity: '1000 g', name: 'Weizenmehl', amountOnly: false },
      { kind: 'text', text: ' und ' },
      { kind: 'ingredient', id: '0006', quantity: '20 g', name: 'Frischhefe', amountOnly: false },
      { kind: 'text', text: ' mischen.' },
    ]);
  });
  it('unterstützt :menge für nur die Menge', () => {
    expect(renderContentText('Noch {0001:menge} dazu.', ings, 0.5)).toBe('Noch 250 g dazu.');
  });
  it('skaliert freie Mengen mit ~', () => {
    expect(renderContentText('In {~14 Stück} à 70 g teilen.', ings, 0.5)).toBe('In 7 Stück à 70 g teilen.');
  });
  it('lässt nicht skalierbare Zutaten im Text unverändert', () => {
    expect(renderContentText('{0010} erhitzen.', ings, 2)).toBe('1,5 l Öl erhitzen.');
  });
  it('zeigt Zutaten ohne Menge nur mit Namen', () => {
    expect(renderContentText('Mit {0014} abschmecken.', ings, 1)).toBe('Mit Salz abschmecken.');
  });
  it('markiert unbekannte Platzhalter', () => {
    const t = tokenizeContent('{9999}', ings, 1);
    expect(t[0]).toMatchObject({ kind: 'ingredient', missing: true });
  });
  it('lässt Texte ohne Platzhalter unverändert', () => {
    expect(renderContentText('Bei 162 °C backen.', ings, 3)).toBe('Bei 162 °C backen.');
  });
});
