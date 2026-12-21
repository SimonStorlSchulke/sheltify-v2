---
name: mindestinfos-import
description: Überträgt "Mindest-Infos über die Hunde" (zweisprachige Word-Formulare deutsch/bulgarisch, ein Hund pro .docx, Dateiname = Hundename, Ordner aus MINDESTINFOS_DIR in der .env des Skills) in den Steckbrief und die Beschreibung der Hunde im Produktiv-Editor editor.sheltify.de. Legt fehlende Hunde neu an. Verwenden, wenn der Nutzer Mindest-Infos, Hunde-Infos aus Word-Dateien oder Infos aus dem Tierheim eintragen lassen will.
---

# Mindest-Infos aus Word in Sheltify eintragen

Vorher `editor-instructions.md` im Repo lesen (Produktiv-Editor, API, Felder, Regeln für neue Tiere). Es sind Produktivdaten.

## 1. Dateien lesen

```bash
node .claude/skills/mindestinfos-import/docx-to-text.mjs
```

- Der Ordner steht als `MINDESTINFOS_DIR` in `.claude/skills/mindestinfos-import/.env` (nicht im Git, Vorlage `.env.example`). Das Skript liest ihn selbst und gibt ihn in der ersten Zeile aus. Fehlt die `.env`, den Nutzer nach dem Ordner fragen und sie anlegen. Nennt der Nutzer beim Aufruf einen anderen Ordner, gilt dieser: die Dateien dann als Argumente übergeben.
- Nur die Dateien direkt im Ordner bearbeiten. Im Unterordner `erledigt` liegen bereits übertragene Dateien (siehe Schritt 6).
- Der Hundename ist der Dateiname. Der Name im Formular kann abweichen (z.B. Datei `jennifer.docx`, im Formular „Jeniffer“). Abweichungen dem Nutzer melden.
- Ein `x` hinter einem Feld heißt „angekreuzt“. Text hinter dem `x` ist eine Ergänzung (z.B. „може да пътува през януари“ = kann im Januar ausreisen).

## 2. Formularfelder

| Feld im Formular | Sheltify |
|---|---|
| Name und Ohrmarken-Nummer | `Name`; Ohrmarke in `InternalNote` |
| männlich / weiblich | `Gender` `male` / `female` |
| kastriert / nicht kastriert | `Castrated` `{Bool: true/false, Valid: true}`, nichts angekreuzt → `Valid: false` |
| geboren ca. (TT.MM.JJJJ) | `Birthday` `{Time: 'JJJJ-MM-TTT00:00:00Z', Valid: true}`, genaues Datum übernehmen |
| Schulterhöhe ca. / Gewicht ca. | `ShoulderHeightCm` / `WeightKg` (leer → 0) |
| Gesund / Handicap | `Health`: nur bei einem gesundheitlichen Problem, knapp das Handicap. Bei „Gesund“ leer lassen, nie `gesund` eintragen. |
| Seit wann im Tierheim? | `InternalNote` (`im Tierheim seit TT.MM.JJJJ`), Monat und Jahr auch in der Beschreibung |
| Vorgeschichte, Wesensmerkmale | `Description` (übersetzt) |
| Verträglich mit Artgenossen | `Compatibility`: `verträglich mit anderen Hunden` |
| Aufgeschlossen zu Menschen | `Compatibility`: `, aufgeschlossen gegenüber Menschen` |
| Scheu (anfangs zurückhaltend) | `Compatibility`: ` (anfangs zurückhaltend)`, in der Beschreibung „Menschen gegenüber anfangs etwas zurückhaltend“ |
| Sehr scheu (lässt sich nicht anfassen) | `Status` zusätzlich `Für erfahrene Hände`, in der Beschreibung erwähnen |
| Ausreisebereit | Beschreibung: „ausreisebereit“ / „kann sofort ausreisen“ / „kann im Januar ausreisen“ |
| oder Paten gesucht | `NoAdoption: true` nur, wenn angekreuzt und „Vermittelbar“ nicht |
| Vermittelbar | `NoAdoption: false` |

`InternalNote`: `Ohrmarke: <nr> | im Tierheim seit <datum> | Quelle: Mindest-Infos <datei>.docx`. Vorhandene Notizen nicht überschreiben, sondern ergänzen.

`SuitableFor` bleibt leer, das Formular gibt dazu nichts her.

## 3. Übersetzen und Beschreibung schreiben

Häufige Wendungen:

