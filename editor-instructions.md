# Sheltify-Editor bedienen (editor.sheltify.de)

Anleitung für Claude, um Inhalte im Produktiv-Editor über den eingebauten Browser zu bearbeiten.

## Grundsätzliches

- URL: https://editor.sheltify.de. Mandant der lokalen Daten ist `snhg`. Die Website-Vorschau liegt unter `https://snhg-test.sheltify.de`.
- Anmelden muss sich der Nutzer selbst (Login-Seite `/login?returnUrl=...`). Danach bleibt die Sitzung im Browser-Bereich erhalten.
- Es sind Produktivdaten: nur ändern, was verlangt ist, und jede Änderung danach über die API prüfen.
- Der Browser-Bereich ist schmal, Größe und Layout ändern sich oft. Darum über Element-Refs (`find`) klicken, nicht über Koordinaten. Für Koordinaten-Klicks immer zuerst einen neuen Screenshot machen.

## Navigation

- Menü links: Dashboard `/`, Seiten `/seiten`, Blogs `/blog`, Tiere `/tiere`, Rückmeldungen `/rueckmeldungen`, Medien `/media`, Organisationsdaten `/optionen`, Formulare `/formulare`, Administration `/administration`.
- Ein Tier öffnet man direkt über `/tiere/<animal-id>`.
- Die Tierliste `/tiere` zeigt standardmäßig nicht alle Tiere: Der Filter (Unvermittelt / Angefragt / Zuhause gefunden) blendet z.B. vermittelte Tiere aus. Für vollständige Durchläufe die Tier-IDs über die API holen, nicht aus der Liste.

## Daten lesen (nur lesend, im Seitenkontext per `javascript_tool`)

- `GET /api/snhg/animals`: alle Tiere (Felder u.a. `ID`, `Name`, `AnimalKind`, `ArticleID`, `HomeFoundStatus`).
- `GET /api/snhg/animals/<id>`: ein Tier.
- `GET /api/snhg/articles`: alle Artikel. Inhalt in `Structure.Rows` (Liste von Sektionen mit `SectionType` und `Content`). Spalten-Sektionen (`columns`) enthalten weitere Sektionen in `Content.Columns[].Sections`.
- `GET /api/snhg/article/<id>`: ein Artikel.
- Mehrere Tiere können sich einen Artikel teilen (z.B. Geschwister). Dann den Artikel nur einmal bearbeiten, über das erste Tier.
- Mit diesen Endpunkten vorher die Arbeitsliste ermitteln und danach das Ergebnis prüfen (`{cache: 'no-store'}`).

## Tier-Editor (`/tiere/<id>`)

- Oben: „Zurück“, Name mit Link zur Website, Buttons „Speichern“ (Disketten-Symbol), „Depublizieren“/„Publizieren“, „Löschen“.
- Links das Tierprofil (Portrait, Name, Beschreibung, Status ...), darunter bzw. rechts der Artikel.
- Der Artikel besteht aus Sektions-Vorschauen (`[data-testid="section-preview-<i>"]`, Titel „Klicken zum Bearbeiten“). Oben rechts an jeder Vorschau ein Etikett mit dem Sektionstyp (`.preview-label`, z.B. „Bildersektion“, „Überschrift“, „Textsektion“) und Buttons Verschieben/Kopieren/Ausschneiden/Löschen.
- Ein Klick auf das Etikett öffnet nichts. Zum Bearbeiten in die Vorschau selbst klicken (per Ref auf das Element „Klicken zum Bearbeiten“).
- Dann öffnet sich ein Dialog „Sektion bearbeiten“. Änderungen wirken sofort. Schließen mit „Fertig (Esc)“.

### Bildersektion

- Felder: Layout (Vertikal, Horizontal, Grid, Gallerie, Einzeln (+Link)), Größe (klein, mittel, groß, ganze Breite), Checkbox „Bildbeschreibungen im Bild anzeigen“ (Feld `Content.ShowCaptions`), Bilder auswählen, „Erweitert“.
- Das Label der Checkbox ist nicht mit dem Input verknüpft: das `input[type=checkbox]` im selben `app-checkbox-input` anklicken.

