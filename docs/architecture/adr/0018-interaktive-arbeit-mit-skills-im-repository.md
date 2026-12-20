# 0018 – Interaktive Arbeit mit Skills im Repository

- **Status:** angenommen
- **Datum:** 2026-12-20
- **Issue:** #121
- **Offene Klärung:** #123 (Abschnitte des Plan-Kommentars), #124 (Ausnahmen bei `no-magic-numbers`)

## Kontext

ADR 0010 und ADR 0011 steuern Claude über Labels und GitHub Actions. In den Pull Requests #103 bis #119 zeigten sich dabei zwei Probleme.

**Umsetzung und Review liegen weit auseinander.**

- Der Plan war keine Schranke: Claude postete ihn und öffnete kurz danach den Pull Request.
- Die Review-Befunde betrafen fast immer zwei Dinge:
  - Entscheidungen, die im Issue nicht festgelegt waren (Datenmodell, Schnittstelle, Exporte)
  - Qualität und Konventionen (Benennung nach Glossar, wo Tests liegen, Konstanten, Tests, die nicht scheitern können)
- Für die Nacharbeit gab es keinen festgelegten Weg (#32). Sie lief ohnehin interaktiv.

**Die Steuerung ist aufwendig.** Sie braucht etwa neun Prozess-Labels, drei Workflows und drei Skills. Jeder Schritt muss einzeln ausgelöst werden, und schnelle Rückfragen sind nicht möglich.

## Betrachtete Optionen

1. **Label-Prozess ergänzen:** Plan-Freigabe und Nacharbeit kommen als weitere Labels und Workflows dazu. Das bedeutet noch mehr Steuerung über Labels.
2. **Interaktiv mit Skills im Repository:** Der Projektinhaber ruft die Skills direkt aus Claude auf (Claude-App, später Claude Code). Die Label-Automatik entfällt.
3. **Alles automatisch:** Die Actions bleiben der Hauptweg und werden um Freigabe und Nacharbeit erweitert.

## Entscheidung

Option 2.

**Steuerung**

- Gearbeitet wird interaktiv: Der Projektinhaber ruft die Skills selbst auf.
- Die Claude-Workflows, ihre Skripte und die Labels `claude-umsetzen`, `claude-antworten`, `claude-entscheidung-uebernehmen`, `claude-hat-geantwortet`, `claude-pr-erstellt` und `auto-schliessen` werden entfernt (#122). Die CI bleibt.

**Skills**

Es gibt fünf Skills in `.claude/skills/` (#123). Sie sind werkzeugneutral geschrieben, enthalten also nur Ablauf, Regeln und Ergebnis und keine Namen von Werkzeugen.

| Skill                  | Ergebnis (Haltepunkt)                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| `issue-planen`         | Freigegebener Plan mit allen getroffenen Entscheidungen als Kommentar im Issue, kein Code |
| `issue-umsetzen`       | Pull Request; startet nur mit freigegebenem Plan                                          |
| `entscheidung-klaeren` | Kommentar „Stand der Entscheidung“ im Issue, nach Freigabe Pull Request zur Dokumentation |
| `pr-review`            | Befunde auf den Achsen Standards und Spezifikation                                        |
| `pr-nacharbeiten`      | Freigegebene Befunde eingearbeitet und im Pull Request beantwortet                        |

**Schwelle zum Nachfragen**

Claude entscheidet nicht selbst über das, was nach außen sichtbar ist: öffentliche Typen, Spielzustand, Ereignisse, Exporte, neue Dateien und Module sowie das Fehlerverhalten. Diese Punkte kommen in den Plan. Interne Hilfsfunktionen entscheidet Claude selbst.

**Qualität**

- Drei neue Prüfungen in der CI (#124):
  - keine nackten Zahlen in der Engine
  - ein Snapshot der öffentlichen Engine-Schnittstelle
  - Testablage und Dateinamen
- Der Abgleich mit dem Glossar ist ein Prüfschritt in `issue-umsetzen`, kein CI-Skript.
- Das Review löst der Projektinhaber aus.

**Git**

- Es wird nur noch per „Squash and merge“ zusammengeführt (#125).
- Das Commit-Format gilt für den PR-Titel. Force-Push bleibt verboten.

**Abnahme**

- Akzeptanzkriterien hakt grundsätzlich der Projektinhaber ab.
- Claude hakt ab und nutzt `Closes` nur, wenn der Projektinhaber das im Chat ausdrücklich erlaubt. Das ersetzt das Label `auto-schliessen`.

**Unverändert**

- Keine Änderung ohne Issue.
- Kein Push auf `main`, gemergt wird nur durch den Projektinhaber.
- Nur Beiträge des Projektinhabers und von Claude werden befolgt (CLAUDE.md, Regel 11).

## Begründung

- **Entscheidungen fallen vor dem Code.** Der Plan als Schranke und die feste Schwelle zum Nachfragen holen die häufigsten Review-Befunde vor die Umsetzung.
- **Wiederkehrende Qualitätsbefunde werden deterministisch geprüft** statt im Review diskutiert.
- **Interaktiv sind Rückfragen sofort möglich.** Labels, Workflows und das Hilfsskript für den Kontext entfallen.
- **Die Haltepunkte machen jeden Zwischenstand im Repository nachvollziehbar**, wie es die Projektregeln verlangen. Eine spätere Automatik muss nur den Auslöser tauschen, nicht den Ablauf.

## Konsequenzen

- **ADR 0010 und ADR 0011** erhalten den Status „ersetzt durch 0018“.
- **#32** (Nacharbeit per Label) ist überholt.
- **Jede Umsetzung bindet den Projektinhaber.** Ein erster Entwurf entsteht nicht mehr unbeaufsichtigt.
- **Mit den Labels fällt auch ihre Schutzwirkung weg.** Jeder Schritt war eine bewusste Handlung des Projektinhabers, und fremde Kommentare im öffentlichen Repository wurden herausgefiltert. Regel 11 muss deshalb in jedem Skill weiter gelten.
- **Was die CI nicht prüft, bleibt Sache des Reviews.** Dazu gehört, ob Tests aussagekräftig sind und wie der Code aufgebaut ist.
- **Der Account-Skill `code-review` ist durch `pr-review` ersetzt.** Der Projektinhaber entfernt ihn selbst.
- **Volle Automatisierung kommt später wieder auf den Tisch**, wenn sich der Ablauf bewährt hat. Dafür sind ein neuer Workflow und ein neuer ADR nötig.
- **Ob die Skills in der Claude-App geladen werden**, zeigt der erste Durchlauf.