- „оставен(а) на портала“ = am Tierheimportal (in Dobrich) ausgesetzt
- „със сестра си / с брат си / със двете си сестри“ = mit ihrer/seiner Schwester / mit ihrem/seinem Bruder / mit seinen beiden Schwestern
- „много добър/добра и социален/социална“ = sehr lieb und sozial
- „крастав(а)“ = hatte Räude; „болен/болна“ = krank; „сега вече е добре“ = inzwischen geht es ihm/ihr gut
- „може да пътува веднага“ = kann sofort ausreisen

Stil wie bei den vorhandenen Hunden, zwei bis drei Sätze:
„Sansa wurde im Juni 2026 als Welpe mit ihrem Bruder Sancho und ihrer Schwester Smila am Tierheimportal in Dobrich ausgesetzt. Sie ist sehr lieb und sozial und ausreisebereit.“

- „als Welpe“, wenn der Hund beim Einzug jünger als ca. 6 Monate war.
- Geschwister: Die Formulare nennen nur „mit ihrer Schwester“. Wer gemeint ist, ergibt sich aus gleichem Einzugsdatum, gleichem Geburtsdatum und fortlaufenden Ohrmarken-Nummern. Die Namen dann in die Beschreibung schreiben und dem Nutzer melden.

## 4. Suchen und eintragen

Im eingebauten Browser `https://editor.sheltify.de/tiere` öffnen. Der Nutzer meldet sich selbst an. Alles per `javascript_tool` im Seitenkontext, siehe `editor-instructions.md`, Abschnitt „Anlegen über die Admin-API“.

1. `GET /api/snhg/animals` (mit `credentials: 'include'`, dann sind auch unveröffentlichte Tiere und `InternalNote` dabei). Namen ohne Groß-/Kleinschreibung, Akzente und Sonderzeichen vergleichen, ähnliche Schreibweisen prüfen (Jennifer/Jeniffer). Auch die vom WhatsApp-Bot angelegten Tiere ansehen (`InternalNote` „Vom WhatsApp-Bot angelegt“).
2. Vorhandenes Tier:
   - Das vollständige Objekt holen (`GET /api/snhg/animals/<id>`), nur die Felder oben ändern, dann `PATCH /admin/api/animals?updateModificationDate=true` mit dem ganzen Objekt. Sonst gehen `Portrait` und Artikel verloren.
   - Den Namen nicht ändern, ohne zu fragen.
   - Gefüllte Felder mit abweichenden Werten nicht stillschweigend überschreiben, sondern dem Nutzer melden.
3. Neues Tier:
   - `POST /admin/api/animals` mit allen Feldern aus `createNewAnimal` (`sheltify-admin/src/app/cms-types/cms-type.factory.ts`), `ID: ''`, `AnimalKind: 'Hund'`, `Status: 'tierheim'`, unveröffentlicht.
   - Danach einen Artikel anlegen wie „Artikel erstellen“ im Editor: `POST /admin/api/article` mit einer Zeile `{SectionType: 'animal-chapter', BackgroundColor: '', Content: {AnimalID: <neue id>}}`, dann `ArticleID` am Tier per PATCH (ganzes Objekt) setzen.
   - Vor jedem Anlegen die Tierliste neu laden und nur anlegen, wenn der Name noch fehlt. So entsteht bei einem Neustart nichts doppelt.
4. Nichts veröffentlichen und die Seite nicht bauen, ohne zu fragen.

## 5. Prüfen und berichten

- Alle Hunde erneut über die API laden. Prüfen: genau ein Tier pro Name, Felder wie geplant, Artikel mit eigenem `animal-chapter`, `PublishedAt.Valid === false` bei neuen Tieren.
- Dem Nutzer melden:
  - welche Hunde ergänzt bzw. neu angelegt wurden
  - Abweichungen bei Namen
  - erschlossene Geschwister
  - Auffälligkeiten in den Daten (z.B. unplausible Daten)
- Danach fragen, ob die Hunde veröffentlicht werden sollen.

## 6. Dateien nach `erledigt` verschieben

Jede Datei, deren Hund in Schritt 5 erfolgreich geprüft wurde, ohne Rückfrage in den Unterordner `erledigt` verschieben (anlegen, falls er fehlt). Eine Datei mit gleichem Namen dort nicht überschreiben (`mv -n`), sondern dem Nutzer melden. Dateien, bei denen etwas fehlgeschlagen ist, bleiben liegen.
