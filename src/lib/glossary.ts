/** Erklärungen für Kochbegriffe. Die App erkennt die Begriffe im Schritttext, die Rezepte bleiben unverändert. */
export interface GlossaryEntry {
  term: string;
  text: string;
}

interface Rule extends GlossaryEntry {
  patterns: string[];
  /** Kein Treffer, wenn dieses Muster im selben Satzteil steht („Hitze reduzieren“). */
  unless?: RegExp;
}

const ENDING = '(?:en|e|n|et|t|est|st|e?nd(?:e[nmrs]?)?)';
const ADJ = '(?:e[nmrs]?)?';

/**
 * Formen eines Verbs: „andünsten“, „anzudünsten“, „angedünstet“ und getrennt „dünste … an“.
 * participle ist das Partizip ohne Vorsilbe, falls es nicht regelmäßig ist („gehoben“).
 */
function verb(prefix: string, stem: string, participle = `ge${stem}e?t`): string[] {
  const forms = [`${prefix}${stem}${ENDING}`, `${prefix}${participle}${ADJ}`];
  if (prefix) {
    forms.push(`${prefix}zu${stem}e?n`);
    // Die Vorsilbe steht am Ende des Satzteils: „Dünste die Zwiebeln an.“, nicht „Braten an die Seite stellen“
    forms.push(`${stem}(?:en|e|n|et|t)?(?=\\s[^.!?;:]*\\s${prefix}(?:\\s*(?:[.,;:!?)]|$)|\\s+(?:und|oder)\\s))`);
  }
  return forms;
}

/** Verben auf -ieren: Das Partizip hat kein „ge“ („blanchiert“). */
const ieren = (stem: string, prefix = '') => verb(prefix, `${stem}ier`, `${stem}iert`);
const noun = (word: string) => `${word}(?:e?s|e?n|e)?`;

const rule = (term: string, patterns: string[], text: string, unless?: RegExp): Rule => ({ term, patterns, text, unless });