### Überschrift

- Felder: Titel, Größe (ng-select: Überschrift 1–4, Feld `Content.Type` = `h1`–`h4`), Unterstrichen Ja/Nein, Zentriert Ja/Nein, Anker.
- Größe ändern: Auswahl öffnen und die Option „Überschrift 2“ usw. anklicken. Den aktuellen Wert liest man aus `.ng-value-label` (`.ng-value` enthält zusätzlich ein „×“).

## Speichern

- Button „Speichern“ oben öffnet den Dialog „<Name> speichern“ mit Updatetext-Feld und den Buttons „Abbrechen“, „Ohne Update Speichern“, „Speichern“.
- **Feste Regel: immer „Ohne Update Speichern“ wählen**, nie „Speichern“. „Speichern“ (mit Update) würde das Tier in „Tier-Updates“-Sektionen der Website anzeigen.
- Erfolg: zwei Meldungen „Speichern erfolgreich“ (für `/admin/api/animals` und `/admin/api/article`).
- Bei vermittelten Tieren („Zuhause gefunden“) speichert der Button sofort, ohne diesen Dialog.

## Website bauen

- Gespeicherte Änderungen erscheinen auf der Produktiv-Website erst, nachdem sie gebaut wurde.
- Dafür gibt es unten links in der Seitenleiste einen Button: im breiten Layout „Seite bauen“ (mit „zuletzt: <Datum>“), im schmalen Layout nur ein Hammer-Symbol. Er ist hervorgehoben, wenn ein Neubau nötig ist.
- Während des Baus zeigt er „wird gebaut...“, danach kommt die Meldung „Seite erfolgreich gebaut“. Der Bau kann bis zu ca. 100 s dauern.
- Der Bau veröffentlicht alle gespeicherten Änderungen, auch die anderer Nutzer. Deshalb nur nach Rückfrage beim Nutzer bauen.
- Ungespeicherte Änderungen lösen beim Verlassen eine Nachfrage aus.

## Massenänderungen

- Viele gleichartige Klicks kann ein Skript im Seitenkontext ausführen, das dieselben UI-Elemente bedient wie oben beschrieben (Vorschau anklicken, auf den Dialog warten, Feld ändern, „Fertig“). Vorher an einem Tier von Hand prüfen, dann per Skript.
- Innerhalb der App zwischen Tieren wechseln, ohne die Seite neu zu laden: `history.pushState(null, '', '/tiere/<id>'); dispatchEvent(new PopStateEvent('popstate'))`. Danach warten, bis die Überschrift den Tiernamen zeigt und die Sektions-Vorschauen geladen sind.
- Nach jedem Tier über die API prüfen, ob die Änderung gespeichert ist.
- Die Nummern in `section-preview-<i>` haben Lücken: Tier-Kapitel (`animal-chapter`) sind bei Einzeltier-Artikeln ausgeblendet. Über die vorhandenen Elemente iterieren, nicht über `0..Anzahl-1`.
- Ein `javascript_tool`-Aufruf bricht nach 45 s ab, das Skript läuft aber im Hintergrund weiter. Lange Durchläufe deshalb ohne `await` starten, Fortschritt in `window` ablegen und mit kurzen Aufrufen abfragen. Neue Arbeitsliste vor jedem Tier aus der API holen, dann wird nichts doppelt bearbeitet. Pro Tier ca. 2–3 s.
- Funktionen in `window` bleiben beim Wechsel per `pushState` erhalten, gehen aber beim Neuladen oder bei `navigate` verloren.

## Medienbibliothek (`/media`)

