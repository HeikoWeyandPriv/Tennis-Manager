# 0013 – Konfiguration der Balancing-Werte als typisierte TypeScript-Module

- **Status:** angenommen
- **Datum:** 2026-11-29
- **Issue:** #49
- **Offene Klärung:** –

## Kontext

`CLAUDE.md`, Regel 8, verlangt, Balancing-Werte nicht im Code zu verstreuen. Laut [Übersicht](../overview.md) liegen sie in `config/`, das Verzeichnis existiert noch nicht. Die Engine importiert nichts aus anderen Paketen und nutzt keine Browser-APIs (ADR 0003), die Konfiguration muss ihr also als Daten übergeben werden. Globale Balancing-Werte sind im Entwicklermodus nicht änderbar (siehe [07 Entwickler-Werkzeuge](../../design/07-entwickler-werkzeuge.md)).

Dieser ADR betrifft nur das **Format und das Laden der Balancing-Werte** (M1). Die Persistenz von Einstellungen (Umfang, Formatversion) wird in Issue #79 (M9) entschieden und bleibt unberührt (ADR 0007).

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
- **Typ aus der Engine (Ergänzung aus #163):** Der Typ der Balancing-Werte steht in der Engine, weil sie damit rechnet. `config/` importiert ihn und den Spielertyp aus der öffentlichen Schnittstelle, **nur als Typ** (per ESLint geprüft). So meldet der Compiler einen fehlenden Wert direkt in `config/`. Die Engine importiert weiterhin nichts aus dem Workspace (ADR 0003, ADR 0004).
- **Umfang (Ergänzung aus #163):** In `config/` stehen nur die Balancing-Werte, die die Engine schon braucht, und die Spielervorlagen. Fest entschiedene Maße und Grenzen, z. B. Platzlinien, sind keine Balancing-Werte und stehen als benannte Konstanten in der Engine (Code-Konventionen §4).
- **Testspieler (Ergänzung aus #205):** Auch die Testspieler nach Weltranglistenplatz stehen in `config/`: ihre Stärken, die Werte ihrer Mischung und die Funktionen, die daraus Spieler erzeugen. Massentest und Entwickleransicht (Issue #219) brauchen beide dieselben Spieler. Den Zufall gibt der Aufrufer vor; `config/` zieht selbst keine Zufallszahlen.

## Begründung

Typisierte Module sind der einfachste Weg, der Regel 8 genügt: typsicher, ohne Ladecode, ohne neue Abhängigkeit. Da globale Werte zur Laufzeit nicht änderbar sein sollen, bietet JSON keinen Vorteil. Tests in der Pipeline zeigen Fehler in Wertebereichen früh genug, solange die Werte nur beim Bau eingebunden werden.

## Konsequenzen

- Jede Änderung eines Balancing-Werts erfordert einen Neubau.
- Wertebereichs-Tests prüfen die echte Konfiguration. Sie ergänzen ADR 0008, nach dem Logiktests eigene Test-Konfigurationen verwenden.
- Typen und Wertebereichs-Tests für die Werte aus [Balancing](../../design/balancing.md) entstehen mit der Aufgabe, die sie braucht (geändert mit #163).
- Die Formatversion wird nicht für Balancing-Werte geführt, sondern erst mit der Persistenz in Issue #79 entschieden.
