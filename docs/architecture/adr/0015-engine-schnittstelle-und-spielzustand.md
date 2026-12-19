# 0015 – Engine-Schnittstelle und Spielzustand

- **Status:** angenommen
- **Datum:** 2026-12-19
- **Issue:** #74
- **Offene Klärung:** –

## Kontext

ADR 0003 legt fest: Die Engine erhält Zustand und Eingaben und liefert einen neuen Zustand und Ereignisse; der Zustand ist reine, serialisierbare Daten, die Engine ist deterministisch. Wie diese Schnittstelle konkret aussieht, war offen. M1 (Zählung, Wichtigkeit von Punkten, Changeover- und Satzpausen-Auslöser, siehe `docs/design/01-match-loop.md`) und alle späteren Meilensteine bauen darauf auf. In M1 kommen die Punkte aus einer Test-Punktquelle, ab M2 aus der Punktsimulation. ADR 0012 beschreibt die Schlag-Ereignisse je Punkt (ab M2, abhängig von #51).

## Betrachtete Optionen

1. **Eine Schritt-Funktion für alle Eingaben**, Eingaben als beschriebene Datenarten. Eine einzige, leicht zu testende Schnittstelle; Reihenfolge und Wiederholung (gleicher Seed, gleiche Eingaben) sind einfach nachvollziehbar. Die Eingabeart muss sauber unterschieden werden.
2. **Mehrere spezialisierte Funktionen** (je Eingabeart eine). Klare Einzelschnittstellen, aber mehr öffentliche Fläche und schwerer als Vertrag zu pflegen.

## Entscheidung

Option 1.

- **Eine Schritt-Funktion** nimmt den Zustand und eine Eingabe und liefert den neuen Zustand und die Ereignisse.
- **Eingaben** sind Daten und werden über das Feld `art` unterschieden. Die Liste ist erweiterbar. In M1 gibt es nur die Eingabe „Punktergebnis“ (Gewinner des Punktes) aus der Test-Punktquelle. „Nächsten Punkt spielen“ kommt mit der Punktsimulation (M2), „Taktik ändern“ mit dem Changeover.
- **Match-Zustand:** eigener Teil eines späteren, größeren Spielzustands. Er enthält Zählung, Aufschläger, Zufallszustand und die **Wichtigkeit des zuletzt gespielten Punktes**; später Energie und Momentum.
- **Wichtigkeit im Zustand:** Sie ist aus dem Spielstand ableitbar und steht dennoch im Zustand. Die Engine berechnet sie nach jedem Punkt neu; ein Test stellt sicher, dass der Wert zum Spielstand passt. Schwellen und Zielwerte kommen aus dem Zählformat und der Konfiguration (ADR 0013), nicht fest aus dem Code. Der Zustand liefert die Wichtigkeit des **nächsten** Punktes nicht vorab; die Oberfläche entscheidet im Modus „Nur entscheidende Punkte“ anhand des Punkt-Ereignisses.
- **Ereignisse in M1:** Punkt (mit der Wichtigkeit des gespielten Punktes), Game, Satz, Match, Changeover, Satzpause. Die Schlag-Ereignisse nach ADR 0012 kommen ab M2 je Punkt dazu (abhängig von #51).
- **Ungültige Eingaben** (z. B. nach Matchende oder an falscher Stelle) werden **als Fehler abgelehnt**; der Zustand bleibt unverändert. Die Fehlerarten im Code regelt `docs/architecture/code-conventions.md` (#22).
- **Formatversion:** Der Zustand führt sie ab dem ersten gespeicherten Zustand (ADR 0007), also erst, wenn Spielstände gespeichert werden.

## Begründung

- Eine Schnittstelle hält die öffentliche Fläche klein und macht Determinismus (gleicher Seed, gleiche Eingaben, gleiches Ergebnis) leicht testbar.
- Fehler statt stillem Ignorieren decken Fehler in Oberfläche oder Punktquelle früh auf.
- Die Wichtigkeit des zuletzt gespielten Punktes im Zustand macht sie ohne Neuberechnung sichtbar; für das Balancing und die Druck-Berechnung (#38) bleibt die Funktion des Spielstands die einzige Quelle.
- Die Formatversion erst mit der Persistenz zu führen, vermeidet Migrationen ohne gespeicherte Daten.

## Konsequenzen

- Jede neue Eingabeart und jedes neue Ereignis erweitert den öffentlichen Vertrag der Engine und braucht Tests.
- Die Wichtigkeit ist im Zustand doppelt vorhanden (abgeleitet); der Konsistenztest ist Pflicht.
- Falls die Ansicht die Wichtigkeit vor dem Punkt braucht, ist das ein neues Issue.
- Mit der Persistenz (#79) muss die Formatversion eingeführt werden (ADR 0007).