- Kopfzeile: Suche, Filter „Tags“ und „Tiere“ (Auswahlmenü mit Häkchen), „Medien ohne zugeordnete Tags oder Tiere“, „Medien, die nirgends verwendet werden“, „Ansicht und weitere Funktionen“, „Hochladen“.
- Alle Medien mit zugeordneten Tieren: `GET /api/snhg/media-by-animals` (ohne Parameter alle, sonst `?animalIds=<id>,<id>`). Felder u.a. `ID`, `OriginalFileName`, `CreatedAt`, `Width`, `Height`, `TaggedAnimals`, `MediaTags`.
- Bilddateien liegen unter `/api/uploads/<media-id>_<größe>.webp` (Größen `thumbnail`, `small`, `medium`, `large`, `xlarge`), gleiche Origin, also per `fetch` und Canvas auswertbar.
- Die meisten Tierbilder wurden im Nov. 2026 von der alten Website importiert und heißen dort `<tiername>-<nr>-<nr>.jpg`. Dieselben Fotos liegen im Google Drive unter anderem Namen (z.B. `tierheim-dobrich-mai-2026-147.jpg`). Ob ein Drive-Foto schon in Sheltify ist, lässt sich darum nicht am Dateinamen erkennen, nur per Bildvergleich (siehe unten).

### Hochladen

- „Hochladen“ öffnet einen Datei-Dialog des Betriebssystems, den Claude nicht bedienen kann. Stattdessen ein `drop`-Ereignis auf `.library` auslösen: `const dt = new DataTransfer(); files.forEach(f => dt.items.add(f)); document.querySelector('.library').dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}))`.
- Danach erscheint der Dialog „<n> Bilder hochladen“ mit Vorschauen und den Auswahlfeldern „Tiere“ und „Tags“. Vorausgewählt sind die Tiere und Tags, nach denen die Bibliothek gerade gefiltert ist. Also vorher im Filter „Tiere“ den Hund auswählen, dann ist er im Dialog schon eingetragen. Bestätigen mit dem Button `[data-testid="btn-upload-submit"]` („Hochladen“).
- Der Browser rechnet die Bilder in webp-Größen um (4 parallel), das dauert pro Bild ca. 1–3 s. Der Dateiname wird als `OriginalFileName` gespeichert.
- Danach über `media-by-animals?animalIds=<id>` prüfen, ob die Bilder dem Tier zugeordnet sind.
- Bewährt: höchstens 30 Bilder pro Dialog. Vor jedem Dialog über `OriginalFileName` prüfen, was beim Tier schon liegt, dann wird bei einem Neustart nichts doppelt hochgeladen. Die Bilder parallel aus Drive laden (`Promise.all`). Hochformat-Fotos kommen richtig gedreht an.
- Das Tier im Dialog steht im ng-select um `#upload-dialog-animals`. Den Wert erst prüfen, wenn `.ng-value-label` darin erscheint, denn er wird verzögert gesetzt.

### Ungenutzte Medien und Löschen

- `GET /admin/api/media/unused`: alle Medien, die nirgends verwendet werden (nicht im Artikel, nicht als Portrait). In der Bibliothek markiert das Symbol mit der CSS-Klasse `unused` solche Bilder. Der Toggle „Medien, die nirgends verwendet werden“ filtert darauf.
- Löschen: Bild über seinen Button `<name> auswählen` anklicken, dann `[data-testid="btn-select-all"]` („Alle auswählen“, wählt alle angezeigten), `[data-testid="btn-delete-images"]`, im Dialog „<n> Bilder löschen?“ den Button „löschen“. Verwendete Bilder werden nie gelöscht, das prüft der Editor selbst.
- Der Löschaufruf kann am Client nach 10 s abbrechen („Request timeout“), ohne dass etwas gelöscht wurde. Deshalb danach über die API prüfen und bei Bedarf wiederholen.
- Das Portrait eines Tieres ist nicht immer dem Tier zugeordnet (z.B. `<Name>-zuhause-gefunden.jpg` ohne Tier). Es zählt trotzdem als verwendet.

## Artikel umbauen per Einfügen-Knopf

