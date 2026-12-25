# Rezepte – Kochen mit Timern und Zeitplan

Eine Web-App (PWA), die Rezepte Schritt für Schritt aufbereitet, mit Portionsregler, eingebauten Timern und (ab Etappe 2) einem Zeitplan. Sie läuft im Browser, lässt sich auf Android und iPad wie eine App auf den Homescreen legen und funktioniert offline.

**Adresse nach der Veröffentlichung:** https://keiranantilles.github.io/Rezept-app/

## Stand

| Etappe | Inhalt | Status |
|---|---|---|
| 1 | Rezeptansicht, Portionsregler, Timer, PWA-Grundgerüst, Rezeptformat | ✅ |
| 2 | Zeitplan (Start- oder Fertigzeit), Spannen, aktiv/warten, .ics-Export | ✅ |
| 3 | Kochmodus mit großer Schrift, Wischen, Wake Lock, abgehakte Schritte | ✅ |
| 4 | Rezeptverwaltung mit Google Drive, Offline-Speicher, Import/Export | ✅ |
| 5 | Android-App mit Timern, die auch bei gesperrtem Handy klingeln | ✅ |

Die Rezepte liegen auf jedem Gerät (auch offline nutzbar) und werden mit einem Ordner in Google Drive abgeglichen (☁ oben in der Kopfzeile).

## Zeitplan

Der Zeitplan steht direkt über der Zubereitung. Zugeklappt zeigt er die wichtigste Uhrzeit, ein Tipp klappt ihn auf. Wähle **„Fertig sein um“** oder **„Anfangen um“**, dazu Tag und Uhrzeit. Die Uhrzeit jedes Schritts steht dann oben in seiner Karte (🕒), am Ende die Fertigzeit.

- **Spannen:** Hat ein Schritt eine Spanne (z. B. Kühlschrankgare 12–18 Std.), erscheinen die Uhrzeiten als Zeitfenster. Bei „Fertig sein um“ werden die Fenster nach vorne breiter: Du siehst, wann du frühestens anfangen kannst (falls alles lange dauert) und wann spätestens (falls alles zügig geht). Bei „Anfangen um“ werden sie nach hinten breiter.
- **Aktiv und Warten:** Blaue Schritte sind Arbeit, lila Schritte Wartezeit. **„Wann muss ich in die Küche?“** fasst aufeinanderfolgende Arbeitsschritte zu Blöcken zusammen, damit du siehst, wann du wirklich in der Küche sein musst. 🌙 markiert Zeiten zwischen 22 und 6 Uhr.
- **Kalender:** 📅 in einer Schrittkarte exportiert diesen Schritt als Kalendereintrag (.ics), „Alles in den Kalender“ den ganzen Plan. Aktive Schritte erinnern zum (frühesten) Beginn, Warteschritte zum frühesten Ende der Wartezeit. Die Zeitfenster stehen in der Beschreibung. Auf iPad und Android öffnet sich das Teilen-Menü (dort „Kalender“ wählen) oder direkt der Dialog „Zum Kalender hinzufügen“. Am PC wird die Datei heruntergeladen. Ein Doppelklick fügt sie in Outlook oder den Windows-Kalender ein.
- Der zuletzt gewählte Plan wird pro Rezept auf dem Gerät gemerkt.

## Kochmodus

Im Rezept oben auf **👩‍🍳 Kochmodus starten** tippen.

