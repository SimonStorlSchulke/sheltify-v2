# WhatsApp-Bot für sheltify

Lädt Bilder, die in eine WhatsApp-Gruppe geschickt werden, in die sheltify-Medienbibliothek hoch und ordnet sie dem
Tier zu, dessen Name dabei steht. Die Bilder bekommen das Tag `WhatsApp` und erscheinen beim Tier unter dessen Medien.

Der Bot nutzt [Baileys](https://github.com/WhiskeySockets/Baileys) und meldet sich wie WhatsApp Web als verknüpftes Gerät
an. Das ist keine offizielle Schnittstelle von WhatsApp: Am besten eine eigene Nummer (z. B. eine günstige Prepaid-SIM)
für den Bot verwenden und diese in die Gruppe aufnehmen.

## So wird der Name erkannt

- **Bildunterschrift**: Steht der Name als Bildunterschrift, gehört das Bild (und alle Bilder, die zusammen damit
  geschickt wurden) zu diesem Tier.
- **Eigene Nachricht**: Der Name kann auch als eigene Nachricht vor oder nach den Bildern geschickt werden. Ein Bild
  gehört zu dem Namen derselben Person, der zeitlich am nächsten liegt: dem letzten Namen davor (höchstens 10 Minuten alt)
  oder einem Namen, der innerhalb von 60 Sekunden danach folgt.
- Groß-/Kleinschreibung, Umlaute (`ä`/`ae`) und Satzzeichen sind egal. Der Name darf auch in einem Satz stehen
  („Bello beim Spaziergang“), solange nur ein Tier genannt wird.
- Gibt es mehrere Tiere mit dem Namen, gewinnt das noch nicht vermittelte, zuletzt geänderte.

Rückmeldung in der Gruppe (abschaltbar):

| Reaktion | Bedeutung |
| --- | --- |
| ✅ | hochgeladen |
| ❓ | noch kein Name bekannt, der Bot wartet bis zu 10 Minuten |
| ❌ | kein Name gekommen, nicht hochgeladen |
| ⚠️ | Fehler beim Hochladen (siehe Log) |

## Einrichtung

1. In sheltify einen eigenen Benutzer für den Bot anlegen, Rolle `UPLOADER` reicht.
2. `npm install`
3. `.env.example` nach `.env` kopieren und ausfüllen.
4. `npm run list-groups`: Zeigt beim ersten Start einen QR-Code. Mit dem Bot-Handy in WhatsApp unter
   *Einstellungen → Verknüpfte Geräte* scannen. Danach werden die Gruppen aufgelistet.
5. Namen oder ID der Gruppe in `WHATSAPP_GROUPS` eintragen.
6. `npm start`

Die WhatsApp-Anmeldung liegt in `data/auth`. Wer diesen Ordner hat, kann als der Bot schreiben, also nicht weitergeben.
Wird das Gerät in WhatsApp entfernt, den Ordner löschen und neu verbinden.

## Entwicklung

- Node ≥ 24, die TypeScript-Dateien laufen direkt ohne Build.
- `npm test`: Tests der Namenserkennung und Zuordnung
- `npm run typecheck`
- Die Bilder werden wie im Admin als WebPs in allen Größen bis zur Bildbreite an `/admin/api/media/scaled` geschickt
  (Größen aus `sheltify-lib/image-utils.ts`).