- Der Artikel-Editor hat eine Zwischenablage für Sektionen in `localStorage['copiedSection-snhg']` (JSON einer Sektion). Ein `StorageEvent` mit diesem Schlüssel lässt den Editor sie neu lesen: `dispatchEvent(new StorageEvent('storage', {key: 'copiedSection-snhg'}))`.
- Dann erscheint in jeder Lücke `[data-testid="row-selector-<i>"]` ein Button `.paste-button button` („… Einfügen“), der eine Kopie an Position `i` von `Structure.Rows` einfügt. So lassen sich beliebige vorbereitete Sektionen (Überschrift, Bildersektion mit `MediaFiles` aus der Medien-API) an genau der richtigen Stelle einfügen. Vorhandene Zwischenablage vorher sichern und danach wiederherstellen.
- Sektion löschen: in der Vorschau `button[aria-label="Sektion löschen"]`, dann im Dialog „Sektion wirklich entfernen?“ „ja“. Der Klick öffnet manchmal zwei Dialoge übereinander. Nach dem „ja“ einen übrig gebliebenen Dialog mit „nein“ schließen, sonst löscht das nächste „ja“ eine weitere Sektion. Danach prüfen, dass genau eine Vorschau weniger da ist.
- Hinter einem ausgeblendeten Tier-Kapitel fehlt die Lücke `row-selector-<i>`. Ausgeblendet sind Kapitel, wenn höchstens ein Tier des Artikels unvermittelt ist (wie auf der Website).
- Vor dem Umbau zur Tierliste `/tiere` wechseln und warten, bis keine Vorschau mehr da ist. Dann das Tier öffnen und warten, bis die Zahl der Vorschauen zum Artikel aus der API passt. Sonst arbeitet das Skript noch am vorigen Artikel.
- Nach dem Speichern den Artikel aus der API mit dem geplanten Ergebnis vergleichen (Sektionstypen, Überschriften, Bild-IDs).

## Aufbau der Tierartikel (snhg)

- Einzeltier: Einleitungstext(e), dann Bilder, neueste oben. Oft eine einzige große Bildersektion, teils mit h2-Überschrift wie „Bilder von 2026 - 2024“. Das Tier-Kapitel steht ausgeblendet am Ende.
- Die Bildbeschreibungen dienen als Zeitmarken: „im Oktober 2025“ am ersten Bild eines Zeitraums, die folgenden Bilder ohne Beschreibung gehören dazu. Die Reihenfolge ist ungefähr chronologisch, aber nicht streng.
- Mehrere Tiere: gemeinsamer Teil oben, dann pro Tier ein Kapitel (`animal-chapter`, „Tiersektion“) mit Text und Bildern. Manchmal stehen alle Kapitel leer am Ende und die Bilder davor gemeinsam.
- Neue Fotos einordnen (Vorgabe des Nutzers): pro Jahreszeit eine h2-Überschrift („Frühling 2026“, „Winter 2025/26“) und darunter eine Bildersektion mit „Bildbeschreibungen im Bild anzeigen“, ältere Abschnitte unten. Bei mehreren Tieren unter das Kapitel des Tieres, Fotos mit mehreren Tieren in den gemeinsamen Teil. Fällt die Jahreszeit mitten in eine vorhandene Bildersektion, wird diese vor dem ersten älteren Bild geteilt. Das Datum vorhandener Bilder ergibt sich aus der Beschreibung, aus Überschriften mit Monat/Jahreszeit oder aus einem Duplikat-Treffer mit einem Drive-Foto.
- Zwei direkt aufeinanderfolgende Bildersektionen (ohne Überschrift oder Text dazwischen) zu einer zusammenführen, sofern Layout, Größe, Hintergrund und Bildbeschreibungs-Einstellung gleich sind.
- Vermittelte Tiere: ungenutzte Bilder außer dem Portrait löschen, den Artikel nicht ändern.
- Bildersektionen der importierten Tiere: Größe `medium`, Layout `horizontal`. Neue Bildersektionen immer mit „Bildbeschreibungen im Bild anzeigen“ (`ShowCaptions: true`). Überschriften sind `title`-Sektionen mit `{Anchor: '', Centered: false, Text, Type: 'h2'}`.

## Neue Tiere von der alten Website anlegen

### Alte Website (streunernothilfe-grenzenlos.de, Jimdo)

