import { describe, expect, it } from 'vitest';
import { cleanText, draftToRecipe, extractRecipeData, findDurations, linkAmounts, pageToDraft, parseAmount, parseIngredient, splitPoint, splitSentences, splitStep, newStep } from './recipePage';
import { decodeHtml, normalizeUrl } from './fetchPage';
import type { Ingredient } from './schema';

const page = (data: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(data)}</script></head></html>`;
const ing = (line: string) => {
  const { amount, unit, name, note } = parseIngredient(line);
  return [amount, unit, name, note];
};

describe('Zahlen und Zutaten', () => {
  it('liest Brüche, Kommas und Tausenderpunkte', () => {
    expect(['1½', '1 1/2', '½', '1,5', '1.5', '1.000', '0.125', '250'].map(parseAmount)).toEqual([1.5, 1.5, 0.5, 1.5, 1.5, 1000, 0.125, 250]);
    expect(parseAmount('viel')).toBeNaN();
  });

  it.each([
    ['500 g Mehl', ['500', 'g', 'Mehl', '']],
    ['250g Butter, weich', ['250', 'g', 'Butter', 'weich']],
    ['1 ½ TL Backpulver', ['1,5', 'TL', 'Backpulver', '']],
    ['1/2 Bund Petersilie', ['0,5', 'Bund', 'Petersilie', '']],
    ['1 Pck. Vanillezucker', ['1', 'Päckchen', 'Vanillezucker', '']],
    ['2 Zehe(n) Knoblauch', ['2', 'Zehen', 'Knoblauch', '']],
    ['1 große Zwiebel(n), rot', ['1', '', 'große Zwiebel', 'rot']],
    ['3 Ei(er)', ['3', '', 'Eier', '']],
    ['2-3 EL Öl', ['2', 'EL', 'Öl', 'bis 3']],
    ['ca. 200 ml Milch (lauwarm)', ['200', 'ml', 'Milch', 'ca., lauwarm']],
    ['1 gestr. TL Salz', ['1', 'TL', 'Salz', 'gestrichen']],
    ['1 Dose (400 g) Tomaten', ['1', 'Dose', 'Tomaten', '400 g']],
    ['1 Zwiebel (ca. 100 g) (gerne Bio)', ['1', '', 'Zwiebel', 'ca. 100 g, gerne Bio']],
    ['1 Rolle Blätterteig', ['1', 'Rolle', 'Blätterteig', '']],
    ['etwas Salz', ['', '', 'Salz', 'etwas']],
    ['Salz und Pfeffer', ['', '', 'Salz und Pfeffer', '']],
    ['Mehl: 500 g', ['500', 'g', 'Mehl', '']],
    ['2 Lorbeerblätter', ['2', '', 'Lorbeerblätter', '']],
    ['4 Stangen Lauch', ['4', 'Stangen', 'Lauch', '']],
    ['1 l Gemüsebrühe', ['1', 'l', 'Gemüsebrühe', '']],
    ['3 Lauchzwiebeln', ['3', '', 'Lauchzwiebeln', '']],
  ])('%s', (line, want) => expect(ing(line)).toEqual(want));
});

describe('Dauern', () => {
  it.each([
    ['30 Minuten backen', [{ min: 1800 }]],
    ['ca. 10-15 Min. köcheln', [{ min: 600, max: 900 }]],
    ['1 1/2 Stunden gehen lassen', [{ min: 5400 }]],
    ['1 Stunde und 30 Minuten garen', [{ min: 5400 }]],
    ['2 bis 3 Std. ruhen lassen', [{ min: 7200, max: 10800 }]],
    ['eine halbe Stunde ziehen lassen', [{ min: 1800 }]],
    ['eine Stunde kühlen', [{ min: 3600 }]],
    ['alle 10 Minuten wenden', []],
    ['nach 5 Minuten wenden', []],
    ['Nach jeweils 20 Minuten übergießen', []],
    ['Nach den 15 Minuten die Folie abnehmen', []],
    ['10 Minuten vor Ende abdecken', []],
    ['bei 180 °C auf 2 Hälften', []],
    ['5 Minuten anbraten, dann 20 Minuten köcheln', [{ min: 300 }, { min: 1200 }]],
  ])('%s', (text, want) => expect(findDurations(text)).toEqual(want));
});

describe('Sätze', () => {
  it('trennt nicht an Abkürzungen', () => {
    expect(splitSentences('Mit ca. 200 g Mehl mischen. Dann z. B. Salz zugeben. Fertig.')).toEqual(['Mit ca. 200 g Mehl mischen.', 'Dann z. B. Salz zugeben.', 'Fertig.']);
  });
  it('teilt einen Schritt am Cursor oder am Satzende', () => {
    const s = newStep({ title: 'A', content: 'Teig kneten. Dann 30 Minuten backen.' });
    const at = splitPoint(s.content)!;
    const [a, b] = splitStep(s, at);
    expect([a.content, a.title, b.content, b.title, b.min]).toEqual(['Teig kneten.', 'A', 'Dann 30 Minuten backen.', 'Backen', '30']);
    expect(splitPoint('Nur ein Satz.')).toBeUndefined();
    expect(splitPoint('Nur ein Satz.', 4)).toBe(4);
  });
});

describe('Seite auslesen', () => {
  const recipe = {
    '@type': ['Recipe', 'NewsArticle'],
    name: 'Apfelkuchen &amp; Streusel',
    description: '<p>Saftig.</p>',
    recipeYield: ['12', '12 Stück'],
    recipeCategory: 'Kuchen',
    keywords: 'Backen, Apfel',
    prepTime: 'PT30M',
    totalTime: 'PT1H30M',
    author: { '@type': 'Person', name: 'Anna' },
    recipeIngredient: ['Für den Teig:', '200 g Mehl', '3 Eier', 'Für den Belag:', '1 kg &Auml;pfel'],
    recipeInstructions: [
      { '@type': 'HowToSection', name: 'Teig', itemListElement: [{ '@type': 'HowToStep', name: 'Schritt 1', text: '200 g Mehl und 2 Eier verrühren. 30 Minuten kühl stellen. Danach 45 Minuten bei 180 °C backen.' }] },
      { '@type': 'HowToStep', text: 'Mit {Puderzucker} bestäuben.' },
    ],
  };

  it('macht aus schema.org-Daten ein gültiges Rezept', () => {
    const d = pageToDraft(page({ '@graph': [{ '@type': 'WebPage' }, recipe] }), 'https://www.beispiel.de/apfelkuchen')!;
    expect(d.title).toBe('Apfelkuchen & Streusel');
    expect([d.servings, d.servingsUnit, d.category, d.subcategory]).toEqual(['12', 'Stück', 'Backen', 'Kuchen']);
    expect(d.ingredients.map((i) => [i.group, i.name])).toEqual([['Teig', 'Mehl'], ['Teig', 'Eier'], ['Belag', 'Äpfel']]);
    expect(d.steps.map((s) => [s.title, s.min, s.type])).toEqual([['Kühl stellen', '30', 'warten'], ['Backen', '45', 'warten'], ['Mit (Puderzucker) bestäuben', '', 'aktiv']]);
    expect(d.warnings).toEqual([]);

    const r = draftToRecipe(d);
    expect(r.errors).toEqual([]);
    expect(r.recipe).toMatchObject({
      id: 'apfelkuchen-streusel',
      base_servings: 12,
      source: { name: 'beispiel.de', url: 'https://www.beispiel.de/apfelkuchen', author: 'Anna' },
      notes: ['Zeiten laut Quelle: Vorbereitung 30 Min., gesamt 1½ Std.'],
    });
    expect(r.recipe!.steps[0].content).toBe('{0001} und {~2} Eier verrühren. 30 Minuten kühl stellen.');
  });

  it('teilt einen langen Textblock auf', () => {
    const text = `${'Gemüse putzen und klein schneiden. '.repeat(8)}Alles 5 Minuten anbraten. Brühe angießen und 20 Minuten köcheln lassen. Abschmecken.`;
    const d = pageToDraft(page([{ '@type': 'Recipe', name: 'Suppe', recipeIngredient: ['1 l Brühe'], recipeInstructions: text }]), 'https://x.de/')!;
    expect(d.steps.length).toBeGreaterThan(2);
    expect(d.steps.map((s) => s.min).filter(Boolean)).toEqual(['5', '20']);
    expect(d.warnings).toHaveLength(1);
  });

  it('verkraftet unsauberes JSON und Seiten ohne Rezept', () => {
    const html = `<script type='application/ld+json'>{"@type":"Recipe","name":"A\nB","recipeIngredient":["1 Ei",],}</script>`;
    expect(extractRecipeData(html)?.name).toBe('A B');
    expect(pageToDraft('<html>nichts</html>', 'https://x.de/')).toBeUndefined();
    expect(pageToDraft(page({ '@type': 'Recipe', name: 'leer' }), 'https://x.de/')).toBeUndefined();
  });

  it('meldet verständliche Fehler', () => {
    const d = pageToDraft(page(recipe), 'https://x.de/')!;
    d.title = '';
    d.servings = 'viele';
    d.ingredients[0].amount = 'zwei';
    d.steps[0].max = '10';
    expect(draftToRecipe(d).errors).toEqual(['Der Titel fehlt.', 'Bei den Portionen muss eine Zahl größer 0 stehen.', 'Mehl: „zwei“ ist keine Zahl.', 'Schritt 1: Die Obergrenze ist kleiner als die Dauer.']);
  });

  it('säubert HTML', () => expect(cleanText('<p>A&nbsp;&amp;uuml;</p><p>1 &lt; 2<br/>C</p>')).toBe('A ü\n1 < 2\nC'));
  it('ergänzt Leerzeichen nach dem Satzende', () => expect(cleanText('fertig sind.TIPP: z.B. Öl')).toBe('fertig sind. TIPP: z.B. Öl'));
});

describe('Mengen im Schritttext', () => {
  const list: Ingredient[] = [
    { id: '0001', name: 'Weizenmehl Type 550', amount: 500, unit: 'g' },
    { id: '0002', name: 'Wasser', amount: 300, unit: 'ml' },
    { id: '0004', name: 'Öl', amount: 2, unit: 'EL' },
    { id: '0003', name: 'Salz', amount: null, unit: '' },
  ];
  it.each([
    ['300 ml Wasser zugeben', '{0002} zugeben'],
    ['100 ml Wasser zugeben', '{~100 ml} Wasser zugeben'],
    ['500 g Mehl sieben', '{0001:menge} Mehl sieben'],
    ['Teiglinge zu je 70 g formen', 'Teiglinge zu je 70 g formen'],
    ['20 Minuten bei 180 °C backen', '20 Minuten bei 180 °C backen'],
    ['In 2 EL Öl anbraten', 'In {0004} anbraten'],
    ['1/3 Wasser zugeben', '1/3 Wasser zugeben'],
    ['1 Wasser-Schicht', '1 Wasser-Schicht'],
    ['2 Prisen Salz', '2 Prisen Salz'],
  ])('%s', (text, want) => expect(linkAmounts(text, list)).toBe(want));
});

describe('Link und Zeichensatz', () => {
  it('findet den Link', () => {
    expect(normalizeUrl('Schau mal: https://www.a.de/r?utm_source=x&id=1#top')).toBe('https://www.a.de/r?id=1');
    expect(normalizeUrl('http://a.de/x')).toBe('https://a.de/x');
    expect(normalizeUrl('www.a.de/x')).toBe('https://www.a.de/x');
    expect(normalizeUrl('Apfelkuchen')).toBeUndefined();
  });
  it('beachtet den Zeichensatz', () => {
    const latin = Uint8Array.from([0x4f, 0x66, 0x65, 0x6e, 0xe4]);
    expect(decodeHtml(latin, 'text/html; charset=ISO-8859-1')).toBe('Ofenä');
    expect(decodeHtml(new TextEncoder().encode('Ofenä'))).toBe('Ofenä');
  });
});
