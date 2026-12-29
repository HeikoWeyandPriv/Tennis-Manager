# 04 – Taktik

Die Taktik wird über **globale Tendenzen** gesteuert. Sie legen nicht fest, welcher Schlag gespielt wird, sondern **verschieben Wahrscheinlichkeiten**. Die Situation hat Vorrang (siehe Situationsfilter in [02 Punktsimulation](02-punktsimulation.md)).

Tendenzen werden vor dem Match eingestellt und können bei jedem Changeover angepasst werden.

## Standardtaktik

Die Standardtaktik ist eine neutrale Voreinstellung aller Regler (Issue #104, Werte im [Balancing](balancing.md#standardtaktik)): ein realistischer Schlagmix und Aufschlagmix, ausgewogene Zielseite, Risiko 50 (beim 2. Aufschlag 10) und gelegentliche Netzangriffe (Issue #106).

**Bis M6 gilt sie fest für alle Spieler.** Das gilt vorerst auch für die Testspieler im Massentest (Issue #205). Ein eigenes Risiko je Spieler wird mit Issue #219 möglich; wie es von der Fähigkeit abhängt, klärt Issue #220. In der [Entwickleransicht](07-entwickler-werkzeuge.md#entwickleransicht-in-m5) lassen sich ab M5 zusätzlich Risiko und Schlagmix je Spieler ändern (Issue #207). Sie steht in der Konfiguration und gehört noch nicht zu den Spielern in der Match-Konfiguration. Einstellbar werden die Regler ab M6; wie Tendenzen dort aussehen, klärt Issue #45.

## Übersicht

| Bereich          | Regler                                          |
| ---------------- | ----------------------------------------------- |
| **Rallye**       | Schlagmix, Zielseite, Grundlinie ↔ Netz, Risiko |
| **1. Aufschlag** | Aufschlagmix, Zielseite, Risiko                 |
| **2. Aufschlag** | Aufschlagmix, Zielseite, Risiko                 |
| **Return**       | Risiko                                          |

## Rallye

### Schlagmix

Fünf Regler, die zusammen **100 %** ergeben:

**Power · Topspin · Slice · Stop · Lob**

Der Schlagmix ist eine **Grundpräferenz**, keine Häufigkeit. Bei jedem Schlag gewichtet der [Situationsfilter](02-punktsimulation.md#situationsfilter) die Anteile nach der Situation; danach werden sie auf 100 % hochgerechnet.

> Beispiel: Bei 15 % Stop wird nicht jeder siebte Schlag ein Stopp. Aus einer knappen Ankunft heraus fällt Stop praktisch weg; gegen einen Gegner weit hinter der Grundlinie wird er deutlich wahrscheinlicher.

Die Schlagtypen sind in [02 Punktsimulation](02-punktsimulation.md) definiert.

### Zielseite

**Vorhand ← ausgewogen → Rückhand** des Gegners

Bestimmt, auf welche Seite des Gegners bevorzugt gespielt wird. Berücksichtigt die Händigkeit des Gegners. Gemeint ist die Seite des Felds, nicht die Körperseite; „ausgewogen“ heißt 50:50 zwischen beiden Seiten. Steht der Gegner weit außen, geht der Ball öfter ins offene Feld (siehe [Zielwahl](02-punktsimulation.md#zielwahl)).

### Grundlinie ↔ Netz

**Grundlinie halten ← → Netzangriffe**

Bestimmt, wie oft der Spieler nach einem eigenen Schlag ans Netz vorrückt. Wie gut er den Ball erreicht hat und wo er steht, zählt mit (siehe [Netzangriff](02-punktsimulation.md#netzangriff)).

### Risiko

**sicher (0) ← → aggressiv (100)**

Das Risiko ist **stufenlos** von 0 bis 100 einstellbar, in der Rallye, beim Return und bei beiden Aufschlägen (Issue #215). **100 heißt: Der Spieler zielt genau auf die Linie.** Das ist selten die beste Wahl, weil dann viele Bälle ins Aus gehen.

Es bestimmt, **wie nah an die Linien und wie hart** innerhalb des gewählten Schlagtyps gespielt wird. Ein riskanter Topspin landet tiefer und linienäher, ein sicherer mittiger. Zielseite, Schlagtyp und Risiko bestimmen zusammen den **Zielpunkt** (Koordinate, siehe [Zielwahl](02-punktsimulation.md#zielwahl)); Risiko heißt, wie nah der Zielpunkt an der Linie liegt. Je schlechter die Ankunft, desto weniger bestimmt die Taktik das Ziel.

**Risiko und Fähigkeit** (Issue #43): Schwächere Spieler streuen stärker. Mit hohem Risiko schlagen sie deshalb oft ins Aus, mit niedrigem Risiko spielen sie kürzer und geben dem Gegner die Möglichkeit, weiter im Feld zu schlagen. Beim eigenen Spieler folgt die Schlagtiefe aus dem eingestellten Risiko. CPU-Spieler berücksichtigen ihre eigene Fähigkeit, wenn sie ihr Risiko wählen (Ausarbeitung in Issue #45).

## Aufschlag

Für den **1. und 2. Aufschlag** gibt es jeweils eigene Regler.

### Aufschlagmix

Drei Regler, die zusammen **100 %** ergeben:

**Power · Kick · Slice**

Die Aufschlagtypen sind in [02 Punktsimulation](02-punktsimulation.md) definiert.

### Zielseite

**Vorhand ← ausgewogen → Rückhand** des Gegners

### Risiko

**sicher (0) ← → aggressiv (100)**

Höheres Risiko bringt mehr Tempo und Präzision, aber auch mehr Fehler. Beim 2. Aufschlag bedeutet hohes Risiko mehr Doppelfehler.

## Return

Der Return ist der **erste Rückschlag** nach dem Aufschlag, kein eigener Schlagtyp (siehe [02 Punktsimulation](02-punktsimulation.md#return)). Er hat einen eigenen Regler für das Risiko (Issue #145).

### Risiko

**sicher (0) ← → aggressiv (100)**

- **sicher:** mit großem Linienabstand, Ballwechsel neutralisieren
- **aggressiv:** mit dem Return angreifen, höhere Fehlerquote

## Preis der Tendenzen

Jede Tendenz hat Vor- und Nachteile:

| Tendenz              | Vorteil                        | Preis                                                  |
| -------------------- | ------------------------------ | ------------------------------------------------------ |
| Viel Power           | Mehr Winner, kürzere Punkte    | Mehr Fehler, mehr Energieverbrauch                     |
| Viele Netzangriffe   | Punkte schneller beenden       | Energie, anfällig für Lob und Passierschlag            |
| Hohes Risiko         | Mehr Winner, Asse              | Mehr Fehler und Doppelfehler                           |
| Einseitige Zielseite | Schwäche des Gegners ausnutzen | Berechenbar; die gegnerische KI stellt sich darauf ein |

## Wie stark Taktik wirken soll

Die richtige Taktik gibt einen spürbaren Vorteil und einem schwächeren Spieler überhaupt erst eine Chance. Sie macht aus einem klar unterlegenen Spieler aber keinen Favoriten. Kein Schlagmix aus nur einem Schlagtyp ist die beste Lösung. Zielwerte: [Balancing](balancing.md#designziele), geprüft ab M6 (Issue #43).

## Zusammenspiel mit Attributen

Tendenzen wirken nur so gut wie die zugehörigen Attribute (siehe [05 Attribute](05-attribute.md)). Viele Netzangriffe sind bei schwachem Netzspiel ein Fehler; ein hoher Stop-Anteil lohnt sich nur bei gutem Stop-Attribut.

## Verborgene Gegner-Tendenzen

Die Tendenzen des Gegners sind **nicht sichtbar**. Der Spieler leitet sie aus Animation und Statistik ab.