- Hundeseiten: `/hunde/<kategorie>/<slug>/`. Kategorien: `hündinnen`, `rüden`, `junghunde-und-welpen`, `für-erfahrene-hände`, `notfälle-handicaphunde`, `schon-in-deutschland`. Dazu kommt `nur-paten`: Diese Seite hat keine Unterseiten, die Hunde stehen dort als Überschriften („Victoria, Victor & Viva“, „die Brüder Enzo und Walki“, …).
- Vollständige Liste: Im Tab der alten Website `/hunde/` und die Kategorieseiten per `fetch` und `DOMParser` laden und alle Links mit drei Pfadteilen sammeln (gleiche Origin, kein Navigieren nötig). Nicht verlinkte Seiten findet man so nicht, z.B. `/hunde/für-erfahrene-hände/whitney/`, die nur auf der Startseite verlinkt ist.
- `/hunde/für-erfahrene-hände/` enthält unten („.... und hier noch weitere Hunde für erfahrene Hände“) auch Hunde ohne eigene Seite: je Hund eine Überschrift, ein Text und eine Galerie. `InternalNote`: `Quelle: streunernothilfe-grenzenlos.de/hunde/für-erfahrene-hände/ | ohne eigene Seite | für erfahrene Hände`, Bilder `<name>-00-<bild 3-stellig>.jpg`.
- Bildunterschriften der Galerien stehen in `data-title` bzw. im `alt` des Bildes („im Januar 2026“). Als `Description` des Mediums übernehmen.
- Der Slug besteht aus den Namen, mit `-` verbunden (`connor-kay` = Connor & Kay, `mogli-mickey-mia`). Ausnahme: `atlanida-atina` = Atlantida & Atina. Der Seitentitel (`document.title` ohne „ - Streunernothilfe…“) bestätigt die Namen.
- Inhalt einer Seite: `.j-module` in `#content_area`. `.j-text` enthält Absätze, Module mit `h1–h3` sind Überschriften, `.j-callToAction` sind „Bewerbung“-Buttons (weglassen).
  - Bilder: Die große Fassung steht in `a[data-href]`, sonst im `img src`. Bild-ID = `image/<i…>/version/<n>`. Volle Größe: `https://image.jimcdn.com/app/cms/image/transf/dimension=2048x2048:format=jpg<:rotate=90 falls im Original>/path/sfdce5541d069a958/image/<id>/version/<n>/image.jpg`. jimcdn sendet CORS-Header, also per `fetch` aus dem Sheltify-Tab ladbar.
  - Auf Seiten mit mehreren Hunden stehen oben neben dem Text Einzelbilder, die in einem weiteren Modul doppelt vorkommen (responsive Variante). Über die Bild-ID entdoppeln.
- Der erste Absatz beginnt meist fett mit „Name (geb. ca. MM/ JJJJ, Schulterhöhe im <Monat> ca. NNcm[, N kg])“. Daraus werden Felder, im Text entfällt die Klammer. Die Texte enthalten Tippfehler und falsche Namen (z.B. „Kyla“/„Kaya“ statt Kayla, kopierte Sätze mit den Namen anderer Hunde). Beim Übernehmen korrigieren und dem Nutzer melden.
- Eine `navigate` im Tab der alten Website löscht alle Variablen in `window`. Ausgelesene Daten vorher sichern oder neu einlesen.

### Abgleich alte Website ↔ Sheltify

- Namen vergleichen: Kleinbuchstaben ohne Akzente und Sonderzeichen. Bei Treffern prüfen, ob es wirklich derselbe Hund ist (z.B. „Balu“ ≠ „Balou“, „Kaya“ ≠ „Kayla“).
- Nicht nur Slugs und Seitentitel vergleichen, sondern auch die Namen auf den Kacheln der Kategorieseiten (`.j-imageSubtitle`). Sie können abweichen: Die Kachel „Ruvik“ führt zu „Ruven, Rubik & Rally“ und zeigt Rubik. Manche Kacheln haben keinen Link (z.B. Pele). Abweichungen dem Nutzer melden.
- Der WhatsApp-Bot legt unbekannte Tiere selbst an (`InternalNote` „Vom WhatsApp-Bot angelegt“, nur Fotos, keine Daten). Fotos vergleichen und bei gleichem Hund dieses Tier samt Artikel ergänzen, statt ein zweites anzulegen.
- `InternalNote` liefert die öffentliche API nur mit gültiger Anmeldung. Ohne sie fehlt das Feld.
- In der Gegenrichtung („in Sheltify, aber nicht mehr auf der alten Seite“) nur Tiere mit `HomeFoundStatus !== 'yes'` betrachten. Die Quell-URL in `InternalNote` per `fetch` prüfen: 404 bedeutet, die Seite gibt es nicht mehr.

