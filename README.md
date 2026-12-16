# Rezepte – Kochen mit Timern und Zeitplan

Eine Web-App (PWA), die Rezepte Schritt für Schritt aufbereitet, mit Portionsregler, eingebauten Timern und (ab Etappe 2) einem Zeitplan. Sie läuft im Browser, lässt sich auf Android und iPad wie eine App auf den Homescreen legen und funktioniert offline.

**Adresse nach der Veröffentlichung:** https://keiranantilles.github.io/Rezept-app/

## Stand

| Etappe | Inhalt | Status |
|---|---|---|
| 1 | Rezeptansicht, Portionsregler, Timer, PWA-Grundgerüst, Rezeptformat | ✅ |
| 2 | Zeitplan (Start- oder Fertigzeit), Spannen, aktiv/warten, .ics-Export | ✅ |
| 3 | Kochmodus mit großer Schrift, Wischen, Wake Lock, abgehakte Schritte | offen |
| 4 | Rezeptverwaltung mit Google Drive, Offline-Cache, Import/Export | offen |

Bis Etappe 4 gibt es das Krapfen-Beispiel und Rezepte, die du über „＋“ einfügst. Eingefügte Rezepte bleiben nur auf dem jeweiligen Gerät.

## Zeitplan

Im Rezept auf **🕒 Zeitplan** tippen. Wähle **„Fertig sein um“** oder **„Anfangen um“**, dazu Tag und Uhrzeit.

- **Spannen:** Hat ein Schritt eine Spanne (z. B. Kühlschrankgare 12–18 Std.), erscheinen die Uhrzeiten als Zeitfenster. Bei „Fertig sein um“ werden die Fenster nach vorne breiter: Du siehst, wann du frühestens anfangen kannst (falls alles lange dauert) und wann spätestens (falls alles zügig geht). Bei „Anfangen um“ werden sie nach hinten breiter.
- **Aktiv und Warten:** Blaue Schritte sind Arbeit, lila Schritte Wartezeit. **„Nur Küchenzeiten“** fasst aufeinanderfolgende Arbeitsschritte zu Blöcken zusammen, damit du siehst, wann du wirklich in der Küche sein musst. 🌙 markiert Zeiten zwischen 22 und 6 Uhr.
- **Kalender:** 📅 neben einem Schritt exportiert ihn als Kalendereintrag (.ics), der Button unten den ganzen Plan. Aktive Schritte erinnern zum (frühesten) Beginn, Warteschritte zum frühesten Ende der Wartezeit. Die Zeitfenster stehen in der Beschreibung. Auf iPad und Android öffnet sich das Teilen-Menü (dort „Kalender“ wählen) oder direkt der Dialog „Zum Kalender hinzufügen“. Am PC wird die Datei heruntergeladen. Ein Doppelklick fügt sie in Outlook oder den Windows-Kalender ein.
- Der zuletzt gewählte Plan wird pro Rezept auf dem Gerät gemerkt.

## Rezeptformat

Siehe [docs/rezeptformat.md](docs/rezeptformat.md), dort steht auch ein Prompt-Baustein für einen KI-Chat.

## Technik und warum

- **Vite + TypeScript:** schneller Build, Typprüfung, statische Dateien als Ergebnis, die überall gehostet werden können.
- **Preact:** Komponenten mit JSX wie bei React, aber nur ca. 4 KB groß. Die App bleibt klein und lädt auf dem Handy schnell, ohne dass Oberfläche von Hand zusammengebaut werden muss.
- **vite-plugin-pwa (Workbox):** erzeugt Manifest und Service Worker, damit die App installierbar ist und offline läuft.
- **Vitest:** Tests für die Logik (Skalierung, Timer, später Zeitplan und Sync).
- Kein Backend. Alles läuft im Browser.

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

Gut zu wissen auf dem iPad:

- **Ton:** Der Alarmton folgt der Medienlautstärke. Ist sie ganz leise, hörst du nichts. Er spielt erst, nachdem du einmal in die App getippt hast.
- **Benachrichtigungen verwalten:** iPad-**Einstellungen → Mitteilungen → Rezepte**. Ein aktiver **Fokus** (z. B. „Nicht stören“, Mond-Symbol im Kontrollzentrum) unterdrückt sie.
- **Bildschirm anlassen:** Ab Etappe 3 hält der Kochmodus den Bildschirm wach (ab iPadOS 18.4). Wenn das nicht klappt: **Einstellungen → Anzeige & Helligkeit → Automatische Sperre** z. B. auf „Nie“ stellen, solange du kochst.
- **Vibration** gibt es auf dem iPad nicht.

## Auf Android installieren

1. Die Adresse in **Chrome** öffnen.
2. Menü **⋮** oben rechts → **„App installieren“** bzw. **„Zum Startbildschirm hinzufügen“**. Oft erscheint auch von selbst ein Hinweis unten.
3. Beim ersten Timer fragt die App nach Benachrichtigungen, mit **Zulassen** bestätigen (oder über **ⓘ** in der App).
4. Damit Timer im Hintergrund möglichst zuverlässig melden: Android-**Einstellungen → Apps → Chrome → Akku** auf **„Nicht eingeschränkt“** stellen. Die genaue Bezeichnung hängt vom Hersteller ab.

## Was Timer im Hintergrund können (ehrlich)

Timer speichern ihre **Endzeit**, sie zählen nicht herunter. Neuladen, Schließen und Wiederöffnen sind darum kein Problem: Die Restzeit stimmt sofort wieder, und ein Timer, der in der Zwischenzeit abgelaufen ist, klingelt beim Öffnen sofort.

Für Alarme, während die App **nicht** im Vordergrund ist, gibt es harte Grenzen. Eine Web-App ohne Server kann keine Benachrichtigung „für 14:35 Uhr“ beim System hinterlegen. Diese Funktion (Notification Triggers) gab es nur als Experiment in Chrome, sie wurde eingestellt. Push-Nachrichten bräuchten einen eigenen Server. Die App kann also nur Alarm geben, solange der Browser sie noch rechnen lässt:

| Situation | Android (Chrome) | iPad (Safari, Home-Bildschirm) |
|---|---|---|
| App offen, Bildschirm an | Ton, Vibration, Benachrichtigung pünktlich | Ton und Benachrichtigung pünktlich |
| Andere App im Vordergrund | meist Benachrichtigung, eventuell bis ca. 1 Min. später | nichts, bis du zurückkommst |
| Bildschirm gesperrt | manchmal, nicht garantiert | nichts, bis du zurückkommst |
| Rückkehr in die App | abgelaufene Timer klingeln sofort | abgelaufene Timer klingeln sofort |

Darum:

- **Beim aktiven Kochen** die App offen lassen. Ab Etappe 3 hält der Kochmodus den Bildschirm an.
- **Für lange Wartezeiten** (Kühlschrankgare, Stockgare) den Schritt im Zeitplan als Kalendereintrag (.ics) exportieren. Der Kalender erinnert zuverlässig, auch wenn die App zu ist.

## Google Drive einrichten

Folgt mit Etappe 4 (Schritt-für-Schritt-Anleitung für die Google Cloud Console).

## Lizenz

MIT, siehe [LICENSE](LICENSE).
