import { describe, expect, it } from 'vitest';
import { findTerms, GLOSSARY, markTerms } from './glossary';

const terms = (text: string) => findTerms(text).map((m) => m.entry.term);

describe('Kochbegriffe erkennen', () => {
  it.each([
    ['Zwiebeln in Butter andünsten.', 'Andünsten'],
    ['Die angedünsteten Zwiebeln zugeben.', 'Andünsten'],
    ['Um die Zwiebeln anzudünsten, Butter erhitzen.', 'Andünsten'],
    ['Dünste die Zwiebeln in Butter an.', 'Andünsten'],
    ['Dünsten Sie die Zwiebeln an und rühren Sie um.', 'Andünsten'],
    ['Das Gemüse 5 Minuten dünsten.', 'Dünsten'],
    ['Eischnee', 'Eischnee'],
    ['Die Sahne unterheben.', 'Unterheben'],
    ['Sahne wird untergehoben.', 'Unterheben'],
    ['Bohnen blanchieren', 'Blanchieren'],
    ['blanchierte Bohnen', 'Blanchieren'],
    ['Die Sauce einreduzieren lassen.', 'Reduzieren'],
    ['Hitze erhöhen, die Sauce auf die Hälfte reduzieren.', 'Reduzieren'],
    ['Mit Wein ablöschen.', 'Ablöschen'],
    ['Lösche mit Wein ab.', 'Ablöschen'],
    ['Fleisch scharf angebraten', 'Anbraten'],
    ['Leise köcheln lassen', 'Köcheln'],
    ['Teig abgedeckt gehen lassen', 'Gehen lassen'],
    ['Teiglinge straff rund schleifen', 'Rundschleifen'],
    ['Sahne steif schlagen', 'Steif schlagen'],
    ['steif geschlagene Sahne', 'Steif schlagen'],
    ['passierte Tomaten', 'Passieren'],
    ['1 Msp. Zimt', 'Messerspitze'],
  ])('%s', (text, term) => expect(terms(text)).toEqual([term]));

  it.each([
    'Den Braten an die Seite stellen.',
    'Mit Gurken und Pantoffeln servieren.',
    'Die Pfanne auf den Herd stellen und Wasser kochen.',
    'Die Hitze reduzieren und weiterrühren.',
    'Temperatur auf 180 °C reduzieren.',
    'Reduziere die Hitze.',
    'Gib acht, dass nichts passiert.',
    'Im Ofen 20 Minuten backen und an einem kühlen Ort lagern.',
    'Die Panierung im Glas mit dem Löschpapier.',
    'Am Rand binden, dann ein Blatt auflegen.',
  ])('keine Treffer: %s', (text) => expect(terms(text)).toEqual([]));

  it('markiert jeden Begriff nur einmal', () => {
    expect(terms('Zwiebeln andünsten, dann Lauch andünsten und mit Wein ablöschen.')).toEqual(['Andünsten', 'Ablöschen']);
  });

  it('findet jeden Begriff der Liste unter seinem eigenen Namen', () => {
    for (const e of GLOSSARY) expect(terms(e.term), e.term).toEqual([e.term]);
    expect(new Set(GLOSSARY.map((e) => e.term)).size).toBe(GLOSSARY.length);
  });
});

describe('markTerms', () => {
  it('erkennt getrennte Verben über Zutaten hinweg und lässt Zutaten in Ruhe', () => {
    const parts = [
      { text: 'Dünste ', plain: true },
      { text: '2 passierte Tomaten', plain: false },
      { text: ' in Öl an.', plain: true },
    ];
    const out = markTerms(parts);
    expect(out[0]).toEqual([{ text: 'Dünste', entry: expect.objectContaining({ term: 'Andünsten' }) }, { text: ' ' }]);
    expect(out[1]).toEqual([{ text: '2 passierte Tomaten' }]);
    expect(out.map((p) => p.map((x) => x.text).join(''))).toEqual(parts.map((p) => p.text));
  });
});