const RULES: Rule[] = [
  // Garen
  rule('Andünsten', verb('an', 'dünst'), 'In wenig Fett bei milder bis mittlerer Hitze garen, bis es weich und glasig ist. Es soll nicht braun werden.'),
  rule('Anschwitzen', verb('an', 'schwitz'), 'In Fett bei mittlerer Hitze unter Rühren erhitzen, ohne dass es braun wird. Typisch für Zwiebeln oder Mehl.'),
  rule('Glasig', [`glasig${ADJ}`], 'Zwiebeln oder Lauch sind glasig, wenn sie leicht durchsichtig und weich sind, aber noch keine Farbe haben.'),
  rule('Dünsten', verb('', 'dünst'), 'Mit wenig Fett und wenig Flüssigkeit bei milder Hitze garen, meist mit Deckel. Oft reicht der eigene Saft.'),
  rule('Dämpfen', verb('', 'dämpf'), 'In heißem Wasserdampf garen, zum Beispiel in einem Siebeinsatz über kochendem Wasser. Das Gargut berührt das Wasser nicht.'),
  rule('Blanchieren', ieren('blanch'), 'Kurz in kochendes Salzwasser geben, meist 1 bis 3 Minuten, und danach sofort in Eiswasser abkühlen. So bleiben Farbe und Biss erhalten.'),
  rule('Abschrecken', verb('ab', 'schreck'), 'Heiße Lebensmittel mit kaltem Wasser übergießen oder hineinlegen, damit sie nicht weitergaren.'),
  rule('Pochieren', ieren('poch'), 'In heißer, aber nicht kochender Flüssigkeit sanft garen, bei etwa 75 bis 90 °C. Bekannt von Eiern ohne Schale und von Fisch.'),
  rule('Köcheln', ['köchel(?:n|e|t|nd(?:e[nmrs]?)?)', 'köchle', 'geköchelt', 'simmer(?:n|e|t|nd(?:e[nmrs]?)?)', 'gesimmert'], 'Knapp unter dem Siedepunkt garen. Es steigen nur einzelne kleine Blasen auf, die Flüssigkeit sprudelt nicht.'),
  rule('Gar ziehen lassen', ['gar\\s?ziehen'], 'In heißer Flüssigkeit fertig garen, ohne dass sie kocht. Dafür die Hitze klein stellen oder den Topf vom Herd nehmen.'),
  rule('Ziehen lassen', ['ziehen\\s+(?:zu\\s+)?lassen', 'durchziehen'], 'Stehen lassen, damit sich die Aromen verbinden oder etwas ohne weiteres Kochen fertig wird.'),
  rule('Schmoren', verb('', 'schmor'), 'Erst kräftig anbraten, dann mit etwas Flüssigkeit und Deckel bei milder Hitze langsam weich garen.'),
  rule('Anbraten', verb('an', 'brat', 'gebraten'), 'In heißem Fett kurz und kräftig braten, bis die Oberfläche braun ist. Das gibt Röstaromen, innen muss es noch nicht gar sein.'),
  rule('Rösten', [...verb('', 'röst'), ...verb('an', 'röst')], 'Bei kräftiger Hitze bräunen, damit Röstaromen entstehen. Nüsse und Gewürze ohne Fett in der Pfanne rösten und oft bewegen, sie verbrennen schnell.'),
  rule('Sautieren', ieren('saut'), 'Klein Geschnittenes in wenig Fett bei großer Hitze kurz braten und dabei ständig schwenken.'),
  rule('Frittieren', ieren('fritt'), 'In reichlich heißem Fett schwimmend ausbacken, meist bei 160 bis 180 °C.'),
  rule('Karamellisieren', ieren('karamellis'), 'Zucker erhitzen, bis er schmilzt und goldbraun wird, oder etwas mit solchem Zucker überziehen. Vorsicht, sehr heiß.'),
  rule('Gratinieren', [...ieren('gratin'), 'überback(?:en|e|t)(?:e[nmrs]?)?'], 'Mit starker Oberhitze oder Grill überbacken, bis eine goldbraune Kruste entsteht.'),
  rule('Flambieren', ieren('flamb'), 'Mit hochprozentigem Alkohol übergießen und anzünden. Der Alkohol verbrennt zum Teil, das Aroma bleibt. Abzugshaube aus, Abstand halten.'),
  rule('Abflämmen', verb('ab', 'flämm'), 'Die Oberfläche mit einem Küchenbrenner kurz bräunen, zum Beispiel bei Baiser.'),
  rule('Al dente', ['al\\s+dente', 'bissfest(?:e[nmrs]?)?'], 'Gar, aber mit leichtem Widerstand beim Hineinbeißen. Am besten kurz vor Ende der Kochzeit probieren.'),
  rule('Wasserbad', [noun('wasserbad')], 'Eine Schüssel in oder über einen Topf mit heißem Wasser setzen. So wird der Inhalt sanft erwärmt und brennt nicht an.'),

  // Saucen und Flüssigkeiten
  rule('Ablöschen', verb('ab', 'lösch'), 'Etwas Flüssigkeit wie Wein oder Brühe in die heiße Pfanne geben und den braunen Bratensatz damit vom Boden lösen.'),
  rule('Bratensatz', [noun('bratensatz')], 'Die braunen Röststoffe, die nach dem Anbraten am Pfannenboden haften. Sie geben der Sauce viel Geschmack.'),
  rule('Reduzieren', [...ieren('reduz'), ...ieren('reduz', 'ein'), ...verb('ein', 'koch')], 'Ohne Deckel kochen lassen, bis ein Teil der Flüssigkeit verdampft ist. Die Sauce wird dicker und schmeckt kräftiger.', /hitze|temperatur|ofen|°|stufe|geschwindigkeit/i),
  rule('Mehlschwitze', ['mehlschwitzen?', 'einbrenne?'], 'Mehl in geschmolzener Butter unter Rühren anschwitzen und dann mit Flüssigkeit aufgießen. Bindet Saucen und Suppen.'),
  rule('Abbinden', verb('ab', 'bind', 'gebunden'), 'Eine Flüssigkeit andicken, zum Beispiel mit in kaltem Wasser angerührter Speisestärke. Danach kurz aufkochen.'),
  rule('Legieren', ieren('leg'), 'Eine Suppe oder Sauce mit Eigelb und Sahne binden. Danach darf sie nicht mehr kochen, sonst gerinnt das Ei.'),
  rule('Montieren', [...ieren('mont'), ...ieren('mont', 'auf')], 'Kalte Butter in kleinen Stücken in eine heiße, nicht kochende Sauce rühren. Sie wird dadurch sämig und glänzt.'),
  rule('Emulgieren', [...ieren('emulg'), 'emulsion(?:en)?'], 'Fett und Wasser durch kräftiges Rühren zu einer gleichmäßigen Masse verbinden, wie bei Mayonnaise. Das Öl langsam zugeben.'),
  rule('Zur Rose abziehen', ['zur\\s+rose\\s+(?:abziehen|abgezogen|abzuziehen)'], 'Eine Eiercreme unter Rühren erhitzen, bis sie leicht dick wird. Pustet man auf den Löffelrücken, bilden sich Wellen wie bei einer Rose.'),
  rule('Stocken lassen', ['stocken', 'gestockt(?:e[nmrs]?)?'], 'Eimasse bei milder Hitze fest werden lassen, ohne zu rühren.'),
  rule('Passieren', ['passieren', 'passierte[nmrs]?'], 'Durch ein feines Sieb streichen oder gießen, damit keine Stücke, Kerne oder Schalen übrig bleiben.'),
  rule('Abseihen', verb('ab', 'seih'), 'Durch ein Sieb oder Tuch gießen, um Flüssiges von Festem zu trennen.'),
  rule('Abschmecken', verb('ab', 'schmeck'), 'Probieren und am Ende mit Salz, Pfeffer, Säure oder etwas Zucker nachwürzen.'),
  rule('Sämig', [`sämig${ADJ}`], 'Leicht dickflüssig und cremig, sodass die Sauce am Löffel haften bleibt.'),

  // Vorbereiten und Schneiden
  rule('Marinieren', ieren('marin'), 'In einer gewürzten Flüssigkeit oder Paste einlegen, damit das Aroma einzieht. Im Kühlschrank ziehen lassen.'),
  rule('Parieren', ieren('par'), 'Fleisch von Sehnen, Häutchen und überschüssigem Fett befreien.'),
  rule('Plattieren', ieren('platt'), 'Fleisch zwischen Folie flach klopfen, damit es überall gleich dick ist und gleichmäßig gart.'),
  rule('Panieren', ieren('pan'), 'Nacheinander in Mehl, verquirltem Ei und Semmelbröseln wenden. Die Brösel nur leicht andrücken.'),
  rule('Filetieren', ieren('filet'), 'Fisch von den Gräten lösen oder bei Zitrusfrüchten das Fruchtfleisch ohne die weißen Häutchen herausschneiden.'),
  rule('Tranchieren', ieren('tranch'), 'Gebratenes Fleisch in Scheiben schneiden, quer zur Faser. Vorher kurz ruhen lassen.'),
  rule('Julienne', ['julienne(?:streifen)?'], 'Sehr feine Streifen, etwa 2 bis 3 mm dick und 4 bis 5 cm lang.'),
  rule('Brunoise', ['brunoise'], 'Sehr feine Würfel mit etwa 2 mm Kantenlänge.'),
  rule('Zesten', ['zesten?', '(?:zitronen|orangen|limetten)abrieb'], 'Die dünne, farbige Schicht der Zitrusschale, fein abgerieben oder in Streifen. Das Weiße darunter ist bitter. Nur unbehandelte Früchte nehmen.'),
  rule('Mörsern', ['mörser(?:n|e|t)', 'gemörsert(?:e[nmrs]?)?'], 'Im Mörser mit dem Stößel zerstoßen oder zerreiben.'),
  rule('Messerspitze', ['messerspitzen?', 'msp\\.?'], 'So viel, wie auf die Spitze eines Messers passt, ungefähr ein Viertel Gramm bis ein halbes Gramm.'),

  // Rühren und Massen
  rule('Unterheben', [...verb('unter', 'heb', 'gehoben'), ...verb('unter', 'zieh', 'gezogen')], 'Lockere Zutaten wie Eischnee oder Sahne vorsichtig mit dem Teigschaber von unten nach oben einmischen. Nicht kräftig rühren, sonst geht die Luft verloren.'),
  rule('Steif schlagen', ['steif\\s?(?:schlagen|geschlagen(?:e[nmrs]?)?|zu\\s+schlagen)'], 'So lange schlagen, bis Spitzen stehen bleiben. Bei Eiweiß müssen Schüssel und Rührbesen fettfrei sein. Sahne nicht zu lange schlagen, sonst wird sie zu Butter.'),
  rule('Eischnee', [noun('eischnee')], 'Steif geschlagenes Eiweiß. Schüssel und Rührbesen müssen fettfrei sein, und es darf kein Eigelb dabei sein.'),
  rule('Schaumig rühren', ['schaumig\\s?(?:schlagen|rühren|geschlagen(?:e[nmrs]?)?|gerührt(?:e[nmrs]?)?|zu\\s+(?:schlagen|rühren))'], 'Mehrere Minuten mit dem Rührgerät schlagen, bis die Masse hell, cremig und deutlich lockerer ist.'),
  rule('Temperieren', ieren('temper'), 'Auf eine bestimmte Temperatur bringen. Bei Schokolade: schmelzen, abkühlen und leicht erwärmen, damit sie glänzt und knackt.'),
  rule('Blindbacken', ['blind\\s?(?:backen|gebacken|vorbacken|vorgebacken)(?:e[nmrs]?)?'], 'Den Tortenboden ohne Füllung vorbacken. Backpapier und getrocknete Hülsenfrüchte darauflegen, damit er flach bleibt.'),
  rule('Stäbchenprobe', ['stäbchenproben?'], 'Mit einem Holzstäbchen in die dickste Stelle stechen. Bleibt kein feuchter Teig daran hängen, ist der Kuchen fertig.'),
  rule('Aprikotieren', ieren('aprikot'), 'Gebäck dünn mit erwärmter, glatter Aprikosenkonfitüre bestreichen. Das hält es saftig und lässt es glänzen.'),
  rule('Glasieren', ieren('glas'), 'Mit einer glänzenden Schicht überziehen, zum Beispiel mit Zuckerguss oder bei Gemüse mit Butter und etwas Zucker.'),

  // Brot und Hefeteig
  rule('Gehen lassen', ['gehen\\s+(?:zu\\s+)?lassen', 'gehzeit(?:en)?'], 'Den Hefeteig abgedeckt ruhen lassen, damit er aufgeht. Wie weit er aufgegangen ist, zählt mehr als die Uhr. Bei Wärme geht es schneller.'),
  rule('Stockgare', ['stockgare'], 'Die erste Ruhezeit des ganzen Teigs nach dem Kneten, bevor er geteilt und geformt wird.'),
  rule('Stückgare', ['stückgare'], 'Die letzte Ruhezeit der fertig geformten Teiglinge, bevor sie in den Ofen kommen.'),
  rule('Autolyse', ['autolyse(?:teig)?'], 'Nur Mehl und Wasser mischen und 20 bis 60 Minuten stehen lassen, bevor die übrigen Zutaten dazukommen. Der Teig wird dehnbarer.'),
  rule('Vorteig', [noun('vorteig'), 'poolish', 'biga'], 'Ein Teil von Mehl und Wasser wird mit sehr wenig Hefe vorab angesetzt und reift mehrere Stunden. Das bringt Geschmack.'),
  rule('Rundschleifen', ['rund\\s?(?:schleifen|geschliffen(?:e[nmrs]?)?|wirken|gewirkt(?:e[nmrs]?)?|zu\\s+(?:schleifen|wirken))'], 'Ein Teigstück unter der gewölbten Hand kreisen lassen, bis eine straffe, glatte Kugel entsteht. Die Arbeitsfläche dabei kaum bemehlen.'),
  rule('Dehnen und falten', ['dehnen\\s+(?:und|&)\\s+falten', 'gedehnt\\s+und\\s+gefaltet'], 'Den Teig an einer Seite hochziehen und über die Mitte legen, dann von den anderen Seiten wiederholen. Das gibt ihm Spannung.'),
  rule('Fenstertest', ['fenster(?:test|probe)s?'], 'Ein Stück Teig vorsichtig auseinanderziehen. Lässt es sich fast durchsichtig dünn ziehen, ohne zu reißen, ist es genug geknetet.'),
  rule('Schwaden', ['schwaden', 'geschwadet'], 'Zu Beginn des Backens Wasserdampf in den Ofen geben. Die Kruste bleibt länger weich, das Brot geht besser auf. Vorsicht, heißer Dampf.'),
];