### Felder in Sheltify (wie bei den importierten Tieren)

- `AnimalKind: 'Hund'`, `Gender` `male`/`female`, `Birthday` = Erster des angegebenen Monats (`{Time: 'JJJJ-MM-01T00:00:00Z', Valid: true}`; nur ein Jahr → 1. Januar), `ShoulderHeightCm`, `WeightKg` nur bei klarer Angabe.
- `Status` ist eine kommagetrennte Liste. Vorkommende Werte: `tierheim` (Standard), `Notfall`, `Dringend`, `Für erfahrene Hände`, `in Deutschland`, `Bald in Deutschland`. Notfallhunde z.B. `Notfall,Dringend`.
- Hunde von „Nur Paten“: `NoAdoption: true`.
- `Health` nur für knappe Angaben (z.B. „rechtes Vorderbein amputiert“).
- `InternalNote`: `Quelle: streunernothilfe-grenzenlos.de/hunde/<kategorie>/<slug>/`, bei gemeinsamen Seiten zusätzlich ` | gemeinsame Seite: A & B`.
- `Description`: ein bis zwei Einleitungssätze ohne die Klammer mit den Daten. Der Rest des Textes kommt in den Artikel.
- Bilder: Dateiname `<slug>-<galerie 2-stellig>-<bild 3-stellig>.jpg` (Titel = Dateiname ohne Endung), dem Tier zugeordnet. Bilder mehrerer Hunde allen gezeigten Tieren zuordnen. Portrait = erstes Bild der eigenen Galerie.
- Artikel bei einem Tier: Text, h2-Überschrift (z.B. „Erste Bilder von November 2026“), Bildersektion, am Ende das `animal-chapter` des Tieres.
- Artikel bei mehreren Tieren (gemeinsame Seite): ein Artikel für alle. Erst `animal-chapter` A, gemeinsamer Text, gemeinsame Bilder, Bilder von A. Dann `animal-chapter` B mit den Bildern von B.
  - Vorgabe des Nutzers: Den Artikel nur für A anlegen. Die weiteren Tiere im Tier-Editor über „Existierendem Tierartikel zuweisen*“ (`[data-testid="btn-assign-article-to-animal"]`) verknüpfen. In der Auswahl das Suchfeld „Tiere nach Name suchen“ (Platzhalter „Suche“) nutzen, dann „auswählen >“.
  - Die Auswahl zeigt nur veröffentlichte Tiere mit Artikel. A muss also vorher veröffentlicht sein.
  - Die Funktion speichert sofort und hängt das Kapitel von B ans Ende des Artikels. Die Bilder von B danach hinter das Kapitel setzen. Vorher zur Tierliste wechseln, damit kein offener Editor den Artikel überschreibt.
- Neue Tiere unveröffentlicht anlegen und erst nach Rückfrage beim Nutzer veröffentlichen. Veröffentlichen = `PublishedAt: {Time: <jetzt>, Valid: true}` speichern (wie der Button „Publizieren“). Das Backend verlangt dafür einen Artikel, ein Geschlecht und eine Tierart.
- Nach einer Änderung baut der Server die Website automatisch, sobald 20 Minuten lang nichts mehr geändert wurde (`auto-build.go`). Veröffentlichte Tiere sind dann auch ohne manuellen Bau online.

### Anlegen über die Admin-API (aus dem eingeloggten Sheltify-Tab)

