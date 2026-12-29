# 05 – Attribute

## Grundsätze

- **Skala:** ganze Zahlen von 1 bis 100. **50 steht für den Durchschnittsprofi**, etwa Weltranglistenplatz 200; Platz 1000 liegt bei etwa 20 bis 30. Die ganze Skala beschreibt Profis (Issue #110, #43). In der UI eher als Balken oder Farbstufen statt nackter Zahlen.
- **Keine toten Werte:** Jedes Attribut hat eine klar benennbare Wirkung in der Simulation. Übergangsweise sind bis M7 einige Attribute schon vorhanden, aber noch ohne Wirkung (siehe [Spieler in der Match-Konfiguration](#spieler-in-der-match-konfiguration)).
- **Realistische Abstände:** Attribute wirken so, dass die Siegquoten zum echten Abstand in der Weltrangliste passen ([Zielgrößen](balancing.md#zielgrößen)). Ein einzelner Trainingspunkt ist im Match deshalb kaum zu spüren; Fortschritt zeigt sich über viele Punkte und Matches. Beim Aufschlag wird die Wirkung weniger stark abgeschwächt als bei den übrigen Attributen, weil sich die Ebenen bei den Assen deutlich unterscheiden (Issue #43).
- **Kategorien** unterscheiden sich darin, wie sich die Werte verändern.

| Kategorie        | Veränderung                          |
| ---------------- | ------------------------------------ |
| Technisch        | trainierbar (außerhalb von Matches)  |
| Körperlich       | trainierbar (außerhalb von Matches)  |
| Angeboren / fest | unveränderlich                       |
| Mental           | verändert sich durch Matchergebnisse |

## Technische Attribute

| Gruppe         | Attribut            | Wirkung                          |
| -------------- | ------------------- | -------------------------------- |
| Seiten         | **Vorhand**         | Basis aller Vorhandschläge       |
|                | **Rückhand**        | Basis aller Rückhandschläge      |
| Grundschläge   | **Power**           | Ausführung von Power-Schlägen    |
|                | **Topspin**         | Ausführung von Topspin-Schlägen  |
|                | **Slice**           | Ausführung von Slice-Schlägen    |
| Spezialschläge | **Stop**            | Ausführung von Stopps            |
|                | **Lob**             | Ausführung von Lobs              |
| Netz           | **Netzspiel**       | Volleys und Schmetterbälle       |
| Aufschlag      | **Power-Aufschlag** | Ausführung flacher Aufschläge    |
|                | **Kick-Aufschlag**  | Ausführung von Kick-Aufschlägen  |
|                | **Slice-Aufschlag** | Ausführung von Slice-Aufschlägen |

### Kein eigenes Attribut für den Return

Ein **starker Returnspieler** ergibt sich aus vorhandenen Attributen (Issue #145): **Spielintelligenz** (kurze Reaktionszeit), **Schnelligkeit** (Laufgeschwindigkeit) sowie Seite und Schlagtyp (Ausführung). Beim Aufschlag bleibt weniger Zeit als im Ballwechsel, deshalb zählt die Reaktionszeit beim Return anteilig mehr. So können sich guter Return und gutes Grundlinienspiel unterscheiden. Eine reine Return-Stärke, unabhängig von diesen Attributen, gibt es bewusst nicht.

### Kombination von Seite und Schlagtyp

Die Ausführung eines Schlags aus dem Schlagmix nutzt einen **kombinierten Wert aus Seite und Schlagtyp**. Volley und Schmetterball nutzen allein das Netzspiel (siehe [02](02-punktsimulation.md#volley-und-schmetterball)).

> Beispiel: Vorhand 80 und Slice 40 ergeben einen Vorhand-Slice von etwa 60.

Der kombinierte Wert ist der **einfache Mittelwert** aus Seite und Schlagtyp, sodass beide Attribute gleich stark wirken. Das Verhältnis soll später über das [Balancing](balancing.md) einstellbar sein; der Standard ist gleichgewichtet (Anteil Seite 50 %, Anteil Schlagtyp der Rest). Der Rückhandtyp (siehe unten) modifiziert die Rückhandkombinationen.

## Körperliche Attribute

| Attribut          | Wirkung                                            |
| ----------------- | -------------------------------------------------- |
| **Ausdauer**      | Größe des Energievorrats zu Matchbeginn            |
| **Schnelligkeit** | Laufgeschwindigkeit im Wettlauf zum Ball (Ankunft) |
| **Regeneration**  | Energierückgewinn bei Changeover und Satzpause     |

Siehe [03 Energie & Momentum](03-energie-momentum.md).

## Angeborene / feste Eigenschaften

| Eigenschaft                              | Wirkung                                                                                                                                                                       |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Händigkeit** (links / rechts)          | Bestimmt, wo Vorhand und Rückhand liegen; Zielseiten-Tendenzen wirken gegen Linkshänder anders                                                                                |
| **Körpergröße** (in cm)                  | 160 bis 215 cm. Bestimmt die optimale Entfernung zum Kontaktpunkt (Ankunft). Ab 190 cm zusätzlich Bonus auf den Aufschlag und Malus auf die Laufgeschwindigkeit (siehe unten) |
| **Rückhandtyp** (einhändig / beidhändig) | Modifiziert die Rückhandkombinationen und die optimale Entfernung auf der Rückhand (siehe unten)                                                                              |
| **Spielintelligenz**                     | Kürzere Reaktionszeit vor dem Loslaufen bei der Ankunft, da Bälle früher gelesen werden. Bei KI-Gegnern zusätzlich: wie schnell sie Muster erkennen.                          |

### Körpergröße

Festgelegt in Issue #110.

- **Ab 190 cm** wachsen ein **Bonus auf den Aufschlag** und ein **Malus auf die Laufgeschwindigkeit**. Beide beginnen bei 190 cm bei null und nehmen gleichmäßig mit jedem Zentimeter zu, ohne Klassen. Der Bonus auf den Aufschlag darf die Fähigkeit über 100 heben (Issue #163). Werte: [Balancing](balancing.md#attribute).
- **Unter 190 cm** wirkt die Größe nur auf die optimale Entfernung. Kleine Spieler bekommen keinen Bonus.
- Einen **eigenen Bonus auf die Netzreichweite gibt es nicht**: Größere Spieler haben schon über die optimale Entfernung mehr Abstand zum Kontaktpunkt.

### Rückhandtyp

| Typ            | Vorteil                                       | Nachteil                                        |
| -------------- | --------------------------------------------- | ----------------------------------------------- |
| **Einhändig**  | Bonus auf Rückhand-Slice und Rückhand-Stop    | Malus gegen hohe Topspin-Bälle auf die Rückhand |
| **Beidhändig** | Bonus auf Rückhand-Power und Rückhand-Topspin | –                                               |

Der Bonus des Rückhandtyps wirkt auf die **Ausführung** (er modifiziert den kombinierten Wert der Rückhandschläge). Er wird als fester Wert zur Fähigkeit addiert (Wert im [Balancing](balancing.md#attribute), Issue #161); die Fähigkeit bleibt dabei auf 100 begrenzt. Außerdem bestimmt der Rückhandtyp die **optimale Entfernung** auf der Rückhand: Sie ist geringer als auf der Vorhand, bei beidhändiger Rückhand noch etwas geringer als bei einhändiger (siehe [02 Punktsimulation](02-punktsimulation.md#1-ankunft)). Der Malus der einhändigen Rückhand gegen hohe Topspin-Bälle ist eine Konter-Wirkung und wird in Issue #144 geklärt; im Rechenmodell wirkt er vorerst nicht.

## Mentale Attribute

| Attribut                          | Wirkung                                                                    | Veränderung                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Mentale Stärke** (langfristig)  | Leistung bei wichtigen Punkten; dämpft den Einfluss von negativem Momentum | Wächst langsam durch gewonnene enge Matches und abgewehrte Breakbälle; sinkt durch Niederlagen in entscheidenden Momenten |
| **Selbstvertrauen** (kurzfristig) | Startwert des Momentums zu Matchbeginn                                     | Schwankt mit den letzten Ergebnissen (Formkurve)                                                                          |

### Schutz vor Schneeballeffekten

- Mentale Stärke wächst nur **langsam** und hat eine **Obergrenze**.
- Siege gegen klar schwächere Gegner zählen kaum, Siege gegen stärkere viel.

## Attribute vor dem Match einstellen

Im MVP können die Attribute **beider Spieler vor dem Match frei eingestellt** werden. So lassen sich Stärkeverhältnisse und Spielertypen gezielt ausprobieren.

Die Einstellung legt das **Ausgangsprofil** für das Match fest. Sie ist keine Veränderung im Sinne der Kategorien oben, zum Beispiel bleiben angeborene Eigenschaften in einer Karriere unveränderlich.

Im MVP geschieht das über eine explizite Einstiegsmaske vor dem Match. Sie ist im MVP **immer sichtbar** und nicht an den Entwicklermodus gekoppelt. Im fertigen Spiel werden die Attribute nicht mehr explizit eingestellt, sondern kommen aus dem Spielkontext. Das gilt nur für Attribute, nicht für Tendenzen: Das Einstellen der Tendenzen bleibt ein Design-Merkmal vor dem Match. Den Aufbau des Match-Starts klärt Issue #35, die Herkunft der Attribute im Spielkontext bleibt offen (siehe [Offene Fragen](offene-fragen.md)).

Der Entwicklermodus ändert daran nichts (siehe [07 Entwickler-Werkzeuge](07-entwickler-werkzeuge.md)).

### Spieler in der Match-Konfiguration

So übergibt der Aufrufer (Oberfläche oder Werkzeug) einen Spieler an die Engine (Issue #110):

- **Umfang:** alle Attribute dieses Dokuments, gruppiert nach den Kategorien technisch, körperlich, angeboren und mental. Bis M7 noch ohne Wirkung sind Ausdauer, Regeneration und die mentalen Attribute. Der Massentest rechnet sie deshalb nicht zum Niveau seiner Testspieler (Issue #205); sobald sie wirken, wird das angepasst (Issue #221).
- **Nur Werte:** Die Engine kennt weder Archetyp noch Namen. Den Namen ordnet der Aufrufer zu.
- **Tendenzen** gehören vorerst nicht dazu; sie kommen mit M6 (Issue #45).
- **Prüfung:** Der Match-Start lehnt fehlende und ungültige Werte mit einem Fehler ab. Gültig sind bei den Attributen ganze Zahlen von 1 bis 100, bei der Körpergröße ganze Zentimeter von 160 bis 215. Nichts wird still korrigiert.
- **Händigkeit** ist eine Pflichtangabe: Die Engine würfelt sie nicht.

### Archetypen und Standardprofile im MVP

- In der Einstiegsmaske wählt man für jeden Spieler einen von **drei Archetypen**: **Konterspieler**, **Aufschlagriese**, **Künstler** (Profile siehe [Spielertypen](#spielertypen-beispiele)). Danach sind **alle Attribute** beider Spieler weiter anpassbar.
- **Standard-Paarung:** Konterspieler (eigener Spieler) gegen Aufschlagriese. Beide sind **gleich stark** (gleiches Gesamtniveau, gegensätzliches Profil, nicht identische Werte). Eine Formel für die Gesamtstärke gibt es nicht: Gleich stark heißt, dass im Massentest jeder zwischen 40 und 60 % der Matches gewinnt (Issue #109, #43). Die ersten Werte sind grob gesetzt; angeglichen werden sie mit dem Massentest in M5.
- **Mentale Attribute:** Alle Startwerte sind mittel bzw. neutral. Das Selbstvertrauen ist neutral, das Momentum startet bei 0.
- **Händigkeit:** Sie ist im MVP ein änderbares Attribut und nicht Teil eines Archetyps. Die Maske würfelt die Standardvorgabe **unabhängig vom Seed**, mit einem kleinen Anteil Linkshänder (siehe [Balancing](balancing.md#archetypen-im-mvp)). Werkzeuge in `tools/` nehmen ohne Angabe einen Rechtshänder, ohne Zufall. Issue #110.
- **Neutraler Testspieler:** Für Werkzeuge und Tests gibt es zusätzlich einen Spieler mit mittleren Werten. In der Maske steht er nicht zur Auswahl. Issue #110.
- **Charakter der Maske:** Archetyp-Auswahl und Attribut-Editor sind im MVP ein **Entwicklerwerkzeug im Sinn von „nicht Teil des fertigen Spiels“**. Sie können später aktivierbar und deaktivierbar sein oder ganz entfallen.
- Die konkreten Attributwerte stehen im [Balancing](balancing.md#archetypen-im-mvp), nicht in diesem Dokument.

## Spielertypen (Beispiele)

Die drei Typen sind im MVP die auswählbaren **Archetypen** (siehe oben).

| Typ                | Profil                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| **Aufschlagriese** | Groß, starker Power-Aufschlag, wenig Schnelligkeit; will kurze Punkte                           |
| **Konterspieler**  | Schnell, ausdauernd, gute Rückhand und Topspin; will lange Ballwechsel und den Gegner zermürben |
| **Künstler**       | Gutes Netzspiel, Stop und Slice, einhändige Rückhand; gewinnt durch Variation                   |

## Übersicht: Wo wirkt welches Attribut?

| Attribut                         | Ankunft                                      | Ausführung          | Energie    | Momentum      |
| -------------------------------- | -------------------------------------------- | ------------------- | ---------- | ------------- |
| Vorhand, Rückhand                |                                              | ✓                   |            |               |
| Power, Topspin, Slice, Stop, Lob |                                              | ✓                   |            |               |
| Netzspiel                        |                                              | ✓                   |            |               |
| Aufschlag-Attribute              |                                              | ✓                   |            |               |
| Ausdauer                         |                                              |                     | ✓ (Vorrat) |               |
| Schnelligkeit                    | ✓                                            |                     |            |               |
| Regeneration                     |                                              |                     | ✓ (Pausen) |               |
| Körpergröße                      | ✓ (optimale Entfernung, Laufgeschwindigkeit) | ✓ (Aufschlag)       |            |               |
| Rückhandtyp                      | ✓ (optimale Entfernung)                      | ✓                   |            |               |
| Spielintelligenz                 | ✓                                            |                     |            |               |
| Mentale Stärke                   |                                              | ✓ (wichtige Punkte) |            | ✓ (Dämpfung)  |
| Selbstvertrauen                  |                                              |                     |            | ✓ (Startwert) |