- Ein Schritt pro Bildschirm in großer Schrift, mit Timer-Knopf und der geplanten Uhrzeit aus dem Zeitplan.
- **Weiter und zurück:** nach links oder rechts wischen, die Pfeile unten oder am PC die Pfeiltasten. Die Striche oben zeigen alle Schritte, erledigte sind ausgefüllt, Warteschritte gestrichelt. Ein Tipp springt zu dem Schritt.
- **✓ Erledigt, weiter** hakt den Schritt ab und springt zum nächsten offenen. Abhaken geht auch in der normalen Rezeptansicht.
- **Zutaten:** Der Knopf oben rechts oder ein Tipp auf eine Zutat im Text zeigt die Zutatenliste (mit der aktuellen Portionszahl).
- **Bildschirm bleibt an**, solange ein Rezept offen ist, in der Rezeptansicht und im Kochmodus (dort steht oben „☀ bleibt an“). In der Rezeptliste geht er wie gewohnt aus. Das klappt auf Android, am PC und auf dem iPad ab iPadOS 18.4.
- Der Fortschritt (abgehakte Schritte, aktueller Schritt) bleibt gespeichert, auch nach Neuladen. Mit Google Drive verbunden gilt er **auf allen deinen Geräten** (siehe „Wie der Abgleich funktioniert“). Nach zwei Wochen ohne Änderung wird er verworfen. „Abhaken zurücksetzen“ in der Rezeptansicht fängt neu an.

## Mehrere Rezepte gleichzeitig

- **Verschiedene Rezepte:** Einfach im nächsten Rezept den Kochmodus starten. Oben im Kochmodus erscheint dann eine Leiste mit allen laufenden Rezepten, ein Tipp wechselt hin und her. Klingelt ein Timer, wird sein Rezept in der Leiste rot (⏰).
- **Dasselbe Rezept mehrmals** (z. B. zwei Ladungen Krapfen versetzt): In der Rezeptansicht **＋ Noch einmal parallel kochen** tippen. Jeder Durchgang hat eigene Haken, eigene Timer und eine eigene Portionszahl (im Kochmodus unter „Zutaten“). Weitere Durchgänge heißen „(2)“, „(3)“ …
- Auf der Startseite steht **Läuft gerade** mit allen offenen Durchgängen. ✕ beendet einen Durchgang.
- **Nebeneinander anzeigen** (iPad, Android-Tablet, Surface, PC): Mit **◫** siehst du zwei bis vier Rezepte gleichzeitig. Den Knopf gibt es in der Kopfzeile, in jedem Rezept, unter „Läuft gerade“ und in der Leiste im Kochmodus. **＋ Rezept dazu** öffnet eine weitere Spalte, ⇄ wechselt das Rezept einer Spalte, ✕ schließt sie. Jede Spalte scrollt für sich und kann das Rezept oder den Kochmodus zeigen. Im Hochformat stehen zwei Spalten nebeneinander, weitere darunter. Auf dem Handy stehen die Rezepte untereinander.
- Bei Timern aus mehreren Rezepten steht der Rezeptname in der Timerleiste.

## Gehzeit nach Raumtemperatur