- Die Admin-API authentifiziert über das Session-Cookie. `fetch` mit `credentials: 'include'` reicht, ein `Authorization`-Header ist nicht nötig.
- Tier: `POST /admin/api/animals` mit allen Feldern aus `createNewAnimal` (`cms-type.factory.ts`) und `ID: ''`. Die Antwort enthält die neue ID. Ändern mit `PATCH /admin/api/animals?updateModificationDate=true`.
- Das Portrait setzt man über das Feld `Portrait` (ganzes Medienobjekt). Das Backend leitet `PortraitID` daraus ab und setzt es auf `null`, wenn `Portrait` fehlt.
- Artikel: `POST /admin/api/article` mit `{ID: '', InternalNote: '', TenantID: '', ContentUpdateNote: '', ContentUpdateAt: {Time: '0001-01-01T00:00:00Z', Valid: false}, Structure: {Rows: [...]}}`. Danach `ArticleID` am Tier per PATCH setzen. So macht es auch „Artikel erstellen“ im Tier-Editor.
- Bilder: `POST /admin/api/media/scaled` als `FormData`.
  - Pro Größe ein webp-Blob unter dem Größennamen: `thumbnail` 150, `small` 320, `medium` 640, `large` 1280, `xlarge` 1920 px Breite. Erzeugt per Canvas und `toBlob('image/webp', 0.85)`, von der kleinsten Größe bis zur größten, die ≤ Bildbreite ist (wie `image-converter.service.ts`).
  - Dazu `FileName`, `Title`, `Description: ''`, `FocusX`/`FocusY` `0.5`, `Tags` und `AnimalIDs` (jeweils kommagetrennt).
  - Wenn alle Bilder einer Gruppe denselben Tieren gehören, geht alternativ das Hochladen per `drop` in der Medienbibliothek (siehe oben).
- Ein `javascript_tool`-Aufruf kann ohne Rückmeldung abbrechen. Vor einem erneuten Versuch über `GET /api/snhg/animals` bzw. `media-by-animals` prüfen, was schon angelegt ist. So entstehen keine Doppelten.

# Google Drive bedienen (drive.google.com)

- Im eingebauten Browser ist das Konto „SNHG Webteam“ angemeldet.
- Hunde-Fotos: Ordner „Hunde“ (`1PDzpgB024z95XbdtczYlT-DCHTkEGtyV`) mit Unterordnern „Rüden“ (`15WpgHFGo8hu4UPBg5uGFdALYqzYAh5nL`) und „Hündinnen“ (`1ieOyAdLg31MJYpwR1GRZ1z5xTd42vhqo`). Darin ein Ordner je Hund, benannt nach dem Hund. Daneben „Vermittelt“, „nicht auf der Website“, „Videos“ und Sammelordner der Fotoshootings („Dobrich Mai 2026“ usw.).
- Besonderheiten der Hundeordner: manche Namen gibt es doppelt (z.B. zwei Ordner „Ronin“, „Mia“, „Kaya“), Zusätze wie „Kripto PS Wendland 01/2026“, Sammelordner „Brownie, Tyson, Jordan“, Groß-/Kleinschreibung uneinheitlich („sashko“, „RIA“), abweichende Schreibweisen gegenüber Sheltify („Zorro“/„Zoro“, „Grizzli“/„Grizli“). Bambi gibt es als Rüde und als Hündin.
- Die Dateinamen der Shootings enthalten Monat und Jahr (`dobrich-april-2025--…`, `dobrich-oktober-2025-…`, `tierheim-dobrich-februar-2026-…`, `tierheim-dobrich-mai-2026-…`, `tierheim-dobrich-november-2026-…`). Daneben gibt es Handyfotos (`IMG_….jpeg`) und Kamerafotos (`FUX….jpg`).

## Ordner auslesen

- Die Drive-API direkt aufzurufen (mit selbst gebautem Auth-Header aus den Cookies) wird blockiert. Stattdessen die Oberfläche auslesen.
- Einträge einer Ordneransicht: `[role=gridcell][data-id]` (Rasteransicht) bzw. `[role=row][data-id]`. `data-id` ist die Datei-/Ordner-ID, `aria-label` enthält Name und Typ, z.B. „Zumba Freigegebener Ordner Weitere Informationen …“ oder „IMG_8660.jpeg Bild …“. Der sichtbare Text fehlt bei noch nicht gerenderten Einträgen, `aria-label` ist immer da.
- Die Liste lädt beim Scrollen nach: den scrollbaren Vorfahren eines Eintrags wiederholt ans Ende scrollen, bis die Anzahl stabil bleibt.
- Zwischen Ordnern ohne Neuladen wechseln: `history.pushState(null, '', '/drive/folders/<id>'); dispatchEvent(new PopStateEvent('popstate'))`, dann warten, bis `document.title` „<Ordnername> – Google Drive“ ist. Pro Ordner ca. 2–3 s. Lange Durchläufe wie bei Sheltify ohne `await` starten und Ergebnisse in `window` sammeln.
- Das Detailfeld (i-Symbol) zeigt Typ, Größe, Abmessungen, Speicherort, Eigentümer, „Geändert“ und „Erstellt“ (= Hochladedatum), aber kein Aufnahmedatum.

