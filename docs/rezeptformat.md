# Rezeptformat (Version 1)

Jedes Rezept ist **eine JSON-Datei**. In Google Drive liegt später jede Datei einzeln im Ordner „Rezepte“, z. B. `krapfen-kuehlschrankgare.json`. Ein vollständiges Beispiel ist [`src/data/krapfen.json`](../src/data/krapfen.json).

## Aufbau

```jsonc
{
  "schema_version": 1,                 // optional, aktuell immer 1
  "id": "krapfen-kuehlschrankgare",    // optional, wird sonst aus dem Titel erzeugt
  "title": "Krapfen mit Kühlschrankgare",
  "description": "Kurzbeschreibung in ein bis drei Sätzen.",   // optional
  "base_servings": 14,                 // Menge, auf die sich alle Zutatenmengen beziehen
  "servings_unit": "Stück",            // optional, Standard "Portionen"
  "tags": ["Hefeteig", "Frittiert"],   // optional
  "source": {                          // empfohlen: Herkunft des Rezepts
    "name": "Titel des Buchs oder Name der Website",
    "url": "https://…",                //   Webrezepte: Link zum Original
    "author": "…",                     //   optional
    "isbn": "978-3-…",                 //   Bücher: ISBN
    "page": "112",                     //   Bücher: Seite
    "note": "Zucker reduziert"         //   optional, eigene Abwandlungen
  },
  "ingredients": [ … ],
  "steps": [ … ],
  "notes": ["Tipp 1", "Tipp 2"]        // optional, Liste von Texten (ein einzelner Text geht auch)
}
```

### Quelle (`source`)

Alle Felder sind optional, aber mindestens `name` oder `url` sollte gesetzt sein, wenn das Rezept nicht von dir stammt. Für **Webrezepte** reicht die `url`. Für **Bücher** Titel (`name`), `author`, `isbn` und `page`, damit du das Rezept im Buch wiederfindest. Die App zeigt die Quelle unter dem Titel, ein Link öffnet das Original. Kurzform: `"source": "https://…"` oder `"source": "Buchtitel"`. Beim Einfügen in der App kannst du die Quelle auch in einem eigenen Feld ergänzen, falls sie im JSON fehlt.

### Zutaten (`ingredients`)

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | ja | Kurze, eindeutige Kennung, z. B. `"0001"`. Wird im Schritttext als `{0001}` verwendet. |
| `name` | ja | z. B. `"Weizenmehl Type 550"` |
| `amount` | ja | Zahl für `base_servings`, z. B. `500` oder `1.5`. `null` = „nach Bedarf“. |
| `unit` | ja | `"g"`, `"ml"`, `"l"`, `"EL"`, `"TL"`, `"Päckchen"`, `"Prise"` … Leerer Text `""` für Stückzahlen (z. B. 2 Eier). |
| `note` | nein | Zusatz, z. B. `"kalt"`, `"weich"`. |
| `scalable` | nein | `false`, wenn die Menge beim Umrechnen gleich bleiben soll (z. B. Frittieröl). Standard `true`. |
| `group` | nein | Überschrift in der Zutatenliste, z. B. `"Teig"`, `"Füllung"`. |

Gerundet wird beim Umrechnen so: g und ml ab 10 auf ganze Zahlen, darunter auf eine Nachkommastelle. kg und l auf zwei Nachkommastellen. Alle anderen Einheiten (EL, Päckchen, Stück …) auf ½.

### Schritte (`steps`)

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | nein | Eindeutige Kennung, z. B. `"s1"`. Wird sonst durchnummeriert. Bitte setzen, damit abgehakte Schritte und Timer nach einer Rezeptänderung noch passen. |
| `title` | ja | Kurzer Titel, z. B. `"Kühlschrankgare"`. |
| `content` | ja | Beschreibung mit Platzhaltern (siehe unten). |
| `type` | ja | `"aktiv"` = du arbeitest, `"warten"` = Teig geht, Kühlschrank, Ofen läuft allein. |
| `duration_min` | nein | Dauer in **Sekunden**. Bei einer Spanne die untere Grenze. |
| `duration_max` | nein | Obere Grenze in **Sekunden**, nur bei Spannen (z. B. Gare 75–90 Min.). |
| `repeat` | nein | Wie oft der Schritt hintereinander gemacht wird (z. B. `3` Ladungen frittieren). Der Zeitplan rechnet die Dauer mal `repeat`. |

