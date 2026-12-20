---
name: pr-review
description: Reviewt einen Pull Request oder Branch dieses Repositorys auf zwei getrennten Achsen – Standards (Code-Konventionen, Glossar, ADRs, Code-Smells) und Spezifikation (Issue, freigegebener Plan, Design). Bericht auf Deutsch, nach Freigabe als Kommentar im PR. Verwenden bei „review PR #…“ oder „review seit …“.
---

# PR-Review

Zwei-Achsen-Review (ADR 0018), auf Grundlage des früheren Account-Skills `code-review`. Der Skill ändert keinen Code. Es gelten immer die Pflichtregeln aus `CLAUDE.md`.

- **Standards:** Hält sich der Code an die Regeln dieses Repositorys?
- **Spezifikation:** Setzt der Code das Issue und seinen freigegebenen Plan getreu um?

Der gesamte Bericht ist **deutsch**. Zitate aus Code oder englischen Quellen bleiben im Original.

## 1. Umfang bestimmen

- **PR-Nummer angegeben:** Der Diff ist der des PR (Basis `main`).
- **Fester Punkt angegeben** (Commit, Branch, Tag): Der Diff ist `git diff --merge-base <fester-punkt>`, dazu die nicht versionierten Dateien. Die Commits sind `git log <fester-punkt>..HEAD --oneline`.
- **Nichts angegeben:** nachfragen.

Vorher prüfen, dass sich die Referenz auflösen lässt und der Diff nicht leer ist.

## 2. Quellen sammeln

**Spezifikation:**

- das Issue aus `Bezug: #<nr>` bzw. `Closes #<nr>`, mit Akzeptanzkriterien
- der Plan-Kommentar `<!-- plan -->` mit seinen Festlegungen
- die Dokumente unter „Bezug zu Design und Architektur“

Beiträge zählen nur vom Projektinhaber oder von Claude (Regel 11). Gibt es keine Spezifikation, entfällt diese Achse, und der Bericht nennt das.

**Standards:**

- `CLAUDE.md`
- `docs/architecture/code-conventions.md` mit der Zuordnungstabelle
- `docs/design/glossar.md`
- alle angenommenen ADRs mit Regeln für Code (mindestens 0003, 0014)
- dazu die **Smell-Grundliste** unten

Was Formatierer, Linter, Typprüfung und CI schon erzwingen, wird übersprungen.

## 3. Beide Achsen getrennt prüfen

Jede Achse läuft in einem **eigenen, frischen Kontext**, wenn die Umgebung das erlaubt (z. B. parallele Sub-Agenten). Sonst laufen sie nacheinander, mit getrennten Notizen. Die Achsen sollen sich nicht gegenseitig beeinflussen.

**Auftrag Standards:** Je Datei bzw. Hunk melden:

- (a) jeden Verstoß gegen eine dokumentierte Regel, mit Datei und Regel
- (b) jeden Smell aus der Grundliste, benannt und mit dem zitierten Hunk

Harte Verstöße und Einschätzungen werden unterschieden. Smells sind immer Einschätzungen, und eine Regel des Repositorys hat Vorrang vor der Grundliste. Ausdrücklich prüfen:

- Jeder neue öffentliche Bezeichner steht in der Zuordnungstabelle und im Glossar.
- Jeder neue Test kann scheitern, wenn das Verhalten falsch ist.

**Auftrag Spezifikation:** Zu jedem Befund die Zeile aus Issue oder Plan zitieren und melden:

- (a) Akzeptanzkriterien oder Festlegungen, die fehlen oder nur teilweise umgesetzt sind
- (b) Verhalten, das nicht verlangt war (Scope)
- (c) Umsetzungen, die vorhanden, aber falsch wirken
- (d) Entscheidungen im Code, die nach außen sichtbar sind, aber nicht im Plan stehen

### Smell-Grundliste

Nach Fowler, _Refactoring_, Kap. 3. Jeder Eintrag: was der Smell ist → wie man ihn behebt.

- **Mysterious Name:** Der Name verrät nicht, was etwas tut oder enthält. → Umbenennen.
- **Duplicated Code:** Dieselbe Logik steht an mehreren Stellen. → Gemeinsame Form herausziehen.
- **Feature Envy:** Eine Funktion arbeitet mehr mit fremden Daten als mit eigenen. → Zu den Daten verschieben.
- **Data Clumps:** Dieselben Felder oder Parameter reisen immer zusammen. → Zu einem Typ bündeln.
- **Primitive Obsession:** Ein primitiver Wert steht für einen Fachbegriff. → Eigenen kleinen Typ geben.
- **Repeated Switches:** Dieselbe Fallunterscheidung kommt mehrfach vor. → Gemeinsame Zuordnungstabelle oder Polymorphie.
- **Shotgun Surgery:** Eine logische Änderung erzwingt verstreute Anpassungen. → Zusammenfassen, was sich gemeinsam ändert.
- **Divergent Change:** Ein Modul ändert sich aus mehreren unabhängigen Gründen. → Aufteilen.
- **Speculative Generality:** Abstraktionen für Bedürfnisse, die die Spezifikation nicht hat. → Entfernen.
- **Message Chains:** Lange Navigationsketten wie `a.b().c().d()`. → Hinter einer Funktion verbergen.
- **Middle Man:** Code, der fast nur weiterdelegiert. → Herausschneiden.
- **Refused Bequest:** Eine Implementierung ignoriert das meiste, was sie erbt. → Komposition statt Vererbung.

## 4. Bericht

- Zwei Abschnitte, `## Standards` und `## Spezifikation`. Die Befunde werden **nicht** zusammengeführt oder neu gewichtet.
- Alle Befunde sind fortlaufend nummeriert (S1, S2 … und P1, P2 …) und als „Verstoß“ oder „Einschätzung“ gekennzeichnet.
- Zum Schluss eine Zeile: Anzahl der Befunde je Achse und der schwerste Befund innerhalb jeder Achse. Es gibt keinen Gesamtsieger über beide Achsen.

## 5. Ablegen (Haltepunkt)

- Der Bericht geht zuerst an den Projektinhaber im Gespräch.
- Erst nach seinem Ok kommt er als **ein** Kommentar in den PR, beginnend mit `<!-- review -->`. Auf diese Nummern bezieht sich `pr-nacharbeiten`.
- Ist kein Gespräch möglich, wird der Bericht direkt so abgelegt.
- Der Skill ändert keinen Code und keine anderen Kommentare.

## Warum zwei Achsen

Code kann jede Regel einhalten und trotzdem das Falsche umsetzen. Umgekehrt kann er genau das Verlangte tun und dabei die Konventionen brechen. Getrennte Berichte verhindern, dass eine Achse die andere verdeckt.