## Bilder laden

- Die Dateien sind per Link freigegeben. `https://lh3.googleusercontent.com/d/<datei-id>=s0` liefert das Bild in voller Größe als JPEG mit EXIF, mit CORS-Header, also per `fetch` auch aus dem Sheltify-Tab. `=s320` usw. liefert verkleinerte Fassungen (für Bildvergleiche). `=d` liefert das Original, aber z.B. bei iPhone-Fotos nicht als JPEG.
- `drive.usercontent.google.com/download?...` scheitert aus fremder Origin an CORS.
- In `<img>`-Elementen auf editor.sheltify.de werden lh3-URLs nicht angezeigt, dort Blob-URLs verwenden.
- Aufnahmedatum: EXIF `DateTimeOriginal` (Tag 0x9003 im Exif-IFD). Der Server unterstützt `Range`-Anfragen, für das Datum reichen die ersten 128 KB (`headers: {Range: 'bytes=0-131071'}`).

## Daten zwischen Drive-Tab und Sheltify-Tab austauschen

- `window.open` aus einem Tab wird im Browser-Bereich blockiert, auch nach einem per `computer` ausgelösten Klick. `postMessage` zwischen den Tabs geht also nicht.
- Große Datenmengen nicht über `javascript_tool`-Ausgaben weiterreichen. Stattdessen im Quell-Tab eine JSON-Datei per `<a download>` anbieten (der Nutzer muss den Speichern-Dialog bestätigen und sagt, wo die Datei liegt). Im Ziel-Tab ein `<input type="file">` einfügen, dessen `change`-Handler die Datei in `window` einliest, und die Datei mit `file_upload` darauf setzen.
- Was nur Bilder braucht, direkt im Sheltify-Tab per lh3-URL laden. Aus Drive wird dann nur die Dateiliste gebraucht (Datei-ID, Name, Ordner).

## Duplikate erkennen

- Die alte Website hat Fotos oft beschnitten (3:2 → 4:3 oder enger) und neu kodiert. Einfache Verfahren (Differenz-Hash, Korrelation der ganzen Bilder) trennen gleiche Fotos nicht sicher von Serienaufnahmen derselben Szene.
- Verlässlich war: Sheltify-Bild (`_medium.webp`) auf 64×64 Graustufen strecken, mittelwertfrei und normiert. Im Drive-Bild (`=s800`) nach dem Ausschnitt mit dem Seitenverhältnis des Sheltify-Bildes suchen (grob: Skalierung 1…0,5 in 0,05er-Schritten, 9×9 Positionen auf 32×32; dann fein um das beste Ergebnis). Bewertet wird die Korrelation.
  - ≥ 0,95: dasselbe Foto, auch wenn beschnitten.
  - 0,6–0,95: meist Serienaufnahme (anderes Foto derselben Szene).
  - < 0,6: anderes Foto.
- Vorfilter für alle Kandidaten ist die grobe Stufe gegen alle Bilder des Hundes, der feine Schritt läuft nur für Werte ≥ 0,55. Rechenintensiv: Schleifen blockieren den Tab, `javascript_tool` läuft dann in den Timeout, das Skript arbeitet aber weiter.
- Auch innerhalb von Drive gibt es Doppel (gleiches Foto in zwei Ordnern desselben Hundes), vor dem Hochladen ebenfalls aussortieren.
- Bisherige Regel des Nutzers: Im Zweifel nicht hochladen. Bilder mit Ähnlichkeit ≥ 0,7 zu einem vorhandenen Bild des Hundes und unklare Zuordnungen (doppelte Tiernamen, abweichende Schreibweisen) auslassen und dem Nutzer melden.