Umrechnung: 1 Min. = 60, 1 Std. = 3600. Beispiele: 4½ Min. = `270`, 2½ Std. = `9000`, 12 Std. = `43200`.

### Platzhalter im Schritttext

| Schreibweise | Anzeige bei 7 statt 14 Stück | Zweck |
|---|---|---|
| `{0001}` | **250 g** Weizenmehl Type 550 | Zutat mit skalierter Menge und Name, antippbar |
| `{0001:menge}` | **250 g** | Nur die Menge, z. B. „die restlichen {0011:menge} Marmelade“ |
| `{~14 Stück}` | **7 Stück** | Freie Menge, die mitskaliert wird, aber keine Zutat ist |

Zahlen ohne Platzhalter (Temperaturen, Stückgewichte wie „70 g“, Zeiten) bleiben unverändert.

## Prompt-Baustein für einen KI-Chat

Diesen Text zusammen mit dem Rezept (Link, Foto oder abgetippt) in den Chat geben. Die Antwort mit „＋“ in der App einfügen.

````text
Wandle das folgende Rezept in JSON nach diesem Schema um. Gib NUR einen ```json-Codeblock aus, ohne Erklärungen.

Schema:
{
  "schema_version": 1,
  "id": "kebab-case-aus-dem-titel-ohne-umlaute",
  "title": "…",
  "description": "1–3 Sätze",
  "base_servings": Zahl,
  "servings_unit": "Portionen" | "Stück" | …,
  "tags": ["…"],
  "source": { "name": "Buchtitel oder Website", "url": "https://… (bei Webrezepten)", "author": "…", "isbn": "… (bei Büchern)", "page": "… (bei Büchern)", "note": "optional: Abwandlungen" },
  "ingredients": [
    { "id": "0001", "name": "…", "amount": Zahl oder null, "unit": "g" | "ml" | "l" | "EL" | "TL" | "Päckchen" | "Prise" | "" , "note": "optional", "scalable": true, "group": "optional" }
  ],
  "steps": [
    { "id": "s1", "title": "kurz", "content": "Text mit {0001}-Platzhaltern", "type": "aktiv" | "warten", "duration_min": Sekunden, "duration_max": Sekunden (nur bei Spannen), "repeat": Zahl (nur wenn > 1) }
  ],
  "notes": ["…"]
}

Regeln:
- Sprache Deutsch. Mengen metrisch, Gramm bevorzugt. Dezimalpunkt in JSON (1.5, nicht 1,5).
- Zutaten-IDs vierstellig fortlaufend: "0001", "0002", …
- Jede Zutat, die in einem Schritt verwendet wird, im Schritttext als {ID} einsetzen, statt Menge und Name auszuschreiben. Nur die Menge: {ID:menge}.
- Mengen im Text, die mit der Portionszahl skalieren, aber keine Zutat sind (z. B. Anzahl Teiglinge), als {~14 Stück} schreiben. Temperaturen, Stückgewichte und Zeiten normal ausschreiben.
- Dauern immer in Sekunden. Spannen („12–18 Std.“) als duration_min und duration_max. Schritte ohne erkennbare Dauer: realistisch schätzen und in notes erwähnen, welche Dauern geschätzt sind.
- type "warten", wenn man in dieser Zeit nichts tun muss (Gehen, Kühlen, Backen im Ofen ohne Eingreifen), sonst "aktiv".
- Wiederholte Arbeitsgänge (z. B. in Ladungen backen) als ein Schritt mit "repeat".
- Frittieröl und andere Mengen, die nicht von der Portionszahl abhängen: "scalable": false.
- Tipps und Hinweise in "notes".
- "source" immer ausfüllen, wenn die Herkunft bekannt ist. Bei einem Webrezept den vollständigen Link der Seite in "url" übernehmen (auch wenn ich nur den Link geschickt habe). Bei einem Buch Titel, Autor, ISBN und Seite, soweit bekannt. Wenn ich das Rezept abgewandelt habe oder du etwas angepasst hast, das kurz in "source.note" vermerken. Ist die Quelle unbekannt, "source" weglassen und nichts erfinden.

Rezept:
<HIER DAS REZEPT EINFÜGEN>
````

## Prüfung beim Einfügen

Die App prüft jedes eingefügte Rezept und zeigt verständliche Fehler, z. B. „Schritt 3: Platzhalter {0007} verweist auf keine Zutat.“ Kleine Abweichungen werden still korrigiert: fehlende `id`, `notes` als einzelner Text, Mengen als Text mit Komma (`"1,5"`) und ein Markdown-Codeblock um das JSON.
