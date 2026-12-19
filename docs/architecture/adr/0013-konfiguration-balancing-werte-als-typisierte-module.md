# 0013 – Konfiguration der Balancing-Werte als typisierte TypeScript-Module

- **Status:** angenommen
- **Datum:** 2026-11-29
- **Issue:** #49
- **Offene Klärung:** –

## Kontext

`CLAUDE.md`, Regel 8, verlangt, Balancing-Werte nicht im Code zu verstreuen. Laut [Übersicht](../overview.md) liegen sie in `config/`, das Verzeichnis existiert noch nicht. Die Engine importiert nichts aus anderen Paketen und nutzt keine Browser-APIs (ADR 0003), die Konfiguration muss ihr also als Daten übergeben werden. Globale Balancing-Werte sind im Entwicklermodus nicht änderbar (siehe [07 Entwickler-Werkzeuge](../../design/07-entwickler-werkzeuge.md)).

Dieser ADR betrifft nur das **Format und das Laden der Balancing-Werte** (M1). Die Persistenz von Einstellungen (Umfang, Formatversion) wird in Issue #79 (M5) entschieden und bleibt unberührt (ADR 0007).

## Betrachtete Optionen

1. **Typisierte TypeScript-Module in `config/`**, beim Bau eingebunden – typsicher, keine zusätzlichen Ladewege, einfach zu testen; Änderungen brauchen einen Neubau (für globale Werte gewollt).
2. **JSON-Dateien, zur Laufzeit geladen und geprüft** – ohne Neubau änderbar; mehr Aufwand für Laden und Prüfen, Werte nicht typsicher.
3. **Prüfung beim Start mit einer Schema-Bibliothek** (zusätzlich zu 1) – prüft Wertebereiche zur Laufzeit; neue Bibliothek, mehr Aufwand.

## Entscheidung

- Balancing-Werte liegen als **typisierte TypeScript-Module** in `config/`.
- Sie sind zur Laufzeit **nicht änderbar** und werden beim Bau eingebunden. Die Oberfläche übergibt sie der Engine als Daten (ADR 0003).
- **Vollständigkeit** sichert der TypeScript-Typ: Fehlt ein Wert, meldet der Compiler einen Fehler.
- **Wertebereiche** (Plausibilität, z. B. eine Wahrscheinlichkeit zwischen 0 und 1) werden über **Vitest-Tests** geprüft. Es kommt keine Schema-Bibliothek dazu.
- Globale Einstellungen sind im MVP fest und kommen auf demselben Weg aus der Konfiguration, nicht aus einer Datenbank.
- Eine spätere Ablage in einer Datenbank ist nicht Teil dieser Entscheidung. Da die Engine die Konfiguration als Daten erhält, lässt sich die Quelle später tauschen; dafür wäre eine eigene Entscheidung nötig.

## Begründung

Typisierte Module sind der einfachste Weg, der Regel 8 genügt: typsicher, ohne Ladecode, ohne neue Abhängigkeit. Da globale Werte zur Laufzeit nicht änderbar sein sollen, bietet JSON keinen Vorteil. Tests in der Pipeline zeigen Fehler in Wertebereichen früh genug, solange die Werte nur beim Bau eingebunden werden.

## Konsequenzen

- Jede Änderung eines Balancing-Werts erfordert einen Neubau.
- Wertebereichs-Tests prüfen die echte Konfiguration. Sie ergänzen ADR 0008, nach dem Logiktests eigene Test-Konfigurationen verwenden.
- Beim Anlegen von `config/` entstehen Typen und Wertebereichs-Tests für alle Werte aus [Balancing](../../design/balancing.md).
- Die Formatversion wird nicht für Balancing-Werte geführt, sondern erst mit der Persistenz in Issue #79 entschieden.