Bei Hefeteig stellst du die **🌡 Raumtemperatur** ein (in der Rezeptansicht über der Zubereitung oder im Kochmodus beim Gehschritt). Je 5 °C wärmer halbiert sich die Gehzeit, je 5 °C kälter verdoppelt sie sich. Zeitplan und Timer rechnen automatisch mit der angepassten Zeit, die Zeit aus dem Rezept steht daneben. Kühlschrankgare bleibt unverändert. Die Einstellung gilt für alle Rezepte auf diesem Gerät. Welche Schritte betroffen sind, steht in [docs/rezeptformat.md](docs/rezeptformat.md#gehzeit-und-raumtemperatur).

## Rezeptliste nach Kategorien

Die Liste ist nach Kategorien gruppiert (Kochen, Backen › Kuchen, Backen › Brot, Eis …). Die Knöpfe über der Liste filtern. Die Kategorie steht im Rezept (`category`, `subcategory`). Fehlt sie, rät die App aus Tags und Titel. Ändern geht in der Rezeptansicht mit einem Tipp auf 🏷.

## Kochbegriffe

Begriffe wie „andünsten“ oder „unterheben“ sind in den Schritten blau gepunktet unterstrichen. Ein Tipp darauf zeigt eine kurze Erklärung, auch im Kochmodus und ohne Internet. Die App erkennt die Begriffe selbst, am Rezept ändert sich nichts. Die Liste steht in `src/lib/glossary.ts`.

## Videos

Zu jedem Schritt und zum ganzen Rezept kannst du Videos hinterlegen, etwa wie man Baguette formt. In YouTube auf **Teilen → Link kopieren** tippen, in der Rezeptansicht beim Schritt auf **＋ Video** und den Link einfügen. Name und Startzeit sind freiwillig, ✎ ändert oder entfernt ein Video.

- Das Video lädt erst nach dem Tipp auf ▶ und braucht Internet. Im Kochmodus steht der Knopf beim jeweiligen Schritt.
- Manche Videos erlauben das Abspielen nur bei YouTube selbst. Dafür gibt es **In YouTube öffnen**.
- Die Links stehen im Rezept und kommen über Google Drive auf alle Geräte. App-Fassungen vor 1.0.6 kennen Videos nicht und entfernen sie, wenn du ein Rezept dort änderst. Deshalb die Android-App zuerst aktualisieren.

## Rezepte per Link übernehmen (Android-App)

In der Android-App auf **＋** tippen, den Link einer Rezeptseite einfügen und **Rezept auslesen** wählen. Die App liest die Rezeptdaten, die viele Seiten für Suchmaschinen hinterlegen (schema.org/Recipe). Vor dem Speichern erscheint alles zum Prüfen und Ändern: Zutaten, Schritte, Zeiten und Kategorie.

- Schneller geht es über **Teilen**: In der Chefkoch-App oder im Browser auf Teilen tippen und **Rezepte** wählen. Die App liest den Link dann sofort aus.
- Getestet mit gutekueche.at, lecker.de und emmikochteinfach.de.
- Zeiten, Schritttitel und „Aktiv/Warten“ leitet die App aus dem Text ab. Bitte kurz kontrollieren.
- Steht im Text eine Menge direkt vor einer Zutat („200 ml Kokosmilch“), rechnet die App sie bei anderer Portionszahl mit um.
- Manche Seiten haben keine solchen Daten oder sperren Apps aus. Dann hilft der Weg über einen KI-Chat (siehe unten).
- Im Browser und auf dem iPad geht das nicht, weil Browser den Zugriff auf fremde Seiten sperren.

## Rezeptformat

Siehe [docs/rezeptformat.md](docs/rezeptformat.md), dort steht auch ein Prompt-Baustein für einen KI-Chat.

## Technik und warum

- **Vite + TypeScript:** schneller Build, Typprüfung, statische Dateien als Ergebnis, die überall gehostet werden können.
- **Preact:** Komponenten mit JSX wie bei React, aber nur ca. 4 KB groß. Die App bleibt klein und lädt auf dem Handy schnell, ohne dass Oberfläche von Hand zusammengebaut werden muss.
- **vite-plugin-pwa (Workbox):** erzeugt Manifest und Service Worker, damit die App installierbar ist und offline läuft.
- **Vitest:** Tests für die Logik (Skalierung, Timer, Zeitplan, Drive-Abgleich mit nachgebautem Drive).
- **IndexedDB (idb):** Rezepte auf dem Gerät, damit die App ohne Internet funktioniert.
- **Google Identity Services + Drive-REST-API:** Anmeldung und Abgleich direkt aus dem Browser.
- **Capacitor:** verpackt dieselbe App als Android-App. Kleine Java-Bausteine stellen die Alarme und melden bei Google an.
- Kein Backend. Alles läuft auf dem Gerät.

## Lokal entwickeln

Voraussetzung: [Node.js](https://nodejs.org/) ab Version 20.

```bash
npm install
npm run dev        # Entwicklungsserver auf http://localhost:5173
npm test           # Tests
npm run build      # fertige Dateien in dist/
npm run preview    # gebaute Version auf http://localhost:4173 ansehen
```

Zum Testen auf dem Handy im selben WLAN: `npm run dev -- --host` und die angezeigte Netzwerkadresse öffnen. Benachrichtigungen und Service Worker funktionieren dort allerdings nur über HTTPS, also am besten mit der veröffentlichten Version testen.

## Veröffentlichen auf GitHub Pages

Einmalig einrichten:

1. Im Repo auf GitHub **Settings → Pages** öffnen.
2. Bei **Build and deployment → Source** den Eintrag **GitHub Actions** wählen.

Danach wird die App bei jedem Push auf `main` automatisch getestet, gebaut und veröffentlicht (siehe `.github/workflows/deploy.yml`). Den Fortschritt siehst du im Reiter **Actions**. Nach ein bis zwei Minuten ist die neue Version unter der Adresse oben erreichbar.

Updates kommen von selbst: Die installierte App lädt die neue Version beim nächsten Öffnen im Hintergrund und nutzt sie ab dem nächsten Start.

## Auf dem iPad installieren

Auf dem iPad müssen Web-Apps über **Safari** zum Home-Bildschirm hinzugefügt werden. Erst dann laufen sie im Vollbild und dürfen Benachrichtigungen schicken.

1. **Safari** öffnen (der Kompass auf blauem Grund) und die Adresse oben eingeben.
2. Oben rechts neben der Adressleiste auf das **Teilen-Symbol** tippen (ein Quadrat mit Pfeil nach oben). Bei neueren iPadOS-Versionen steckt es eventuell hinter dem Menü mit den drei Punkten **···**.
3. In der Liste nach unten scrollen und **„Zum Home-Bildschirm“** wählen.
4. Falls ein Schalter **„Als Web-App öffnen“** erscheint, eingeschaltet lassen. Den Namen „Rezepte“ bestätigen und **Hinzufügen** tippen.
5. Die App ab jetzt immer über das neue Symbol auf dem Home-Bildschirm öffnen, nicht über Safari. Für iPadOS sind das zwei getrennte Apps mit eigenem Speicher.
6. In der App oben auf **ⓘ** tippen, dann **„Benachrichtigungen erlauben“** und mit **Erlauben** bestätigen. Mit **„Testalarm“** prüfst du Ton und Benachrichtigung.

### iPad: System-Timer über Kurzbefehle (optional)

Eine Web-App darf auf dem iPad im Hintergrund nicht klingeln (siehe unten). Als Umweg kann die App bei jedem Timerstart zusätzlich den Timer der **Uhr-App** stellen, über einen Kurzbefehl. Der klingelt zuverlässig, auch bei gesperrtem iPad.

Einmalig einrichten (die Bezeichnungen können je nach iPadOS-Version leicht abweichen):

1. Die App **Kurzbefehle** öffnen (vorinstalliert, Symbol mit zwei überlappenden Formen; falls gelöscht: kostenlos im App Store).
2. Oben auf **＋** tippen, um einen neuen Kurzbefehl anzulegen.
3. Oben auf den Namen tippen → **Umbenennen** → `Rezept-Timer` eingeben. Genau diesen Namen erwartet die App, Groß- und Kleinschreibung zählen.
4. Unten bzw. rechts in der Suche **„Timer starten“** eingeben und die Aktion (Uhr-Symbol) antippen.
5. In der Aktion auf die blaue Dauer tippen und als Variable **„Kurzbefehleingabe“** wählen. Dann auf die Einheit (**Minuten**) tippen und **Sekunden** wählen.
6. Falls die Aktion fragt, welche Eingabe der Kurzbefehl empfängt: **Text** muss erlaubt sein.
7. Mit **Fertig** speichern.
8. In der Rezepte-App oben auf **ⓘ** tippen, **„System-Timer über Kurzbefehle stellen“** einschalten und **„Kurzbefehl testen (10 Sek.)“** tippen. Beim ersten Mal fragt iPadOS, ob die App Kurzbefehle öffnen darf: **Öffnen** bzw. **Erlauben**.

Danach wechselt das iPad bei jedem Timerstart kurz in die Kurzbefehle-App und stellt den Uhr-Timer. Wechsle dann zurück in die Rezepte-App, z. B. mit dem Link oben links oder der App-Übersicht. Der Timer in der Rezepte-App läuft parallel weiter. Seit iPadOS 17 kann die Uhr-App mehrere Timer gleichzeitig führen.

Gut zu wissen auf dem iPad:

- **Ton:** Der Alarmton folgt der Medienlautstärke. Ist sie ganz leise, hörst du nichts. Er spielt erst, nachdem du einmal in die App getippt hast.
- **Benachrichtigungen verwalten:** iPad-**Einstellungen → Mitteilungen → Rezepte**. Ein aktiver **Fokus** (z. B. „Nicht stören“, Mond-Symbol im Kontrollzentrum) unterdrückt sie.
- **Bildschirm anlassen:** Ein offenes Rezept hält den Bildschirm wach (ab iPadOS 18.4). Wenn das nicht klappt: **Einstellungen → Anzeige & Helligkeit → Automatische Sperre** z. B. auf „Nie“ stellen, solange du kochst.
- **Vibration** gibt es auf dem iPad nicht.

## Android-App (empfohlen für das Handy)

Die Android-App sieht aus wie die Web-App. Der Unterschied: Ihre Timer stellt das Android-System wie einen Wecker. Sie klingeln auch bei gesperrtem Handy, bei geschlossener App und nach einem Neustart. Auf dem Sperrbildschirm erscheint der Alarm mit einem großen „Aus“-Knopf.

**Installieren** (ab Android 8):

1. Die Datei `Rezepte.apk` auf dem Handy herunterladen und antippen.
2. Android fragt beim ersten Mal, ob Apps aus dieser Quelle installiert werden dürfen: **Einstellungen** → **Dieser Quelle vertrauen** (oder „Aus dieser Quelle zulassen“) einschalten, zurück, **Installieren**.
3. Play Protect warnt eventuell vor einer unbekannten App, weil sie nicht aus dem Play Store kommt: **Weitere Details** → **Trotzdem installieren**.
4. In der App auf **ⓘ** tippen und den **Testalarm** ausprobieren. Dabei Benachrichtigungen **zulassen** und das Handy sperren.

Die Rezepte kommen über Google Drive in die App (☁). Laufende Timer und abgehakte Schritte aus der Web-App werden nicht übernommen. Die alte Verknüpfung aus Chrome kannst du danach entfernen, damit Timer nicht doppelt angelegt werden.

**Aktualisieren:** Die Android-App aktualisiert sich nicht von selbst. Eine neue `Rezepte.apk` einfach darüber installieren, die Daten bleiben erhalten.

### Google-Anmeldung in der Android-App

Google sperrt die Browser-Anmeldung in eingebetteten Ansichten, deshalb meldet sich die App über die Google-Dienste des Handys an. Dafür muss Google die App einmalig kennen. Im selben Google-Cloud-Projekt wie unter [Google Drive einrichten](#google-drive-einrichten):

1. https://console.cloud.google.com/auth/clients öffnen → „Client erstellen“.
2. Anwendungstyp **Android**, Name „Rezepte Android“.
3. Paketname: `io.github.keiranantilles.rezepte`
4. SHA-1-Zertifikatfingerabdruck: `C8:D3:DE:76:AD:A2:6B:A2:93:58:E0:9F:CA:5F:65:C8:F1:F2:7E:23`
5. „Erstellen“. Die angezeigte Client-ID wird nirgends eingetragen. Es kann einige Minuten dauern, bis die Anmeldung klappt.

Der bestehende Web-Client bleibt, ihn brauchen Browser und iPad weiterhin.

### Für Entwickler

`npm run android:sync` (Node ab Version 24) baut die Web-App und kopiert sie nach `android/`. Der GitHub-Ablauf „Android-App“ baut daraus ein unsigniertes APK und testet es auf einem Emulator. Der Signatur-Schlüssel liegt bewusst nicht im Repository: Wer ihn hat, könnte gefälschte Updates ausgeben.

## Auf Android als Web-App installieren

1. Die Adresse in **Chrome** öffnen.
2. Menü **⋮** oben rechts → **„App installieren“** bzw. **„Zum Startbildschirm hinzufügen“**. Oft erscheint auch von selbst ein Hinweis unten.
3. Beim ersten Timer fragt die App nach Benachrichtigungen, mit **Zulassen** bestätigen (oder über **ⓘ** in der App).
4. Damit Timer im Hintergrund möglichst zuverlässig melden: Android-**Einstellungen → Apps → Chrome → Akku** auf **„Nicht eingeschränkt“** stellen. Die genaue Bezeichnung hängt vom Hersteller ab.

## Was Timer im Hintergrund können (ehrlich)

Timer speichern ihre **Endzeit**, sie zählen nicht herunter. Neuladen, Schließen und Wiederöffnen sind darum kein Problem: Die Restzeit stimmt sofort wieder, und ein Timer, der in der Zwischenzeit abgelaufen ist, klingelt beim Öffnen sofort.

Die folgenden Grenzen gelten für die Web-App. Die [Android-App](#android-app-empfohlen-für-das-handy) hat sie nicht.

Für Alarme, während die App **nicht** im Vordergrund ist, gibt es harte Grenzen. Eine Web-App ohne Server kann keine Benachrichtigung „für 14:35 Uhr“ beim System hinterlegen. Diese Funktion (Notification Triggers) gab es nur als Experiment in Chrome, sie wurde eingestellt. Push-Nachrichten bräuchten einen eigenen Server. Die App kann also nur Alarm geben, solange der Browser sie noch rechnen lässt:

| Situation | Android (Chrome) | iPad (Safari, Home-Bildschirm) |
|---|---|---|
| App offen, Bildschirm an | Ton, Vibration, Benachrichtigung pünktlich | Ton und Benachrichtigung pünktlich |
| Andere App im Vordergrund | meist Benachrichtigung, eventuell bis ca. 1 Min. später | nichts, bis du zurückkommst |
| Bildschirm gesperrt | manchmal, nicht garantiert | nichts, bis du zurückkommst |
| Rückkehr in die App | abgelaufene Timer klingeln sofort | abgelaufene Timer klingeln sofort |

Darum:

- **Beim aktiven Kochen** die App im Kochmodus offen lassen, der Bildschirm bleibt dann an.
- **Für lange Wartezeiten** (Kühlschrankgare, Stockgare) den Schritt im Zeitplan als Kalendereintrag (.ics) exportieren. Der Kalender erinnert zuverlässig, auch wenn die App zu ist.

## Google Drive einrichten

Damit die App auf Google Drive zugreifen darf, muss sie einmalig bei Google angemeldet werden. Das geht nur mit deinem Google-Konto und dauert etwa 15 Minuten. Am besten an einem Computer.

1. **Projekt anlegen:** https://console.cloud.google.com/projectcreate öffnen, Name „Rezept-App“, „Erstellen“. Danach oben links prüfen, dass „Rezept-App“ ausgewählt ist.
2. **Drive einschalten:** https://console.cloud.google.com/apis/library/drive.googleapis.com öffnen und „Aktivieren“ (Enable) klicken.
3. **App beschreiben:** https://console.cloud.google.com/auth/overview → „Jetzt starten“ (Get started).
   - App-Name „Rezept-App“, Support-E-Mail: deine Adresse.
   - Zielgruppe (Audience): **Extern** (External). Nicht „Personal“ wählen, sonst kann nur dein eigenes Konto die App nutzen.
   - Kontakt-E-Mail: deine Adresse, Bedingungen ankreuzen, „Erstellen“.
4. **Wer die App nutzen darf:** https://console.cloud.google.com/auth/audience → Status bleibt „Testen“ (Testing). Unter „Testnutzer“ (Test users) → „Nutzer hinzufügen“ (Add users) deine Google-Adresse und die der Familie eintragen. Bis zu 100 Personen sind möglich.
5. **Client-ID erstellen:** https://console.cloud.google.com/auth/clients → „Client erstellen“ (Create client).
   - Anwendungstyp **Webanwendung** (Web application), Name „Rezept-App“.
   - „Autorisierte JavaScript-Quellen“ (Authorized JavaScript origins): `https://keiranantilles.github.io` (ohne Schrägstrich am Ende). Wer lokal entwickelt, ergänzt `http://localhost:5173` und `http://localhost:4173`.
   - Weiterleitungs-URIs bleiben leer. „Erstellen“.
6. **Client-ID eintragen:** Die angezeigte Client-ID (endet auf `.apps.googleusercontent.com`) in [`src/config.ts`](src/config.ts) bei `GOOGLE_CLIENT_ID` eintragen. Sie ist nicht geheim. Den „Clientschlüssel“ (Client secret) braucht die App nicht, ihn nirgends eintragen.

**Erste Anmeldung in der App:** ☁ in der Kopfzeile → „Mit Google anmelden“. Google zeigt „Google hat diese App nicht überprüft“. Das ist bei privaten Apps im Testmodus normal: „Erweitert“ → „Weiter zu Rezept-App“ und den Zugriff auf Google Drive erlauben. Die App sucht dann den Ordner „Rezepte“ in „Meine Ablage“ und legt ihn an, falls es ihn nicht gibt. Die bisher eingefügten Rezepte werden hochgeladen.

**Gut zu wissen:**
- Eine Anmeldung gilt eine Stunde. Danach reicht ein Tipp auf „Jetzt abgleichen“; das Google-Fenster schließt sich meist sofort wieder. Im Testmodus fragt Google etwa alle 7 Tage erneut nach der Erlaubnis.
- Die App bekommt Zugriff auf das ganze Drive (anders lassen sich fremd angelegte Dateien und freigegebene Ordner nicht lesen), arbeitet aber nur im gewählten Ordner und in ihrer Datei für den Kochfortschritt.
- Abgemeldet und offline funktioniert die App weiter mit den Rezepten auf dem Gerät.

### Rezepte mit der Familie teilen

1. In Google Drive den Ordner „Rezepte“ mit Rechtsklick → „Freigeben“ an die Familienmitglieder freigeben, Rolle **Bearbeiter**.
2. Die Familienmitglieder müssen in der Google Cloud Console als Testnutzer eingetragen sein (Schritt 4 oben).
3. Sie öffnen die App, melden sich an, tippen auf ☁ → „Anderen Ordner wählen“ → „Für mich freigegeben“ und wählen den Ordner „Rezepte“.

### Wie der Abgleich funktioniert

- Jedes Rezept ist eine eigene Datei `<id>.json` im Ordner. Auch .json-Dateien, die jemand von Hand in den Ordner legt, erscheinen in der App (ungültige werden mit Hinweis übersprungen).
- Abgeglichen wird beim Öffnen der App, kurz nach jeder Änderung und mit „Jetzt abgleichen“.
- Wurde ein Rezept auf zwei Geräten geändert, gilt die neuere Fassung. Die andere bleibt als eigenes Rezept „Titel (Konflikt JJJJ-MM-TT HH-MM)“ erhalten, und die App zeigt einen Hinweis.
- Löschen verschiebt die Datei in den Drive-Papierkorb (30 Tage wiederherstellbar).
- **Kochfortschritt:** Abgehakte Schritte, laufende Kochdurchgänge, aktueller Schritt und Portionen gelten auf allen Geräten, die mit demselben Google-Konto angemeldet sind. Ein offenes Rezept sieht alle 10 Sekunden nach Änderungen.
  - Pro Schritt gilt der letzte Tipp. Ohne Internet oder nach Ablauf der Anmeldung geht das Kochen normal weiter; der Stand wird später zusammengeführt.
  - Gespeichert wird in der Datei „Rezepte-App Kochfortschritt.json“ in „Meine Ablage“, nicht im Ordner „Rezepte“. Wer den geteilten Ordner nutzt, sieht deinen Fortschritt also nicht.
- Timer und Raumtemperatur bleiben auf dem jeweiligen Gerät.
- Ein Rezept lässt sich unten in der Rezeptansicht als Datei exportieren.

## Lizenz

MIT, siehe [LICENSE](LICENSE).
