# 02 – Punktsimulation

Dieses Dokument beschreibt, **wie ein einzelner Punkt entsteht**. Es ist das Herzstück des Spiels und die einzige Stelle, an der Schlag- und Aufschlagtypen definiert werden.

## Grundidee

Ein Punkt ist eine **Abfolge von Schlägen**. Jeder Schlag wird mit derselben Regelkette aufgelöst. Druck baut sich über mehrere Schläge auf: Ein starker Ball führt zu einer schwierigen Ankunft, daraus folgt ein schwacher Ball, daraus eine Angriffschance.

Es gibt **keine echte Ballphysik**. Die Simulation arbeitet mit Koordinaten und Zuständen; die Darstellung animiert das Ergebnis (siehe [06 Darstellung](06-darstellung.md)).

## Koordinatenmodell

Alle Orte auf dem Platz sind **Koordinaten**: Spielerpositionen, Zielpunkte, Aufsetzpunkte und Schlagorte, auch außerhalb des Feldes. Die Engine rechnet ausschließlich mit Koordinaten; Zonen gibt es nur als Benennung im Protokoll. Die Werte entstehen deterministisch aus dem Zufallsgenerator mit Seed (ADR 0003). Das ist Geometrie, keine Ballphysik. Entschieden in Issue #51.

### Koordinatensystem

