# WhatsApp-Bot für sheltify

Lädt Bilder, die in eine WhatsApp-Gruppe geschickt werden, in die sheltify-Medienbibliothek hoch und ordnet sie dem
Tier zu, dessen Name dabei steht. Die Bilder bekommen das Tag `WhatsApp`, erscheinen beim Tier unter dessen Medien und
werden als Bildersektion in den Tierartikel eingefügt. Unbekannte Namen werden als neues, unveröffentlichtes Tier angelegt.

Der Bot nutzt [Baileys](https://github.com/WhiskeySockets/Baileys) und meldet sich wie WhatsApp Web als verknüpftes Gerät
an. Das ist keine offizielle Schnittstelle von WhatsApp: Am besten eine eigene Nummer (z. B. eine günstige Prepaid-SIM)
für den Bot verwenden und diese in die Gruppe aufnehmen.

## So wird der Name erkannt

- **Bildunterschrift**: Steht der Name als Bildunterschrift, gehört das Bild (und alle Bilder, die zusammen damit
  geschickt wurden) zu diesem Tier. Das ist der sicherste Weg.
- **Eigene Nachricht**: Alle Bilder über einem Namen gehören zu ihm, bis hoch zum vorherigen Namen derselben Person. Ob
  sie als Galerie oder einzeln geschickt wurden, ist egal. Es zählt nur die Reihenfolge, nicht der zeitliche Abstand.
  Nach 10 Minuten Pause beginnt eine neue Serie.
- **Mehrere Galerien auf einmal weitergeleitet**: Dabei kommen die Namen beim Bot vor den Bildern an. Er wartet dann,
  bis 60 Sekunden nichts mehr kommt, und gibt die erste Galerie dem ersten Namen, die zweite dem zweiten und so weiter.
  Das geht nur, wenn es genau so viele Galerien wie Namen sind.
- **Nicht eindeutig**: Geht die Zahl der Galerien und Namen nicht auf, ordnet der Bot die Bilder nicht
  zu, sondern fragt in der Gruppe nach. Dann auf ein Bild jeder Galerie mit dem Namen antworten (Nachricht gedrückt
  halten → Antworten). Das gilt auch für die übrigen Bilder, die zusammen mit diesem geschickt wurden.
- Groß-/Kleinschreibung, Umlaute (`ä`/`ae`) und Satzzeichen sind egal. Der Name darf auch in einem Satz stehen
  („Bello beim Spaziergang“), solange nur ein Tier genannt wird.
- Gibt es mehrere Tiere mit dem Namen, gewinnt das noch nicht vermittelte, zuletzt geänderte.

## Überschrift über den Bildern

Nach dem Namen kann, mit Semikolon getrennt, eine Überschrift stehen: `Bello; im Winter 2026`. Der Bot legt den Text
hinter dem ersten Semikolon als H2-Überschrift direkt über der Bildersektion an. Das geht als eigene Nachricht, als
Bildunterschrift und als Antwort auf ein Bild. Der Tiername muss vor dem Semikolon stehen. Bilder desselben Tieres mit
verschiedenen Überschriften kommen in getrennte Bildersektionen.

## Neue Tiere

Passt ein Name zu keinem Tier, legt der Bot ein neues Tier an, sobald das erste Bild dazu hochgeladen wird. Das Tier
ist nicht veröffentlicht, hat den Status „tierheim“, die Tierart (falls in sheltify nur eine eingerichtet ist) und die
interne Notiz „Vom WhatsApp-Bot angelegt“. In der Gruppe antwortet der Bot „Neues Tier … angelegt“.

Als neuer Name zählt nur eine kurze Nachricht: ein bis drei Wörter, 2 bis 32 Zeichen, keine Frage, kein Link und keine
übliche Antwort wie „Danke“, „Süß“ oder „ok“. Ein Tippfehler im Namen erzeugt also ein neues Tier. Das lässt sich im
Admin löschen und die Bilder dem richtigen Tier zuordnen.

## Bildersektion im Artikel

Etwa eine Minute nach dem letzten hochgeladenen Bild eines Tieres fügt der Bot alle diese Bilder als eine Bildersektion
in den Artikel des Tieres ein. Steht direkt über der obersten Bildersektion eine H2-Überschrift, kommen die neuen Bilder
über diese Überschrift.

- Artikel mit einem Tier: über der obersten Bildersektion des Artikels. Hat der Artikel noch keine, ganz oben.
- Artikel mit mehreren Tieren: im Abschnitt des Tieres (nach seinem Tierabschnitt bis zum nächsten), über dessen
  oberster Bildersektion. Hat der Abschnitt noch keine, direkt unter dem Tierabschnitt.
- Tier ohne Artikel: Der Bot legt wie der Admin einen Artikel mit dem Tierabschnitt an und verknüpft ihn.

Wie jede Änderung baut der Server danach die Website automatisch neu. Bei veröffentlichten Tieren sind die neuen Bilder
dann ohne weiteren Schritt online. Ist der Artikel gerade im Admin geöffnet, überschreibt ein späteres Speichern dort
die Sektion des Bots.

Rückmeldung in der Gruppe (abschaltbar):

| Reaktion | Bedeutung |
| --- | --- |
| ✅ | hochgeladen (die Bildersektion folgt etwa eine Minute später) |
| ❓ | kein eindeutiger Name bekannt, der Bot wartet bis zu 10 Minuten |
| ❌ | kein eindeutiger Name gekommen, nicht hochgeladen |
| ⚠️ | Fehler beim Hochladen (siehe Log) |

Sobald die Bildersektion im Artikel angelegt ist, antwortet der Bot auf das letzte Bild, z. B. „📰 3 Bilder in den
Artikel von Libby eingefügt.“ Klappt das nicht, schreibt er, dass die Bilder hochgeladen, aber nicht eingefügt sind.

Diese Antworten und die Meldung über ein neu angelegtes Tier enthalten den Link zum Tier im Admin. Dessen Adresse steht
in `SHELTIFY_ADMIN_URL` (Standard: `https://editor.sheltify.de`).

## Einrichtung

1. In sheltify einen eigenen Benutzer für den Bot anlegen, mit den Berechtigungen „Tiere (und deren Artikel) bearbeiten“ und „Medien hochladen und bearbeiten“.
2. `npm install`
3. `.env.example` nach `.env` kopieren und ausfüllen.
4. `npm run list-groups`: Zeigt beim ersten Start einen QR-Code. Mit dem Bot-Handy in WhatsApp unter
   *Einstellungen → Verknüpfte Geräte* scannen. Danach werden die Gruppen aufgelistet.
5. Namen oder ID der Gruppe in `WHATSAPP_GROUPS` eintragen.
6. `npm start`

## Auf dem Server

`./deploy.sh bot` (oder `./deploy.sh` für alles) installiert die Abhängigkeiten und startet den Bot in der
screen-Session `sheltify-whatsapp-bot` neu. Solange `whatsapp-bot/.env` fehlt, wird der Bot übersprungen. Beim
Neustart schließt der Bot laufende Uploads ab und legt wartende Bildersektionen sofort an. Bilder, die gerade noch auf
ihren Namen warten, gehen dabei verloren.

Für die erste Verknüpfung `screen -r sheltify-whatsapp-bot` öffnen, den QR-Code scannen und mit Ctrl+A, D wieder
verlassen. Das Log des Bots steht ebenfalls dort.

Die WhatsApp-Anmeldung liegt in `data/auth`. Wer diesen Ordner hat, kann als der Bot schreiben, also nicht weitergeben.
Wird das Gerät in WhatsApp entfernt, den Ordner löschen und neu verbinden.

## Entwicklung

- Node ≥ 24, die TypeScript-Dateien laufen direkt ohne Build.
- `npm test`: Tests der Namenserkennung und Zuordnung
- `npm run typecheck`
- Die Bilder werden wie im Admin als WebPs in allen Größen bis zur Bildbreite an `/admin/api/media/scaled` geschickt
  (Größen aus `sheltify-lib/image-utils.ts`).