export const GLOSSARY: readonly GlossaryEntry[] = RULES;

const COMPILED = RULES.map((entry) => ({
  entry,
  re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${entry.patterns.join('|')})(?![\\p{L}\\p{N}])`, 'giu'),
}));

/** Satzteil rund um eine Fundstelle, begrenzt durch Satzzeichen. */
function clauseAt(text: string, start: number, end: number): string {
  const before = text.slice(0, start).split(/[.,;:!?]\s/).pop() ?? '';
  return before + text.slice(start, end) + text.slice(end).split(/[.,;:!?](?:\s|$)/)[0];
}

export interface TermMatch {
  start: number;
  end: number;
  entry: GlossaryEntry;
}

/** Findet Kochbegriffe im Text. Jeder Begriff wird nur beim ersten Vorkommen markiert, damit der Text ruhig bleibt. */
export function findTerms(text: string): TermMatch[] {
  const all: TermMatch[] = [];
  for (const { entry, re } of COMPILED) {
    for (const m of text.matchAll(re)) {
      const end = m.index + m[0].length;
      if (entry.unless?.test(clauseAt(text, m.index, end))) continue;
      all.push({ start: m.index, end, entry });
    }
  }
  // Bei Überschneidungen gewinnt der längere Begriff, sonst der weiter oben in der Liste („dünste … an“ vor „dünsten“)
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  const seen = new Set<GlossaryEntry>();
  const out: TermMatch[] = [];
  let last = 0;
  for (const m of all) {
    if (m.start < last) continue;
    last = m.end;
    if (seen.has(m.entry)) continue;
    seen.add(m.entry);
    out.push(m);
  }
  return out;
}

export interface TextPiece {
  text: string;
  entry?: GlossaryEntry;
}

/**
 * Zerlegt die Textstücke eines Schritts. Gesucht wird im ganzen Satz, auch über Zutaten hinweg
 * („Dünste {0001} an“); markiert werden nur Begriffe in Stücken mit plain = true.
 */
export function markTerms(parts: { text: string; plain: boolean }[]): TextPiece[][] {
  const terms = findTerms(parts.map((p) => p.text).join(''));
  let offset = 0;
  return parts.map(({ text, plain }) => {
    const from = offset;
    const to = (offset += text.length);
    if (!plain) return [{ text }];
    const pieces: TextPiece[] = [];
    let pos = from;
    for (const t of terms) {
      if (t.start < from || t.end > to) continue;
      if (t.start > pos) pieces.push({ text: text.slice(pos - from, t.start - from) });
      pieces.push({ text: text.slice(t.start - from, t.end - from), entry: t.entry });
      pos = t.end;
    }
    if (pos < to) pieces.push({ text: text.slice(pos - from) });
    return pieces;
  });
}