Alle Koordinaten (Positionen, Aufsetzpunkte) beziehen sich auf ein gemeinsames Koordinatensystem für den ganzen Platz (Issue #139):

- **Nullpunkt** ist die **Netzmitte**. Das Netz liegt auf `y = 0`, die Mittellinie auf `x = 0`.
- **Achsen:** `y` wächst nach oben, `x` nach rechts, beides aus Sicht des Bildes (Draufsicht, fester Platz). „Unten links“ ist negativ in `x` und `y`.
- **Untere Platzhälfte** heißt `y < 0`. Das ist eine feste Platzhälfte. Welcher Spieler dort beginnt, legt der Match-Start fest; das Koordinatensystem kennt keine Spieler.
- **Absoluter Bezug:** Spielzustand und Ereignisse sind absolut zum Platz. Ob die Engine intern in der Sicht des schlagenden Spielers rechnet und dafür spiegelt, ist ein Detail der Umsetzung (Rechenmodell, Issue #42).
- **Benennung aus Sicht des Spielers:** Bereiche im Protokoll („tief links“) meinen für jeden Spieler dasselbe, egal auf welcher Platzhälfte er steht.
- **Doppeltauglich:** Der Nullpunkt bleibt gültig, wenn sich der Auslauf ändert oder später ein Doppelfeld hinzukommt. Doppel selbst ist nicht Teil des Designs.

Grund: Rohe Koordinaten lesen nur Entwickler und Tests; mit der Netzmitte sind die Linien symmetrisch und sofort erkennbar, und die Platzhälfte folgt aus dem Vorzeichen von `y`. Die Koordinaten der Linien und des Auslaufs stehen in [Balancing](balancing.md#platz-und-koordinaten).

### Einheit, Platz und Auslauf

- **Einheit:** ganze Dezimeter (1 dm = 10 cm); alle Koordinaten sind Ganzzahlen. Erzeugt die Engine einen Punkt, wird er sofort auf ganze Dezimeter gerundet.
- **Maße:** Die Platzmaße sind auf ganze Dezimeter gerundet (Abweichung höchstens 3 cm, weniger als eine Linienbreite). Die Koordinaten der Linien stehen in [Balancing](balancing.md#platz-und-koordinaten).
- **Auslauf** nach ITF-Maß: 64 dm hinter der Grundlinie und 37 dm neben der Seitenlinie. Die Grenze gilt für Spieler **und** Aufsetzpunkte; außerhalb gibt es keine Werte.

### In, Aus und Linienball

- **In:** Der Aufsetzpunkt liegt im gegnerischen Feld; die Linie zählt dazu.
- **Linienball:** Der Ball landet genau auf der Linie. Er zählt als In und wird im Protokoll eigens vermerkt; für die Berechnung ist er ein normales In.
- **Aus knapp:** 1 bis 5 dm hinter der Linie. **Aus weit:** mehr als 5 dm.
- **Netz** ist ein eigenes Ergebnis: Es zählt nur, ob der Ball das Netz trifft oder nicht. Es gibt keine Netzhöhe und keinen Flugbahn-Spielraum.

### Spielerposition

Die Position eines Spielers ist eine Koordinate. Wie der Situationsfilter daraus seine Stufen bildet (z. B. „weit hinter der Grundlinie“, „Netz“), wird in Issue #140 entschieden.

### Zielpunkt, Aufsetzpunkt und optimaler Schlagort

- **Zielpunkt:** Die Schlagwahl bestimmt einen Zielpunkt (statt einer Zielzone). Risiko heißt, wie nah der Zielpunkt an der Linie liegt.
- **Aufsetzpunkt:** Die Ausführung bestimmt, wo der Ball tatsächlich aufsetzt. Wie stark er um den Zielpunkt streut, legt das Rechenmodell fest (Issue #42).
- **Flugprofil:** Jeder Schlagtyp hat ein festes Flugprofil, ohne Ballphysik (z. B. springt Topspin weit nach hinten ab, ein Stop kurz). Aus dem Schlag folgt der Aufsetzpunkt und daraus der **optimale Schlagort** für den Gegner. Die Werte der Flugprofile legt das Rechenmodell fest (Issue #42).
- **Volley und Schmetterball:** Der Ball wird vor dem Aufsetzen geschlagen. Der Aufsetzpunkt bleibt als geplanter Punkt bestehen; ein Merkmal „aufgesetzt ja/nein“ zeigt, ob der Ball wirklich aufgesetzt hat.

### Benannte Bereiche

Für Protokoll, Statistik und Kommentare werden Koordinaten in **benannte Bereiche** übersetzt: **3 × 3** je Platzhälfte (links, Mitte, rechts × kurz, mittel, tief), dazu **Aus knapp**, **Aus weit** und **Netz**. Benannt wird aus Sicht des jeweiligen Spielers (siehe [Koordinatensystem](#koordinatensystem)). Die Bereiche gibt es nur dort, wo ein Protokoll entsteht; für die Berechnungen der Engine spielen sie keine Rolle.

## Schlagauflösung

Jeder Schlag durchläuft vier Schritte.

### 1. Ankunft

Wie gut erreicht der Spieler den Ball?

**Einflüsse:** Laufweg (Abstand zwischen Spielerposition und optimalem Schlagort), Qualität des eingehenden Balls, Schlagtyp des eingehenden Balls (bei hohen Topspin-Bällen auf die Rückhand zusätzlich der Rückhandtyp), Schnelligkeit, Spielintelligenz (Startposition), Energie, Momentum.

**Ergebnis:**

- **bequem** – volle Auswahl an Schlägen
- **unter Druck** – eingeschränkte Auswahl
- **knapp** – stark eingeschränkte Auswahl, vor allem defensive Schläge
- **nicht erreicht** – Winner für den Gegner

### 2. Schlagwahl

Welcher Schlag wird gespielt, und wohin?

1. Die **Situation** (Ankunft, eigene Position, Position des Gegners) bestimmt, welche Schlagtypen überhaupt sinnvoll sind (**Situationsfilter**).
2. Der **Schlagmix** aus der Taktik gewichtet die verbleibenden Typen; die Anteile werden auf 100 % hochgerechnet.
3. **Zielseite**, **Grundlinie ↔ Netz** und **Risiko** bestimmen den **Zielpunkt** und ob ein Netzangriff erfolgt.

Siehe [04 Taktik](04-taktik.md) für die Regler.

### 3. Ausführung

Gelingt der Schlag?

**Einflüsse:** kombinierter Wert aus Seite und Schlagtyp (siehe [05 Attribute](05-attribute.md); bei Rückhandschlägen modifiziert ihn der Rückhandtyp), Belag, Schwierigkeit der Ankunft, Risiko, Energie, Momentum, bei wichtigen Punkten die mentale Stärke.

**Ergebnis:**

1. **Netz ja/nein:** Zuerst entscheidet die Engine, ob der Ball im Netz landet.
2. Sonst bestimmt sie die **Qualität**: **schwach**, **solide** oder **stark**. Die Qualität bestimmt, wie stark der Aufsetzpunkt um den Zielpunkt streut und wie schwer der Ball für den Gegner ist.
3. **Aus** ist kein eigenes Würfelergebnis: Es folgt daraus, dass der Aufsetzpunkt außerhalb der Linien liegt (siehe [In, Aus und Linienball](#in-aus-und-linienball)).

### 4. Übergabe

Der Ball setzt am Aufsetzpunkt auf oder wird vorher aus der Luft gespielt. Liegt der Aufsetzpunkt im Feld, beginnt der Gegner wieder bei Schritt 1; seine Ankunft ergibt sich aus dem Weg zum optimalen Schlagort.

### Ereignisse für die Darstellung

Die Engine liefert pro Punkt eine Ereignisliste, Schlag für Schlag. Schnittstelle: [ADR 0012](../architecture/adr/0012-ereignisliste-schnittstelle-engine-darstellung.md); Darstellung: [06 Darstellung](06-darstellung.md). Jedes Schlag-Ereignis enthält vier Punkte als Koordinaten:

1. **Position des Schlägers** beim Schlag
2. **Aufsetzpunkt** mit dem Merkmal „aufgesetzt ja/nein“
3. **optimaler Schlagort** für den Gegner
4. **Endposition des Gegners**: bei Ankunft „knapp“ oder „nicht erreicht“ der Punkt am Ende seiner Laufbewegung

- **Ausball:** Es gibt einen Aufsetzpunkt, aber keinen optimalen Schlagort. Die Endposition des Gegners ist seine aktuelle Position.
- **Netzball:** Die Engine liefert den Punkt auf der Netzlinie, an dem der Ball hängen bleibt.

### Punktende

Ein Punkt endet durch:

- **Winner** – Ball nicht erreicht
- **Unerzwungener Fehler** – Fehler bei bequemer Ankunft
- **Erzwungener Fehler** – Fehler bei Ankunft unter Druck oder knapp
- beim Aufschlag zusätzlich **Ass** und **Doppelfehler** (siehe [Aufschlagablauf](#aufschlagablauf))

## Situationsfilter

Die Situation schlägt die Tendenz. Wie der Filter seine Stufen aus Koordinaten bildet, wird in Issue #140 entschieden. Beispiele:

| Situation                                         | Wirkung auf die Schlagwahl                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------- |
| Ankunft knapp                                     | Power und Stop kaum möglich, Lob und Slice werden wahrscheinlicher        |
| Ankunft bequem, Gegner weit hinter der Grundlinie | alle Typen möglich, Stop bekommt einen Bonus                              |
| Gegner am Netz                                    | Lob und Power (als Passierschlag) dominieren                              |
| Eigener Spieler am Netz                           | Volley bzw. Schmetterball (Attribut Netzspiel)                            |
| Ankunft bequem im Mittelfeld                      | Netzangriff wird wahrscheinlicher, wenn die Tendenz Netzangriffe vorsieht |

## Schlagtypen (Rallye)

| Schlagtyp   | Stärke                                                                                | Schwäche                                               | Energie                       | Flugkurve                    |
| ----------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------- | ---------------------------- |
| **Power**   | Hohes Tempo, Gegner kommt öfter unter Druck oder gar nicht an den Ball                | Höchste Fehlerquote, braucht bequeme Ankunft           | hoch                          | gerade, schnell              |
| **Topspin** | Sicher, tief, hoher Absprung; solider Rallyeschlag zum Druckaufbau                    | Wenig direkte Winner                                   | mittel                        | hoher Bogen, springt hoch ab |
| **Slice**   | Gut aus der Defensive, verschafft Zeit, flacher Absprung; idealer Anlaufball          | Wenig Druck, lädt zum Angriff ein                      | niedrig                       | flach, gleitend              |
| **Stop**    | Sehr effektiv gegen Gegner weit hinter der Grundlinie; kostet den Gegner viel Energie | Hohes Risiko; wird bestraft, wenn der Gegner nah steht | niedrig (für den Gegner hoch) | kurz hinter dem Netz         |
| **Lob**     | Gegen Netzspieler; als Defensivlob Zeitgewinn                                         | Zu kurz gespielt folgt ein Schmetterball               | niedrig                       | hoher Bogen über den Gegner  |

### Konter-Beziehungen

- Stop gegen Gegner, die tief stehen
- Lob gegen Netzangriffe
- Slice als Anlaufball, Power als Abschluss
- Hoher Topspin gegen eine einhändige Rückhand

## Aufschlagtypen

| Aufschlagtyp      | Profil                                                                      |
| ----------------- | --------------------------------------------------------------------------- |
| **Power** (flach) | Viele Asse und direkte Punkte, niedrigste Quote; klassischer 1. Aufschlag   |
| **Kick**          | Sicher, springt hoch ab; klassischer 2. Aufschlag, stark gegen die Rückhand |
| **Slice**         | Zieht nach außen und öffnet das Feld für den nächsten Schlag                |

### Aufschlagablauf

Der Aufschlag wird wie ein Schlag aufgelöst (Ausführung, dann Ankunft des Rückschlägers), mit diesem Ablauf:

1. **1. Aufschlag:** Landet er im Aufschlagfeld, geht der Ball ins Spiel. Ist er ein **Aufschlagfehler**, folgt der 2. Aufschlag.
2. **2. Aufschlag:** Ist auch er ein Aufschlagfehler, endet der Punkt als **Doppelfehler** zugunsten des Rückschlägers.
3. **Fehlerarten:** nur **Netz** und **Aus**. „Aus“ heißt: Der Aufsetzpunkt liegt außerhalb des diagonalen Aufschlagfelds (zu kurz, zu lang oder seitlich daneben). Einen Fußfehler gibt es nicht. Jede Netzberührung ist ein Fehler.
4. **Let und Netzroller** (Netzberührung mit Aufschlag im Feld) gibt es im MVP nicht. Dafür werden bei Bedarf eigene Issues angelegt.
5. **Ass:** Ein Ass liegt nur vor, wenn der Rückschläger den Aufschlag nicht erreicht (Ankunft „nicht erreicht“). Erreicht er den Ball und patzt beim Return, ist es kein Ass, sondern ein normaler Return-Fehler (erzwungen oder unerzwungen, je nach Ankunft).
6. **Statistik:** Aufschlagfehler werden wie im echten Tennis erfasst (Quote 1. Aufschlag, Quote 2. Aufschlag, Doppelfehler als eigene Kategorie, siehe [01 Match-Loop](01-match-loop.md#statistiken-wie-bei-tv-übertragungen)). Ein Doppelfehler zählt **nicht** als Unerzwungener Fehler.

**Aufschlagfeld und Positionen (Koordinatenmodell):** Das Aufschlagfeld ist ein Koordinatenbereich, diagonal zur Position des Aufschlägers, begrenzt durch Netz, Aufschlaglinie, Mittellinie und Seitenlinie; Mittellinie und Aufschlaglinie gelten als Linien (Linienball zählt als In). Aufschlag- und Returnposition sind feste Startwerte im [Balancing](balancing.md#platz-und-koordinaten); taktische Varianten kommen später.

**Abgrenzung der Modelle:** Positionen, Ballpositionen und das Aufschlagfeld gehören ins Koordinatenmodell (oben). Alles, was vom konkreten Ziel des Balls und von den konkreten Spielerpositionen abhängt, gehört ins Rechenmodell (Issue #42).

### Zielseite beim Aufschlag

Die Taktik legt die Zielseite als **Vorhand oder Rückhand des Gegners** fest. Die Engine rechnet das abhängig von Spielfeldseite (Einstand/Vorteil) und Händigkeit des Gegners intern in _außen_, _Körper_ oder _durch die Mitte_ um.

Die Seite hat **keine eigene Wirkung**, sondern wirkt implizit über die Erreichbarkeit: Zielpunkt und Position des Rückschlägers bestimmen den Laufweg und damit die Ankunft. Ein Aufschlag auf die Rückhandseite kann also einen weiten Weg bedeuten, sodass der Rückschläger den Ball nicht erreicht.

## Return

Der Return wird wie ein Rallyeschlag aufgelöst, mit dem Attribut **Return** in der Ausführung. Das **Return-Risiko** steuert die Abwägung:

- **sicher:** tief in die Mitte, Ballwechsel neutralisieren
- **aggressiv:** Angriff mit dem Return, höhere Fehlerquote

## Belag

Der **Belag** ist, wie das Zählformat, ein Parameter des Matches (siehe [01 Match-Loop](01-match-loop.md)). Vorgesehen sind drei Beläge: **Sand**, **Rasen** und **Hartplatz**.

Der Belag beeinflusst, wie gut die einzelnen Schlagtypen und Aufschlagtypen gelingen. Er wirkt in der **Ausführung** (Schritt 3) als Bonus oder Malus je Typ, zusätzlich zu den Attributen des Spielers. Die Richtung ist vorgegeben: Slice ist zum Beispiel auf Rasen stärker, Topspin auf Sand. So verschiebt der Belag, welche Taktik und welche Spielertypen im Vorteil sind.

Der Belag ändert die Regelkette der Schlagauflösung nicht, sondern nur die Werte, mit denen sie rechnet. Jeder Belag hat dafür je Schlag- und Aufschlagtyp einen eigenen Ausgleichswert; die Zahlen stehen im [Balancing](balancing.md).

**Im MVP** wird kein Belag-Einfluss angewendet: Alle Ausgleichswerte sind neutral. Das Design ist aber so angelegt, dass Beläge später ergänzt werden können, ohne die Schlagauflösung zu verändern. Offen ist unter anderem, ob der Belag zusätzlich Ankunft, Laufwege oder Energieverbrauch beeinflusst (siehe [Offene Fragen](offene-fragen.md)).

## Einfluss von Energie und Momentum

Energie und Momentum wirken in den Schritten **Ankunft** und **Ausführung**. Details: [03 Energie & Momentum](03-energie-momentum.md).
