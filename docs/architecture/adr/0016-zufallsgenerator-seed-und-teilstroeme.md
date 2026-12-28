# 0016 – Zufallsgenerator, Seed und Teilströme

- **Status:** angenommen
- **Datum:** 2026-12-19
- **Issue:** #75, ergänzt durch #110, #165, #177, #190, #200, #201 und #202
- **Offene Klärung:** – (Neustart mit gleichem oder neuem Seed: #35)

## Kontext

ADR 0003 verlangt: Zufall nur über einen eigenen Zufallsgenerator mit Seed, dessen Zustand Teil des serialisierbaren Spielzustands ist; `Math.random` und Systemzeit sind in der Engine verboten. ADR 0008 verlangt Determinismus-Tests und Massentests mit Seed. Offen war, welcher Algorithmus, welches Seed-Format und welche Ströme gelten und woher der Start-Seed kommt. Die Händigkeit im MVP ist standardmäßig zufällig und kam nach damaligem Stand aus dem Seed (geändert durch #110, siehe Entscheidung).

## Betrachtete Optionen

1. **A) Eigene kleine Implementierung, ein Strom.** Keine Abhängigkeit, einfach, serialisierbar. Änderungen an der Reihenfolge der Ziehungen verschieben aber spätere Ergebnisse.
2. **B) Eigene Implementierung mit Teilströmen je Zweck.** Stabilere Ergebnisse bei Änderungen, bessere Vergleichbarkeit in Massentests. Etwas mehr Zustand und Regeln.
3. **C) Bibliothek.** Erprobt, aber neue Abhängigkeit sowie Bindung an deren Zustandsform und Serialisierung.

## Entscheidung

Option B.

- **Algorithmus:** eigene kleine Implementierung eines bekannten Verfahrens, kein neues Paket. Der Zustand besteht aus wenigen Zahlen und ist JSON-serialisierbar. Welches Verfahren genau, legt die Umsetzung fest und nennt es im Code-Kommentar.
- **Seed:** ganze Zahl ohne Vorzeichen (32 Bit). Anzeige und Eingabe als Dezimalzahl.
- **Teilströme:** je Zweck ein eigener Strom (Punktsimulation, Aufsetzpunkte, Match-Start), jeweils aus dem Start-Seed abgeleitet. Der Zustand jedes Stroms ist Teil des Spielzustands.
- **Herkunft des Start-Seeds:** Die Oberfläche erzeugt ihn (Zufall oder Systemzeit sind nur dort erlaubt) und übergibt ihn der Engine. Die Engine bekommt immer nur einen Start-Seed und kann damit sowohl denselben als auch einen neuen Seed verwenden.
- **Reproduzierbarkeit:** Gleicher Seed, gleiche Eingaben **und gleiche Balancing-Werte** ergeben einen identischen Ablauf. Ändern sich Balancing-Werte, ändert sich das Ergebnis; das ist gewollt. Determinismus-Tests nutzen eigene Test-Konfigurationen (ADR 0008).
- **Engine-intern (Ergänzung aus #177):** Der Zufallsgenerator gehört nicht zur öffentlichen Schnittstelle der Engine. App und Werkzeuge übergeben nur den Start-Seed an `startMatch` und ziehen keine Zufallswerte aus den Teilströmen (ADR 0015). Öffentlich ist nur der Typ `RngStreams`, weil er Teil des Match-Zustands ist.
- **Ziehungen je Schlag (Ergänzung aus #165):** Aus dem Strom der Punktsimulation kommen in dieser Reihenfolge Schlagtyp (oder Aufschlagtyp), Zielseite und Netz ja/nein, je eine Ziehung. Aus dem Strom der Aufsetzpunkte kommt die Streuung, zwei Ziehungen, nur wenn der Ball nicht am Netz scheitert.
- **Ziehung für den Netzangriff (Ergänzung aus #200):** Ob ein Spieler nach seinem Schlag ans Netz läuft, ist eine Ziehung aus dem Strom der Punktsimulation. Sie ist die letzte des Schlags, nach Netz ja/nein. Es gibt sie bei jedem Rallyeschlag, der im Feld landet, unabhängig von der Höhe der Chance, und nie beim Aufschlag.
- **Ziehungen bei Volley und Schmetterball (Ergänzung aus #201 und #202):** Der Schlagtyp steht fest, deshalb entfällt seine Ziehung. Es bleiben Zielseite, Netz ja/nein und die Ziehung für den Netzangriff.
- **Grenze der Reproduzierbarkeit (Ergänzung aus #165):** Die Kurven der Punktsimulation nutzen `Math.exp`, `Math.log`, `Math.cos` und ähnliche Funktionen. Verschiedene JavaScript-Umgebungen können dabei in der letzten Nachkommastelle abweichen. Ein Seed könnte dadurch sehr selten zu einem anderen Verlauf führen. In derselben Umgebung bleibt der Ablauf identisch. Für M2 wird das hingenommen.
- **Händigkeit nicht aus dem Seed (Ergänzung aus #110):** Die Engine würfelt die Händigkeit nicht, sie ist eine Pflichtangabe der Match-Konfiguration. Die Oberfläche würfelt die Standardvorgabe unabhängig vom Seed; Werkzeuge nehmen ohne Angabe einen Rechtshänder. Es gibt dafür keinen Teilstrom. Um ein Match zu wiederholen, braucht es neben dem Seed deshalb auch dieselbe Händigkeit (Teil der „gleichen Eingaben“).
- **Seed-Eingabe und -Anzeige:** Die Seed-Eingabe gibt es **nur im Entwicklermodus** (`docs/design/07-entwickler-werkzeuge.md`). Ohne Entwicklermodus erzeugt die Oberfläche den Seed selbst, und der Spieler ändert ihn nicht. **Ergänzung aus #190:** Bis es Menüs gibt (M9), lässt sich der Seed auch ohne Entwicklermodus auf dem Startbild ändern.

## Begründung

- Keine neue Abhängigkeit; der Zustand bleibt einfach und unter eigener Kontrolle serialisierbar.
- Teilströme verhindern, dass eine Änderung an einer Stelle (z. B. zusätzliche Ziehung bei den Aufsetzpunkten) die Ergebnisse der Punktsimulation verschiebt; das erleichtert den Vergleich in Massentests.
- Die Herkunft des Seeds außerhalb der Engine hält ADR 0003 ein.

## Konsequenzen

- Die Engine braucht eine kleine Zufallsgenerator-Einheit mit eigenen Tests (Determinismus, Serialisierung).
- Neue Zwecke für Zufall brauchen einen eigenen Teilstrom; die Zuordnung muss dokumentiert bleiben.
- Seed-Eingabe und -Anzeige sind Aufgabe der Oberfläche und der Entwickler-Werkzeuge; wo vor dem Match-Start gewählt wird, klärt #35.
- „Match nochmal starten“ (gleicher oder neuer Seed) wird in #35 entschieden und braucht keine Änderung an der Engine.

## Geltungsbereich

Nicht entschieden und bewusst ausgeklammert: die genaue Seed-Ableitung der Teilströme und das konkrete Verfahren (Umsetzungsdetail), der Neustart in #35.
