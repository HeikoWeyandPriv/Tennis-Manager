# 07 – Entwickler-Werkzeuge

Dieses Dokument beschreibt, was die **Entwickler-Werkzeuge** können und für wen sie gedacht sind. Sie dienen dazu, Balancing und Match-Loop zu prüfen. Umsetzung, Optik und Platzierung sind nicht Teil dieses Dokuments.

## Entwicklermodus

Die Werkzeuge stehen nur im **Entwicklermodus** zur Verfügung. Er ist ein reiner Entwicklermodus, kein Testmodus für Spieler.

- **Einschalten:** Ob ein Match im Entwicklermodus läuft, wird **vor dem Match-Start** festgelegt. Ein Wechsel während eines Matches ist nicht vorgesehen. Wo diese Wahl getroffen wird, klärt Issue #35 (Match-Start).
- **Anzeige:** Ein kleiner Banner in einer Ecke zeigt, dass der Entwicklermodus aktiv ist.
- **Geltungsbereich:** Der Entwicklermodus gilt nur für **Einzelmatches**. Ergebnisse werden deshalb nicht als „verändert“ gekennzeichnet. Mit der Karriereebene wird das neu geprüft.

## Was ist sichtbar?

Im Entwicklermodus sind sichtbar:

- die Werte des aktuellen Matches: Spielerwerte, Energie, Momentum, Zählstand, aktive Taktik,
- die **verborgenen Werte des Gegners**, zum Beispiel Tendenzen, Taktik und Energie,
- die **Zwischenwerte der Punktsimulation**: Wahrscheinlichkeiten und Einflüsse pro Schlag, damit nachvollziehbar wird, warum ein Punkt so ausging. Die Engine liefert sie ab M2 optional in den Schlag-Ereignissen (Issue #108, Liste siehe [02 Punktsimulation](02-punktsimulation.md#zwischenwerte)).

Der Entwicklermodus ist damit eine bewusste Ausnahme zu „Tendenzen des Gegners verborgen“ und „Gegnerische Energie verborgen“ (siehe [Entscheidungslog](entscheidungslog.md)). Im normalen Spiel bleibt beides verborgen.

## Was ist änderbar?

Änderbar sind alle **Spielerwerte** beider Spieler, auch **mitten im Match**:

- **alle Attribute** (siehe [05 Attribute](05-attribute.md)), auch Werte, die im normalen Spiel fest sind,
- **Taktik und Tendenzen** (siehe [04 Taktik](04-taktik.md)): genau so änderbar wie im normalen Spiel. Einziger Unterschied: Im Entwicklermodus geht das auch für den **Gegner**.

Dazu kommen ausgewählte **Balancing-Werte** des laufenden Matches (Issue #207, siehe [Entwickleransicht](#entwickleransicht-in-m5)).

Änderungen gelten nur für das **laufende Match** und werden nicht gespeichert. Die hinterlegten Spieler und die Werte in `config/` bleiben unverändert; ein neues Match beginnt wieder mit ihnen.

## Entwickleransicht in M5

Festgelegt in Issue #207. Beim Balancing lassen sich Werte direkt beim Zusehen ausprobieren. Beispiel: In einem Match zweier gleich starker Spieler wird einer plötzlich schwächer. Die Ansicht hilft, einzelne Ballwechsel zu verstehen. Ob ein Wert insgesamt passt, zeigt erst der Massentest.

- **Einschalten:** Schalter „Entwicklermodus“ auf dem [Startbild](01-match-loop.md#startbild-in-m3) neben dem Seed, bis es Menüs gibt (M9).
- **Ort:** alle Regler in einer Spalte **links neben der Match-Darstellung**. Nur die Spalte scrollt, das Match bleibt vollständig sichtbar. Auf kleinen Fenstern wird der Platz etwas kleiner gezeichnet.
- **Gruppen:** Spieler A, Spieler B und Balancing-Werte, einzeln aufklappbar.
- **Zeitpunkt:** Änderungen sind zwischen zwei Ballwechseln möglich und wirken ab dem nächsten.
- **Je Spieler:** alle Attribute, dazu aus der Taktik **Risiko und Schlagmix**. Die übrigen Regler folgen in M6.
- **Spielertypen:** Je Spieler lässt sich auch mitten im Match ein vorgefertigter Spielertyp wählen: die drei Archetypen, der neutrale Testspieler und die [Testspieler nach Weltranglistenplatz](balancing.md#testspieler-nach-rang) aus dem Massentest.
- **Balancing-Werte:** zunächst Tempo der Schläge, Streuung, Linienabstand, Laufgeschwindigkeit und Reaktionszeit.
- **Letzten Ballwechsel wiederholen:** mit den geänderten Werten und demselben Zufall. Der wiederholte Ballwechsel **ersetzt den ursprünglichen**, das Match läuft mit seinem Ergebnis weiter.
- **Zurücksetzen:** Ein Knopf stellt alle Werte vom Match-Start wieder her.
- **Kopieren:** Geänderte Werte lassen sich als Liste kopieren, um sie später bewusst in `config/` zu übernehmen.
- **Gültige Werte:** Die Ansicht lässt nur gültige Werte zu, weil die Engine Spielerwerte nur beim Match-Start prüft.

## Seed

Der **Seed** eines Matches (siehe [ADR 0016](../architecture/adr/0016-zufallsgenerator-seed-und-teilstroeme.md)) lässt sich **nur im Entwicklermodus** vor dem Match-Start eingeben, als Dezimalzahl. Ohne Entwicklermodus erzeugt die Oberfläche den Seed selbst, und der Spieler ändert ihn nicht. **Bis es Menüs gibt (M9)**, gilt das noch nicht: In M3 lässt sich der Seed auf dem [Startbild](01-match-loop.md#startbild-in-m3) ändern und wird am Matchende angezeigt (Issue #190). Gleicher Seed läuft nur bei gleichen Balancing-Werten gleich ab. Wo die Eingabe vor dem Match-Start erscheint, klärt Issue #35.

## Ablauf kontrollieren

Pause, „Punkt für Punkt“ und Vorspulen gibt es im normalen Spiel (siehe [01 Match-Loop](01-match-loop.md#ablaufmodus-und-vorspulen), Issue #188). Der Entwicklermodus nutzt dieselbe Bedienung und braucht keine eigene. Wiederholen lässt sich nur der **letzte** Ballwechsel (Issue #207). Weiter zurückspringen kann man nicht.

## Abgrenzung zum Match-Start

Der Entwicklermodus ändert nichts am Einstellen vor dem Match (siehe [01 Match-Loop](01-match-loop.md) und [05 Attribute](05-attribute.md)). Er legt nur fest, ob ein Match mit Entwickler-Werkzeugen läuft.

Die Einstiegsmaske mit **Archetyp-Auswahl und Attribut-Editor** vor dem Match ist im MVP **immer sichtbar** und nicht an den Entwicklermodus gekoppelt. Sie ist zwar ein Entwicklerwerkzeug im Sinn von „nicht Teil des fertigen Spiels“ und kann später abschaltbar sein oder entfallen, gehört aber nicht zu den Entwickler-Werkzeugen des Entwicklermodus (Details: [05 Attribute](05-attribute.md#archetypen-und-standardprofile-im-mvp)).
